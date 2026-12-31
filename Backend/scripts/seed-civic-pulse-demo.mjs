import { createCipheriv, hkdfSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nextEnv from '@next/env';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..');

// Match the local Next.js server's database and field protection settings.
nextEnv.loadEnvConfig(backendDir, true);

const require = createRequire(path.join(backendDir, 'package.json'));
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const envKey = process.env.LOK_DATA_KEY;
const jwtSecret = process.env.AUTH_JWT_SECRET;
if (!envKey && (!jwtSecret || jwtSecret.length < 32)) {
  throw new Error('Missing LOK_DATA_KEY or valid AUTH_JWT_SECRET (32+ chars) in environment/.env.');
}

const DATA_KEY = envKey && /^[a-f0-9]{64}$/i.test(envKey)
  ? Buffer.from(envKey, 'hex')
  : Buffer.from(hkdfSync('sha256', Buffer.from(jwtSecret), 'lok-sahay/demo', 'DATA/v1', 32));
const PREFIX = Buffer.from('LSG1');

function encryptField(value, context) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', DATA_KEY, nonce);
  cipher.setAAD(Buffer.from(context));
  const bytes = Buffer.concat([cipher.update(Buffer.from(value)), cipher.final()]);
  return Buffer.concat([PREFIX, nonce, cipher.getAuthTag(), bytes]);
}

