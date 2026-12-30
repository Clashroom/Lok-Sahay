import type { Language } from '../context/AppContext';
import type { PublicAlertSeverity } from '../types/civicPulse';

export interface CivicPulseStrings {
  openLabel: string;
  closeLabel: string;
  dialogLabel: string;
  alertsHeading: string;
  hotspotsHeading: string;
  hotspotsWindowNote: (days: number) => string;
  incidentLabel: (count: number) => string;
  noAlerts: string;
  noHotspots: string;
  loadError: string;
  retryBtn: string;
  staleNote: string;
  offlineNote: string;
  backToAlerts: string;
  detailLocality: string;
  detailDepartment: string;
  detailStatus: string;
  detailSeverity: string;
  detailPublished: string;
  detailExpectedRestoration: string;
  detailLastVerified: string;
  detailStatusActive: string;
  detailStatusResolved: string;
  severityLabels: Record<PublicAlertSeverity, string>;
  lastUpdatedJustNow: string;
  lastUpdatedMinutes: (mins: number) => string;
  lastUpdatedHours: (hours: number) => string;
  lastUpdatedDays: (days: number) => string;
  lastUpdatedPrefix: string;
}

export const CIVIC_PULSE_COPY: Record<Language, CivicPulseStrings> = {
  en: {
    openLabel: 'Open civic alerts and hotspots',
    closeLabel: 'Close civic alerts and hotspots',
    dialogLabel: 'Civic alerts and hotspots',
    alertsHeading: 'Alerts',
    hotspotsHeading: 'Hotspots',
    hotspotsWindowNote: (days) => `Top localities ranked by confirmed public incidents in the latest ${days} completed days.`,
    incidentLabel: (count) => `${count} ${count === 1 ? 'incident' : 'incidents'}`,
    noAlerts: 'No active alerts at the moment.',
    noHotspots: 'No significant hotspots detected.',
    loadError: 'Unable to load civic updates.',
    retryBtn: 'Retry',
    staleNote: 'Showing cached data',
    offlineNote: 'Offline — showing cached data',
    backToAlerts: 'Back to Alerts',
    detailLocality: 'Affected Locality',
    detailDepartment: 'Department',
    detailStatus: 'Status',
    detailSeverity: 'Priority',
    detailPublished: 'Published',
    detailExpectedRestoration: 'Expected Restoration',
    detailLastVerified: 'Last Verified',
    detailStatusActive: 'Active',
    detailStatusResolved: 'Resolved',
    severityLabels: {
      CRITICAL: 'Critical',
      HIGH: 'High',
      MEDIUM: 'Medium',
      LOW: 'Low',
    },
    lastUpdatedJustNow: 'just now',
    lastUpdatedMinutes: (m) => `${m} min ago`,
    lastUpdatedHours: (h) => `${h} ${h === 1 ? 'hour' : 'hours'} ago`,
    lastUpdatedDays: (d) => `${d} ${d === 1 ? 'day' : 'days'} ago`,
    lastUpdatedPrefix: 'Last updated',
  },
  hi: {
    openLabel: 'नागरिक अलर्ट और हॉटस्पॉट खोलें',
    closeLabel: 'नागरिक अलर्ट और हॉटस्पॉट बंद करें',
    dialogLabel: 'नागरिक अलर्ट और हॉटस्पॉट',
    alertsHeading: 'अलर्ट',
    hotspotsHeading: 'हॉटस्पॉट',
    hotspotsWindowNote: (days) => `पिछले ${days} पूर्ण दिनों में पुष्ट सार्वजनिक घटनाओं के आधार पर शीर्ष क्षेत्र।`,
    incidentLabel: (count) => `${count} घटनाएँ`,
    noAlerts: 'इस समय कोई सक्रिय अलर्ट नहीं है।',
    noHotspots: 'कोई प्रमुख हॉटस्पॉट नहीं मिला।',
    loadError: 'नागरिक अपडेट लोड नहीं हो सके।',
    retryBtn: 'पुनः प्रयास करें',
    staleNote: 'सहेजा गया डेटा दिखाया जा रहा है',
    offlineNote: 'ऑफ़लाइन — सहेजा गया डेटा',
    backToAlerts: 'अलर्ट पर वापस जाएँ',
    detailLocality: 'प्रभावित क्षेत्र',
    detailDepartment: 'विभाग',
    detailStatus: 'स्थिति',
    detailSeverity: 'प्राथमिकता',
    detailPublished: 'प्रकाशित',
    detailExpectedRestoration: 'अपेक्षित बहाली',
    detailLastVerified: 'अंतिम सत्यापन',
    detailStatusActive: 'सक्रिय',
    detailStatusResolved: 'समाधानित',
    severityLabels: {
      CRITICAL: 'अत्यंत गंभीर',
      HIGH: 'उच्च',
      MEDIUM: 'मध्यम',
      LOW: 'सामान्य',
    },
    lastUpdatedJustNow: 'अभी-अभी',
    lastUpdatedMinutes: (m) => `${m} मिनट पहले`,
    lastUpdatedHours: (h) => `${h} घंटे पहले`,
    lastUpdatedDays: (d) => `${d} दिन पहले`,
    lastUpdatedPrefix: 'अंतिम अपडेट',
  },
  mr: {
    openLabel: 'नागरी सूचना आणि हॉटस्पॉट उघडा',
    closeLabel: 'नागरी सूचना आणि हॉटस्पॉट बंद करा',
    dialogLabel: 'नागरी सूचना आणि हॉटस्पॉट',
    alertsHeading: 'सूचना',
    hotspotsHeading: 'हॉटस्पॉट',
    hotspotsWindowNote: (days) => `मागील ${days} पूर्ण दिवसांतील पुष्ट सार्वजनिक घटनांवर आधारित प्रमुख भाग.`,
    incidentLabel: (count) => `${count} घटना`,
    noAlerts: 'सध्या कोणतीही सक्रिय सूचना नाही.',
    noHotspots: 'सध्या कोणताही प्रमुख हॉटस्पॉट आढळला नाही.',
    loadError: 'नागरी अद्यतने लोड करता आली नाहीत.',
    retryBtn: 'पुन्हा प्रयत्न करा',
    staleNote: 'जतन केलेला डेटा दर्शवत आहे',
    offlineNote: 'ऑफलाइन — जतन केलेला डेटा',
    backToAlerts: 'सूचनांकडे परत जा',
    detailLocality: 'प्रभावित परिसर',
    detailDepartment: 'विभाग',
    detailStatus: 'स्थिती',
    detailSeverity: 'प्राधान्य',
    detailPublished: 'प्रसिद्धी वेळ',
    detailExpectedRestoration: 'अपेक्षित पूर्ववत वेळ',
    detailLastVerified: 'शेवटची पडताळणी',
    detailStatusActive: 'सक्रिय',
    detailStatusResolved: 'निवारण झाले',
    severityLabels: {
      CRITICAL: 'अतितातडीचे',
      HIGH: 'उच्च',
      MEDIUM: 'मध्यम',
      LOW: 'सामान्य',
    },
    lastUpdatedJustNow: 'आत्ताच',
    lastUpdatedMinutes: (m) => `${m} मिनिटांपूर्वी`,
    lastUpdatedHours: (h) => `${h} तासांपूर्वी`,
    lastUpdatedDays: (d) => `${d} दिवसांपूर्वी`,
    lastUpdatedPrefix: 'शेवटचे अद्यतन',
  },
};

export function formatRelativeUpdated(
  iso: string | null,
  nowMs: number,
  copy: CivicPulseStrings,
): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return `${copy.lastUpdatedPrefix} ${copy.lastUpdatedJustNow}`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${copy.lastUpdatedPrefix} ${copy.lastUpdatedMinutes(mins)}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${copy.lastUpdatedPrefix} ${copy.lastUpdatedHours(hours)}`;
  const days = Math.floor(hours / 24);
  return `${copy.lastUpdatedPrefix} ${copy.lastUpdatedDays(days)}`;
}
