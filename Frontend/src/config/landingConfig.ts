import type { SiteLanguage } from './siteConfig';

export interface LandingHeroTranslation {
  headlinePrefix: string;
  headlineHighlight: string;
  subtitle: string;
  primaryCta: string;
  secondaryCta: string;
  trustLine: string;
  keyFeaturesTitle: string;
  features: {
    file: { title: string; description: string };
    track: { title: string; description: string };
    participate: { title: string; description: string };
  };
}

export const LANDING_ROUTES = {
  intake: '/intake',
  tracker: '/tracker',
  faqsHash: '#faqs',
} as const;

export const landingTranslations: Record<SiteLanguage, LandingHeroTranslation> = {
  en: {
    headlinePrefix: 'Your Voice, ',
    headlineHighlight: 'Our Priority',
    subtitle:
      'Report Nanded District civic & municipal service issues and track resolution in real time. Together, let’s build a more responsive and accountable local administration.',
    primaryCta: 'File a Grievance',
    secondaryCta: 'Track Your Grievance',
    trustLine:
      'Nanded District municipal service desk • Replies are sent in your selected language',
    keyFeaturesTitle: 'Key Features',
    features: {
      file: {
        title: 'File Your Grievance',
        description: 'Submit your complaint in just a few simple steps.',
      },
      track: {
        title: 'Track Your Complaint',
        description: 'Check the status of your grievance anytime, anywhere.',
      },
      participate: {
        title: 'Be a Part of a Responsive India',
        description: 'Help us improve public services for a better tomorrow.',
      },
    },
  },
  hi: {
    headlinePrefix: 'आपकी आवाज़, ',
    headlineHighlight: 'हमारी प्राथमिकता',
    subtitle:
      'नांदेड़ जिले की नागरिक और नगरपालिका सेवाओं से जुड़ी शिकायतें आसानी से दर्ज करें और रीयल-टाइम में उनकी स्थिति ट्रैक करें। आइए मिलकर अधिक उत्तरदायी प्रशासन बनाएं।',
    primaryCta: 'शिकायत दर्ज करें',
    secondaryCta: 'शिकायत ट्रैक करें',
    trustLine: 'नांदेड़ जिला नागरिक सेवा पोर्टल • उत्तर आपकी चुनी हुई भाषा में भेजे जाते हैं',
    keyFeaturesTitle: 'प्रमुख विशेषताएँ',
    features: {
      file: {
        title: 'अपनी शिकायत दर्ज करें',
        description: 'केवल कुछ आसान चरणों में अपनी शिकायत सबमिट करें।',
      },
      track: {
        title: 'शिकायत की स्थिति जानें',
        description: 'कहीं से भी और कभी भी अपनी शिकायत की प्रगति देखें।',
      },
      participate: {
        title: 'सजग भारत का हिस्सा बनें',
        description: 'बेहतर भविष्य के लिए जन सेवाओं को सुधारने में सहयोग करें।',
      },
    },
  },
  mr: {
    headlinePrefix: 'तुमचा आवाज, ',
    headlineHighlight: 'आमचे प्राधान्य',
    subtitle:
      'नांदेड जिल्ह्यातील नागरी व महानगरपालिका सेवांबाबतच्या तक्रारी सहज दाखल करा आणि त्यांची स्थिती थेट तपासा. चला एकत्र येऊन अधिक संवेदनशील व उत्तरदायी प्रशासन घडवूया.',
    primaryCta: 'तक्रार दाखल करा',
    secondaryCta: 'तक्रार ट्रॅक करा',
    trustLine: 'नांदेड जिल्हा नागरी सेवा पोर्टल • उत्तरे तुमच्या निवडलेल्या भाषेत पाठवली जातात',
    keyFeaturesTitle: 'प्रमुख वैशिष्ट्ये',
    features: {
      file: {
        title: 'तुमची तक्रार नोंदवा',
        description: 'केवळ काही सोप्या टप्प्यांत तुमची तक्रार सादर करा.',
      },
      track: {
        title: 'तक्रारीची स्थिती पहा',
        description: 'कधीही आणि कुठूनही तुमच्या तक्रारीची प्रगती तपासा.',
      },
      participate: {
        title: 'सजग भारताचा भाग व्हा',
        description: 'उद्याच्या चांगल्या भविष्यासाठी सार्वजनिक सेवा सुधारण्यास मदत करा.',
      },
    },
  },
};