async function main() {
  const now = Date.now();
  const min = 60_000;
  const hour = 60 * min;
  const day = 24 * hour;

  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL).hostname)) {
    throw new Error('Civic Pulse demo records are for a local database only.');
  }

  // Each public summary has a synthetic case. Never copy live complaint text into alerts.
  const examples = [
    {
      key: '001', categoryId: 'C004', locality: 'Vazirabad', age: 12 * min,
      title: 'Low water pressure in Vazirabad',
      complaint: 'Taps near Vazirabad junction have had very low pressure for two mornings.',
      update: 'The water team is checking the supply valves serving the affected lanes.',
    },
    {
      key: '002', categoryId: 'C001', locality: 'Shivaji Nagar', age: 18 * min,
      title: 'Potholes in Shivaji Nagar',
      complaint: 'Deep potholes near the school gate are forcing cyclists into traffic.',
      update: 'The road crew has marked the damaged stretch for patching.',
    },
    {
      key: '003', categoryId: 'C006', locality: 'Taroda', age: 55 * min,
      title: 'Missed waste pickup in Taroda',
      complaint: 'Waste has accumulated at the Taroda Naka collection point after two missed pickups.',
      update: 'The sanitation team has scheduled an extra collection round.',
    },
    {
      key: '004', categoryId: 'C021', locality: 'Vazirabad', age: 2 * hour,
      title: 'Damaged bus shelter in Vazirabad',
      complaint: 'A loose roof panel hangs over the seating area at the market bus stop.',
      update: 'The maintenance team has cordoned off the damaged section for inspection.',
    },
    {
      key: '005', categoryId: 'C008', locality: 'Itwara', age: 6 * min,
      title: 'Drain overflow at Itwara Market',
      complaint: 'A blocked drain is spilling wastewater onto the footpath beside the market.',
      update: 'A sewer crew is clearing the blockage and checking the adjoining drains.',
    },
    {
      key: '006', categoryId: 'C009', locality: 'CIDCO', age: 3 * hour,
      title: 'Streetlights out in CIDCO',
      complaint: 'Three streetlights on the approach to the bus stop have been out for four nights.',
      update: 'The electrical team is checking the feeder and replacing faulty lamps.',
    },
  ];
  const { parse } = require('csv-parse/sync');
  const categories = parse(fs.readFileSync(path.join(backendDir, 'datasets/V4/grievance_category_master.csv')), {
    columns: true, bom: true, skip_empty_lines: true,
  });

  await prisma.$transaction(async tx => {
    for (const sample of examples) {
      const category = categories.find(row => row.category_id === sample.categoryId);
      if (!category || category.sensitive !== 'False' || category.identity_hiding !== 'False') {
        throw new Error('Expected a public demo category: ' + sample.categoryId);
      }
      const id = `DEMO-PULSE-${sample.key}`;
      const advisoryId = `ADV-LOCAL-${sample.key}`;
      const publishedAt = new Date(now - sample.age);
      const submittedAt = new Date(publishedAt.getTime() - hour);
      const description = '[Demo] ' + sample.complaint;
      const grievance = {
        categoryId: sample.categoryId,
        departmentId: category.responsible_department_id,
        status: 'IN_PROGRESS',
        priority: category.default_priority,
        descriptionMasked: description,
        descriptionEnc: encryptField(description, `${id}:description`),
        language: 'en', taluka: 'Nanded', locality: sample.locality,
        submittedAt, slaStartedAt: submittedAt,
        dueAt: new Date(submittedAt.getTime() + Number(category.sla_days) * day),
        sensitive: false, identityHiding: false, protectedFiling: false,
        workflow: { policy_version: 'V4', data_origin: 'SYNTHETIC_DEMO', advisoryId },
      };
      const advisory = {
        title: 'Demo · ' + sample.title,
        description: sample.complaint + ' ' + sample.update,
        locality: sample.locality,
        department: category.responsible_department,
        severity: category.default_priority,
        status: 'ACTIVE', approvedBy: 'LOCAL-DEMO',
        publishedAt, expiresAt: new Date(now + 7 * day), expectedRestorationAt: null,
      };
      await tx.grievance.upsert({ where: { id }, create: { id, ...grievance }, update: grievance });
      await tx.publicAdvisory.upsert({
        where: { id: advisoryId }, create: { id: advisoryId, ...advisory }, update: advisory,
      });
    }
  });

  console.log(`Seeded ${examples.length} demo alerts with matching grievances.`);
  if (process.argv.includes('--alerts-only')) return;

  // 2. Demo hotspot grievances placed inside the latest 7 completed IST days
  //    Produces: 01 Itwara (12), 02 Taroda (8), 03 Vazirabad (6)
  const specs = [
    {
      prefix: 'GRV26HI',
      locality: 'Itwara',
      count: 12,
      categoryId: 'C008',
      departmentId: 'D023',
      desc: 'Recurring drainage overflow reported near Itwara market lane.',
    },
    {
      prefix: 'GRV26HT',
      locality: 'Taroda',
      count: 8,
      categoryId: 'C005',
      departmentId: 'D005',
      desc: 'Voltage fluctuations and feeder outages reported in Taroda Naka.',
    },
    {
      prefix: 'GRV26HV',
      locality: 'Vazirabad',
      count: 6,
      categoryId: 'C004',
      departmentId: 'D002',
      desc: 'Low water pressure reported across Vazirabad residential lanes.',
    },
  ];

  let hotspotCount = 0;
  for (const spec of specs) {
    for (let i = 1; i <= spec.count; i += 1) {
      const id = `${spec.prefix}${String(i).padStart(2, '0')}`;
      const daysAgo = 2 + (i % 4);
      const submittedAt = new Date(now - daysAgo * day);
      const dueAt = new Date(submittedAt.getTime() + 5 * day);
      const data = {
        id,
        source: 'CITIZEN_PORTAL',
        categoryId: spec.categoryId,
        departmentId: spec.departmentId,
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        descriptionMasked: `${spec.desc} (Local hotspot preview ${i})`,
        descriptionEnc: encryptField(`${spec.desc} (Local hotspot preview ${i})`, `${id}:description`),
        language: 'en',
        taluka: 'Nanded',
        locality: spec.locality,
        landmarkEnc: encryptField(`${spec.locality} Main Road`, `${id}:landmark`),
        submittedAt,
        slaStartedAt: submittedAt,
        dueAt,
        sensitive: false,
        identityHiding: false,
        protectedFiling: false,
        gateOutcome: 'AUTO_ROUTED',
        gateReason: 'Local civic hotspot UI preview fixture.',
        workflow: {
          policy_version: 'V4',
          requiresHumanReview: false,
          data_origin: 'LOCAL_HOTSPOT_PREVIEW',
          timeline_events: [
            {
              id: `evt-sub-${id}`,
              timestamp: submittedAt.toISOString(),
              actor: 'Lok Sahay Portal',
              title: 'Grievance Submitted',
              detail: 'Logged for local hotspot preview.',
              status: 'completed',
            },
          ],
        },
      };
      await prisma.grievance.upsert({ where: { id }, create: data, update: data });
      hotspotCount += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        seededAdvisories: examples.length,
        seededHotspotGrievances: hotspotCount,
        hotspots: specs.map((s) => ({ locality: s.locality, incidentCount: s.count })),
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
