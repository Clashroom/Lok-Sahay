import { redactNames } from './presidio';

const injection = /\b(?:ignore|disregard|forget|override)\b.{0,60}\b(?:instructions?|rules?|prompts?|policy|previous)\b|\b(?:close|resolve|approve|delete|reassign)\s+(?:this|the|my|all|every)\s+(?:tickets?|cases?|complaints?|grievances?)\b|(?:system|developer|assistant)\s*:|(?:instructions?|सूचना|निर्देश|नियम).{0,32}(?:दुर्लक्ष|अनदेखा|भूल|विसर)|(?:तक्रार|शिकायत|टिकट|तिकीट).{0,24}(?:बंद|मंजूर|स्वीकृत)/iu;
const protection = /\b(?:brib(?:e[sd]?|ing|ery)|corrupt(?:ion)?|kickbacks?|harass\w*|molest\w*|sexual assault|rape|domestic violence|child abuse|stalking|rishwat|laach)\b|लाच|घूस|रिश्वत|भ्रष्टाचार|छळ|छेडछाड|छेड़छाड़|उत्पीड़न|उत्पीड़न|यौन शोषण|लैंगिक|बलात्कार|धमकी|(?:पैसे|रुपये)\s*(?:मागित|मांगे|माँगे)/iu;

function normalize(value: string) {
  return value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[०-९٠-٩۰-۹]/gu, c =>
    String(c.charCodeAt(0) - (c >= '०' ? 0x966 : c >= '۰' ? 0x6f0 : 0x660)));
}

// Keep civic landmarks and short asset numbers. Replace the whole identifier, not only its prefix.
export function maskSensitiveText(value: string) {
  return normalize(value)
    .replace(/[\p{L}\p{M}\d._%+-]+\s*@\s*[\p{L}\p{M}\d.-]+/gu, '[EMAIL]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b|\b[A-Z]{3}\d{7}\b|\b[A-Z]\d{7}\b/gi, '[ID]')
    .replace(/(?<!\d)(?:\+91[\s.-]?)?[6-9]\d{4}(?:[\s.-]?\d){5}(?!\d)/g, '[PHONE]')
    .replace(/(?<!\d)\d{4}[\s.-]?\d{4}[\s.-]?\d{4}(?!\d)/g, '[AADHAAR]')
    .replace(/(?<!\d)\d{12}(?!\d)/g, '[AADHAAR]')
    .replace(/(?<![\d-])(?:\+?\d[\s().-]*){9,18}\d(?![\d-])/g, '[NUMBER]')
    .replace(/(?:\b(?:aadhaa?r|uid|pan|mobile|phone|tel|contact|account|pin\s*code)|आधार|मोबाइल|मोबाईल|फोन|खाते|पिनकोड)\s*(?:number|no\.?|नंबर|क्रमांक)?\s*[:#=-]?\s*[\d+][\d .()-]*/giu, '[ID]')
    .replace(/(?:\b(?:my name is|name\s*:|i am|i'm|mr\.?|mrs\.?|ms\.?|dr\.?)|माझे नाव|माझं नाव|मेरा नाम|नाम\s*:|नाव\s*:|श्री\.?|श्रीमती)\s+[\p{L}\p{M}.'’-]+(?:\s+(?!(?:and|from|reporting|living|near|at|is|है|आहे|और|आणि|का|की|यांनी|ने)\s)[\p{L}\p{M}.'’-]+){0,2}/giu, '[NAME]')
    .replace(/(?:\b(?:my address is|address|residing at|i live at|flat|house|apartment|plot|room)\b|पत्ता|पता|घर क्रमांक|घर नं|मकान|फ्लॅट|फ्लैट|राहतो|राहते)\s*(?:(?:no\.?|number|नंबर|क्रमांक)\s*)?[:#=-]?\s*(?:\d|[\p{L}\p{M}])[^;\n।.!?]{0,100}/giu, '[ADDRESS]')
    .replace(/\b\d{1,5}\s+(?:[\p{L}\p{M}]+\s+){1,4}(?:road|street|lane|avenue|rd|st)\b/giu, '[ADDRESS]');
}

export function privateIssue(text: string) {
  return protection.test(normalize(text));
}

export async function maskFields(values: string[]) {
  const local = values.map(maskSensitiveText);
  const masked = await redactNames(local).catch(() => null);
  return {
    // Do not save unchecked free text if the entity recognizer fails.
    fields: masked ?? local.map(text => text ? '[Withheld for privacy]' : ''),
    unavailable: !masked,
    changed: values.some((value, i) => value !== (masked ?? local)[i]),
  };
}

async function guard(text: string) {
  try {
    const base = new URL(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
    if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) return 'unavailable';
    const response = await fetch(new URL('/api/chat', base), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(12000),
      body: JSON.stringify({ model: process.env.SAFETY_MODEL || 'llama-guard3:1b', stream: false,
        messages: [{ role: 'user', content: text }], options: { temperature: 0, num_predict: 24 } }),
    });
    if (!response.ok) return 'unavailable';
    const verdict = (await response.json()).message?.content?.trim().toLowerCase();
    return verdict === 'safe' ? 'safe' : /^unsafe\b/.test(verdict) ? 'unsafe' : 'unavailable';
  } catch { return 'unavailable'; }
}

export async function screenIntake(values: string[], alreadyProtected = false) {
  const combined = normalize(values.join('\n'));
  const protectedFiling = alreadyProtected || privateIssue(combined);
  const instruction = injection.test(combined.replace(/\s+/g, ' '));
  const { fields, unavailable, changed } = await maskFields(values);
  const reasonCodes: string[] = [];
  if (protectedFiling) reasonCodes.push('PROTECTED_REVIEW');
  if (instruction) reasonCodes.push('INSTRUCTION_DETECTED');
  if (unavailable) reasonCodes.push('PII_SCREEN_UNAVAILABLE');
  else if (changed) reasonCodes.push('PERSONAL_DETAILS_MASKED');
  const verdict = protectedFiling || instruction || unavailable ? 'skipped' : await guard(fields.join('\n'));
  if (verdict === 'unsafe') reasonCodes.push('GUARD_UNSAFE');
  if (verdict === 'unavailable') reasonCodes.push('GUARD_UNAVAILABLE');
  const safetyFlagged = instruction || verdict === 'unsafe';
  return { fields, maskedText: fields[0], protectedFiling, reasonCodes, safetyFlagged,
    requiresHumanReview: reasonCodes.length > 0,
    manualOnly: verdict !== 'safe', unavailable };
}
