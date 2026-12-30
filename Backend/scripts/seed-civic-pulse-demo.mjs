import { createCipheriv, hkdfSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..');

// Load Backend/.env only for variables not already set in the environment.
const envPath = path.join(backendDir, '.env');
if (fs.existsSync(envPath)) {
  const envText = fs.readFileSync(envPath, 'utf8');
  for (const line of envText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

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

  // 1. Approved active public advisories (4 visible in panel, 2 more scrollable)
  const advisories = [
    {
      id: 'ADV-LOCAL-001',
      title: 'Water supply disruption in Vazirabad',
      description:
        'Scheduled pipeline valve replacement is underway near Vazirabad junction. Water tanker support is deployed across affected lanes.',
      locality: 'Vazirabad',
      department: 'Water Supply Department',
      severity: 'CRITICAL',
      status: 'ACTIVE',
      approvedBy: 'ADM-NANDED-01',
      expectedRestorationAt: new Date(now + 4 * hour),
      publishedAt: new Date(now - 2 * min),
      expiresAt: new Date(now + 2 * day),
    },
    {
      id: 'ADV-LOCAL-002',
      title: 'Road repairs in Shivaji Nagar',
      description:
        'Resurfacing and drainage chamber leveling work is active on the main stretch. Commuters are advised to use alternate lanes.',
      locality: 'Shivaji Nagar',
      department: 'Public Works Department',
      severity: 'HIGH',
      status: 'ACTIVE',
      approvedBy: 'ADM-NANDED-01',
      expectedRestorationAt: new Date(now + 18 * hour),
      publishedAt: new Date(now - 25 * min),
      expiresAt: new Date(now + 3 * day),
    },
    {
      id: 'ADV-LOCAL-003',
      title: 'Power outage in Taroda',
      description:
        'Feeder maintenance is in progress for Taroda Naka residential blocks. Power is being restored in phases.',
      locality: 'Taroda',
      department: 'Electricity Distribution',
      severity: 'HIGH',
      status: 'ACTIVE',
      approvedBy: 'ADM-NANDED-01',
      expectedRestorationAt: null,
      publishedAt: new Date(now - 45 * min),
      expiresAt: new Date(now + 12 * hour),
    },
    {
      id: 'ADV-LOCAL-004',
      title: 'Traffic diversion near Station Road',
      description:
        'One-way diversion implemented near Station Road overbridge due to culvert inspection work. Heavy vehicles rerouted.',
      locality: 'Station Road',
      department: 'Traffic Engineering Cell',
      severity: 'MEDIUM',
      status: 'ACTIVE',
      approvedBy: 'ADM-NANDED-01',
      expectedRestorationAt: new Date(now + 8 * hour),
      publishedAt: new Date(now - 2 * hour),
      expiresAt: new Date(now + day),
    },
    {
      id: 'ADV-LOCAL-005',
      title: 'Storm drain desilting in Itwara',
      description:
        'Nighttime desilting trucks are operating near Itwara market lane. Avoid roadside parking during maintenance hours.',
      locality: 'Itwara',
      department: 'Sewer Maintenance Cell',
      severity: 'MEDIUM',
      status: 'ACTIVE',
      approvedBy: 'ADM-NANDED-01',
      expectedRestorationAt: null,
      publishedAt: new Date(now - 5 * hour),
      expiresAt: new Date(now + 2 * day),
    },
    {
      id: 'ADV-LOCAL-006',
      title: 'Streetlight testing in CIDCO',
      description:
        'LED fixture calibration is scheduled across Sector N-2 avenues between 10 PM and 12 AM.',
      locality: 'CIDCO',
      department: 'Urban Forestry & Lighting',
      severity: 'LOW',
      status: 'ACTIVE',
      approvedBy: 'ADM-NANDED-01',
      expectedRestorationAt: null,
      publishedAt: new Date(now - 9 * hour),
      expiresAt: new Date(now + 2 * day),
    },
  ];

  for (const row of advisories) {
    await prisma.publicAdvisory.upsert({
      where: { id: row.id },
      create: row,
      update: row,
    });
  }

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
        seededAdvisories: advisories.length,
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
