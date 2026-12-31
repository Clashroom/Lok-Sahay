// Synthetic training photos and illustrative EXIF dates, not real repair records.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const fs = require('node:fs');
require('../register-ts.cjs');
const {compareRoad} = require('../../src/lib/roadVision.ts');
const {resolutionProblem,evidenceKey} = require('../../src/lib/policyEvidence.ts');
const before = fs.readFileSync(__dirname+'/before.jpg');
const after = fs.readFileSync(__dirname+'/after.jpg');

test('only untransferred potholes at Public Works or the Road Inspection Cell trigger verification', () => {
  const {requiresRoadVerification} = require('../../src/lib/roadPolicy.ts');
  const row = {categoryId:'C001',departmentId:'D001',previousDepartmentId:null};
  const current = {...row,departmentId:'D021',descriptionMasked:'Deep potholes near the school gate'};
  assert.equal(requiresRoadVerification(current,{}),true);
  assert.equal(requiresRoadVerification({...current,previousDepartmentId:'D005'},{}),false);
  assert.equal(requiresRoadVerification({...current,departmentId:'D005'},{}),false);
  for (const descriptionMasked of ['Pot-hole near gate','रस्त्यावर खड्डे आहेत','सड़क पर गड्ढा है']) {
    assert.equal(requiresRoadVerification({...row,descriptionMasked},{}),true);
    assert.equal(requiresRoadVerification({...row,descriptionMasked},{department_transferred:true}),false);
  }
  assert.equal(requiresRoadVerification({...row,descriptionMasked:'Broken footpath and cracked road'},{}),false);
});
const complaint = JSON.stringify({complaint:'Large pothole by yellow gate',taluka:'Nanded',locality:'Nanded',filed:'2026-10-01T08:00:00Z'});

test('real Ollama: plausible repair versus reused original', {skip:process.env.ROAD_LIVE!=='1'}, async()=>{
  const good = await compareRoad(before,after,complaint);
  const reuse = await compareRoad(before,before,complaint);
  console.log({good,reuse});
  assert.equal(good.good,true);
  assert.equal(reuse.good,false);
});

test('reused and cropped photos blocked locally; timestamps and model concerns override approval',async t=>{
  let calls=0;
  const verdict={matched:'Same yellow gate',changed:'Patch covers hole',sameSite:true,clear:true,repaired:true,possibleCopy:false,concerns:[],uncertain:[]};
  t.mock.method(global,'fetch',async(url,opts)=>{
    calls++;
    const body=JSON.parse(opts.body);
    assert.equal(body.model,'qwen3.5:2b');
    assert.equal(body.messages[1].images.length,2);
    return Response.json({message:{content:JSON.stringify(verdict)}});
  });
  assert.equal((await compareRoad(before,before,complaint)).good,false);
  const crop=await sharp(before).extract({left:60,top:30,width:480,height:520}).jpeg().toBuffer();
  assert.match((await compareRoad(before,crop,complaint)).concerns.join(),/crop/);
  assert.equal(calls,0);
  assert.equal((await compareRoad(before,after,complaint)).good,true);
  assert.equal((await compareRoad(before,await sharp(after).jpeg().toBuffer(),complaint)).good,false);
  assert.equal((await compareRoad(after,before,complaint)).good,false);
  verdict.sameSite=false;
  assert.equal((await compareRoad(before,after,complaint)).good,false);
  verdict.sameSite=true;
  verdict.uncertain=['Unclear'];
  assert.equal((await compareRoad(before,after,complaint)).good,false);
  delete verdict.repaired;
  await assert.rejects(compareRoad(before,after,complaint));
});

test('only roads require a current Good check; non-road resolution never calls Ollama',async t=>{
  const fetch=t.mock.method(global,'fetch',()=>{throw Error('unexpected network request')});
  const files=[{id:'a'},{id:'b'}];
  const tx={attachment:{findMany:async()=>files}};
  const resolve=(category,check)=>resolutionProblem(tx,'case',{evidence_mode:'officer_note',road_check:check},'Work done',{descriptionMasked:'Pothole near gate',categoryId:category,departmentId:'D001',previousDepartmentId:null});
  for (const [departmentId,previousDepartmentId] of [['D002',null],['D002','D001'],['D001','D002']]) {
    const routing={descriptionMasked:'Pothole near gate',categoryId:'C001',departmentId,previousDepartmentId};
    assert.equal(await resolutionProblem(tx,'case',{evidence_mode:'before_after'},'Done',routing),undefined);
    assert.match(await resolutionProblem(tx,'case',{},'',routing),/work note/);
  }
  const check={good:true,key:evidenceKey(files)};
  assert.equal(await resolve('C002'),undefined);
  assert.ok(await resolve('C001'));
  assert.ok(await resolve('C001',{...check,good:false}));
  assert.equal(await resolve('C001',check),undefined);
  files.pop();
  assert.ok(await resolve('C001',check));
  assert.equal(fetch.mock.callCount(),0);
});

test('officer endpoint scopes by stored category, rejects forged verdicts and queues reuse', async t=>{
  process.env.LOK_DATA_KEY='ab'.repeat(32);
  const {encryptField}=require('../../src/lib/dataProtection.ts');
  const row={id:'R',departmentId:'D001',previousDepartmentId:null,categoryId:'C002',status:'ASSIGNED',workflow:{},attachments:
    ['a','b'].map(id=>({id,grievanceId:'R',name:id==='a'?'evidence-1.jpg':'officer-b.jpg',content:encryptField(before,'R:file:'+id)}))};
  const db={
    grievance:{
      findFirst:async({where})=>where.categoryId===row.categoryId &&
        where.departmentId.in.includes(row.departmentId) && where.previousDepartmentId===row.previousDepartmentId ? row : null,
      update:async({data})=>Object.assign(row,data)
    },
    $transaction:fn=>fn(db),$queryRaw:async()=>[],
  };
  global.lokSahayPrisma=db;
  const portal=require('../../src/lib/portal.ts');
  t.mock.method(portal,'session',async()=>({id:'O',role:'officer'}));
  t.mock.method(require('../../src/lib/caseAccess.ts'),'staffCaseScope',async()=>({where:{}}));
  const event=t.mock.method(require('../../src/lib/audit.ts'),'recordEvent',async()=>({}));
  const network=t.mock.method(global,'fetch',()=>{throw Error('unexpected network')});
  const {POST}=require('../../src/app/api/officer/road-check/route.ts');
  const send=(extra={})=>POST({json:async()=>({id:'R',before:'a',after:'b',...extra})});
  assert.equal((await send()).status,409);
  row.categoryId='C001';
  row.descriptionMasked='Road markings faded';
  assert.equal((await send()).status,409);
  row.descriptionMasked='Pothole by yellow gate';
  row.departmentId='D002';
  assert.equal((await send()).status,409);
  row.departmentId='D021';
  row.previousDepartmentId='D002';
  assert.equal((await send()).status,409);
  row.previousDepartmentId=null;
  assert.equal((await send({good:true})).status,400);
  assert.equal((await send()).status,200);
  assert.equal(row.workflow.road_check.good,false);
  assert.equal(event.mock.calls[0].arguments[3],'ROAD_REVIEW_REQUIRED');
  assert.equal(network.mock.callCount(),0);
});
