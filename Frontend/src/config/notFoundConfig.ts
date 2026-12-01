import type { SiteLanguage } from './siteConfig';

export interface NotFoundTranslation {
  badge: string;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  homeBtn: string;
  intakeBtn: string;
  trackerBtn: string;
}

export const NOT_FOUND_ROUTES = {
  home: '/',
  intake: '/intake',
  tracker: '/tracker',
} as const;

export const notFoundTranslations: Record<SiteLanguage, NotFoundTranslation> = {
  en: {
    badge: 'Error 404 • Route Not Found',
    code: '404',
    title: 'Page Not Found',
    subtitle: 'The requested civic portal route does not exist or may have moved.',
    description:
      'Please check the web address or use one of the official Lok Sahay citizen portals below to continue.',
    homeBtn: 'Go to Home',
    intakeBtn: 'File a Grievance',
    trackerBtn: 'Track Grievance',
  },
  hi: {
    badge: 'त्रुटि 404 • पृष्ठ उपलब्ध नहीं',
    code: '404',
    title: 'पृष्ठ नहीं मिला',
    subtitle: 'आप जिस पोर्टल पृष्ठ को खोज रहे हैं वह मौजूद नहीं है या स्थानांतरित हो गया है।',
    description:
      'कृपया वेब पता जांचें या आगे बढ़ने के लिए नीचे दिए गए आधिकारिक लोक सहाय विकल्पों का उपयोग करें।',
    homeBtn: 'होम पर जाएं',
    intakeBtn: 'शिकायत दर्ज करें',
    trackerBtn: 'स्थिति ट्रैक करें',
  },
  mr: {
    badge: 'त्रुटी ४०४ • पृष्ठ सापडले नाही',
    code: '404',
    title: 'पृष्ठ उपलब्ध नाही',
    subtitle: 'आपण शोधत असलेले पोर्टल पृष्ठ अस्तित्वात नाही किंवा हलवले गेले आहे.',
    description:
      'कृपया वेब पत्ता तपासा किंवा पुढे जाण्यासाठी खालील अधिकृत लोक सहाय पर्यायांचा वापर करा.',
    homeBtn: 'मुख्यपृष्ठावर जा',
    intakeBtn: 'तक्रार दाखल करा',
    trackerBtn: 'स्थिती तपासा',
  },
};
