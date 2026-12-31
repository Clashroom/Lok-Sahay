export type SiteLanguage = 'en' | 'hi' | 'mr';
export type SiteFontSize = 'sm' | 'md' | 'lg';
export type AppMode = 'local' | 'connected' | 'preview';

const rawAppMode = (import.meta.env.VITE_APP_MODE ?? '').trim().toLowerCase();
export const isLoopbackHost =
  typeof location !== 'undefined' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

// Default to public preview on non-connected production builds; allow explicit connected demo mode
// and loopback-only local development mode.
export const APP_MODE: AppMode =
  rawAppMode === 'connected'
    ? 'connected'
    : (rawAppMode === 'local' || (rawAppMode === '' && import.meta.env.DEV)) &&
        import.meta.env.DEV &&
        isLoopbackHost
      ? 'local'
      : 'preview';

export const ENABLE_BACKEND_API = APP_MODE === 'local' || APP_MODE === 'connected';

const rawApiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
export const API_BASE_URL = (rawApiBaseUrl || '/api').replace(/\/+$/, '');

export interface FaqConfigItem {
  q: string;
  a: string;
}

export interface SiteTranslationSlice {
  common: {
    portalName: string;
    portalTagline: string;
    home: string;
    backToHome: string;
    close: string;
    cancel: string;
    languageName: string;
  };
  topBar: {
    brandTitle: string;
    skipToContent: string;
    fontDecreaseLabel: string;
    fontResetLabel: string;
    fontIncreaseLabel: string;
    languageLabel: string;
  };
  nav: {
    home: string;
    citizenDashboard: string;
    fileGrievance: string;
    trackStatus: string;
    faqs: string;
    contactUs: string;
    login: string;
    openMenu: string;
    closeMenu: string;
  };
  footer: {
    brandTitle: string;
    brandSubtitle: string;
    quickLinksTitle: string;
    supportColumnTitle: string;
    helplineTitle: string;
    helplineTollFree: string;
    helplineHours: string;
    accessibilityTitle: string;
    accessibilityNote: string;
    howItWorksLabel: string;
    officerDeskLabel: string;
    backToTopLabel: string;
    slogan: string;
    copyright: string;
  };
  modals: {
    faqs: {
      title: string;
      subtitle: string;
      items: FaqConfigItem[];
      closeBtn: string;
    };
    contact: {
      title: string;
      subtitle: string;
      tollFreeLabel: string;
      tollFreeHours: string;
      tollFreeNumber: string;
      whatsappLabel: string;
      whatsappHint: string;
      whatsappNumber: string;
      emailLabel: string;
      emailHint: string;
      emailAddress: string;
      emergencyLabel: string;
      emergencyDesc: string;
      emergencyNumber: string;
      closeBtn: string;
    };
    login: {
      title: string;
      subtitle: string;
      citizenTab: string;
      officerTab: string;
      aadhaarLabel: string;
      aadhaarPlaceholder: string;
      noAadhaarPrompt: string;
      createAadhaarLink: string;
      otpLabel: string;
      otpPlaceholder: string;
      sendOtpBtn: string;
      verifyBtn: string;
      officerIdLabel: string;
      officerIdPlaceholder: string;
      passwordLabel: string;
      passwordPlaceholder: string;
      officerLoginBtn: string;
      offlineNoticeTitle: string;
      offlineNoticeBody: string;
      demoSuccessMessage: string;
      emptyCitizenError: string;
      invalidAadhaarError: string;
      emptyOfficerError: string;
      closeBtn: string;
    };
  };
}

export const FONT_SCALE_PX: Record<SiteFontSize, string> = {
  sm: '14px',
  md: '16px',
  lg: '20px',
};

export const LANGUAGE_OPTIONS: { code: SiteLanguage; label: string; nativeLabel: string }[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'हिन्दी', nativeLabel: 'हिन्दी' },
  { code: 'mr', label: 'मराठी', nativeLabel: 'मराठी' },
];

export const CONTACT_CHANNELS = {
  tollFreeHref: 'tel:18002330244',
  whatsappHref: 'https://wa.me/919152289244',
  emailHref: 'mailto:clashroom.dev@gmail.com',
  emergencyHref: 'tel:112',
  githubRepoHref: 'https://github.com/Clashroom/Lok-Sahay',
} as const;

export const SITE_SETTINGS = {
  fontScalePx: FONT_SCALE_PX,
  languageOptions: LANGUAGE_OPTIONS,
  contactChannels: CONTACT_CHANNELS,
} as const;

export const siteTranslations: Record<SiteLanguage, SiteTranslationSlice> = {
  en: {
    common: {
      portalName: 'Lok Sahay',
      portalTagline: 'Civic Grievance Redressal Portal',
      home: 'Home',
      backToHome: 'Back to Home',
      close: 'Close',
      cancel: 'Cancel',
      languageName: 'English',
    },
    topBar: {
      brandTitle: 'Lok Sahay • Civic Redressal Portal',
      skipToContent: 'Skip to Main Content',
      fontDecreaseLabel: 'Decrease text size',
      fontResetLabel: 'Default text size',
      fontIncreaseLabel: 'Increase text size',
      languageLabel: 'Language',
    },
    nav: {
      home: 'Home',
      citizenDashboard: 'My Dashboard',
      fileGrievance: 'File a Grievance',
      trackStatus: 'Track Status',
      faqs: 'FAQs',
      contactUs: 'Contact Us',
      login: 'Login',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
    },
    footer: {
      brandTitle: 'Lok Sahay',
      brandSubtitle: 'Intelligent Grievance Redressal System',
      quickLinksTitle: 'Citizen Services',
      supportColumnTitle: 'Help & Governance',
      helplineTitle: '24×7 Citizen Helpdesk',
      helplineTollFree: 'Toll-Free: 1800-XXX-0244',
      helplineHours: 'Available Monday to Sunday (24×7)',
      accessibilityTitle: 'Portal Languages',
      accessibilityNote: 'An accessible, citizen-centric portal simplifying grievance registration, tracking, and resolution. Supports English, हिन्दी & मराठी, with adjustable text scaling for everyone.',
      howItWorksLabel: 'How It Works',
      officerDeskLabel: 'Officer Console',
      backToTopLabel: 'Back to Top',
      slogan: 'Satyameva Jayate • Responsive Governance for Every Citizen',
      copyright: '© 2026 Lok Sahay Civic Redressal Portal. All rights reserved.',
    },
    modals: {
      faqs: {
        title: 'Frequently Asked Questions',
        subtitle: 'Quick answers about filing, routing, and tracking civic grievances.',
        items: [
          {
            q: 'How does Protected Filing safeguard my identity?',
            a: 'When Protected Filing (identity hiding) is enabled, your personal contact details are withheld from ward-level teams and the case opens using only your official tracking code.',
          },
          {
            q: 'Is mobile/contact verification mandatory to submit a grievance?',
            a: ENABLE_BACKEND_API ? 'Standard filings require OTP sign-in. Protected filings skip OTP and can be tracked by ticket ID.' : 'No. Contact verification is optional (running in local preview mode) and is automatically skipped for Protected Filing submissions, which issue a standalone tracking code.',
          },
          {
            q: 'What happens if my issue is marked Resolved without actual work?',
            a: 'Our Citizen Closure Confirmation Gate requires your confirmation on the Tracker page. Selecting "No, Reopen Grievance" reopens the same ticket. High-priority disputes go to the administrator first.',
          },
          {
            q: 'How are target SLA timelines calculated?',
            a: 'SLA values follow category policy tiers—ranging from 12 hours (Critical) and 24 hours (High) to 48 hours (Medium) and 7 days (Low)—calculated from civic category policy data.',
          },
          {
            q: 'Can I file a grievance using voice notes in Hindi or Marathi?',
            a: 'Yes. On the File a Grievance page, click the Voice Note button next to the Chat Assistant send bar to record or preview audio in English, हिन्दी, or मराठी—the assistant automatically extracts category and location details.',
          },
          {
            q: 'How does the portal handle duplicate complaints from the same locality?',
            a: 'Multiple reports describing the same civic issue in a locality are grouped into an Incident Cluster for officers so crews can resolve the root cause together without exposing individual complainant details.',
          },
        ],
        closeBtn: 'Close',
      },
      contact: {
        title: 'Citizen Helpdesk & Support',
        subtitle: 'Reach our 24×7 municipal grievance assistance desk through any channel below:',
        tollFreeLabel: 'Toll-Free Helpline',
        tollFreeHours: 'Mon–Sun • 24×7 Assistance',
        tollFreeNumber: '1800-XXX-0244',
        whatsappLabel: 'WhatsApp Grievance Bot',
        whatsappHint: 'Send text, photo, or voice note',
        whatsappNumber: '+91 915XX-XX244',
        emailLabel: 'Email Support',
        emailHint: 'Official escalation & audit',
        emailAddress: 'clashroom.dev@gmail.com',
        emergencyLabel: 'Emergency Civic Control Room',
        emergencyDesc: 'For urgent water main bursts, fallen power lines, or flood hazards',
        emergencyNumber: '1916 / 112',
        closeBtn: 'Close',
      },
      login: {
        title: 'Portal Sign In',
        subtitle: 'Access your citizen grievance history or municipal officer dashboard.',
        citizenTab: 'Citizen Login',
        officerTab: 'Municipal Officer',
        aadhaarLabel: 'Aadhaar Number',
        aadhaarPlaceholder: 'e.g. 4281 9034 4812',
        noAadhaarPrompt: "Don't have Aadhaar number?",
        createAadhaarLink: 'Create one',
        otpLabel: 'One-Time Password (OTP)',
        otpPlaceholder: 'Enter 6-digit OTP',
        sendOtpBtn: 'Request OTP',
        verifyBtn: 'Continue as Citizen',
        officerIdLabel: 'Officer Employee / Portal ID',
        officerIdPlaceholder: 'e.g. PMC-JE-1042',
        passwordLabel: 'Portal Passkey',
        passwordPlaceholder: 'Enter portal password',
        officerLoginBtn: 'Sign In to Officer Desk',
        offlineNoticeTitle: 'Local Preview Mode',
        offlineNoticeBody:
          'Authentication services are in offline preview mode. You can file and track grievances directly without signing in.',
        demoSuccessMessage:
          'Preview login verified! Use File a Grievance or Track Status to test live local persistence.',
        emptyCitizenError: 'Enter your 12-digit Aadhaar number to continue.',
        invalidAadhaarError: 'Please enter a valid 12-digit Aadhaar number.',
        emptyOfficerError: 'Enter both your Officer Portal ID and passkey to sign in.',
        closeBtn: 'Close',
      },
    },
  },
  hi: {
    common: {
      portalName: 'लोक सहाय',
      portalTagline: 'नागरिक शिकायत निवारण पोर्टल',
      home: 'होम',
      backToHome: 'होम पेज पर जाएं',
      close: 'बंद करें',
      cancel: 'रद्द करें',
      languageName: 'हिन्दी',
    },
    topBar: {
      brandTitle: 'लोक सहाय • नागरिक शिकायत निवारण पोर्टल',
      skipToContent: 'मुख्य सामग्री पर जाएं',
      fontDecreaseLabel: 'फ़ॉन्ट आकार छोटा करें',
      fontResetLabel: 'सामान्य फ़ॉन्ट आकार',
      fontIncreaseLabel: 'फ़ॉन्ट आकार बड़ा करें',
      languageLabel: 'भाषा',
    },
    nav: {
      home: 'होम',
      citizenDashboard: 'मेरा डैशबोर्ड',
      fileGrievance: 'शिकायत दर्ज करें',
      trackStatus: 'स्थिति ट्रैक करें',
      faqs: 'सामान्य प्रश्न',
      contactUs: 'संपर्क करें',
      login: 'लॉगिन',
      openMenu: 'नेविगेशन मेनू खोलें',
      closeMenu: 'नेविगेशन मेनू बंद करें',
    },
    footer: {
      brandTitle: 'लोक सहाय',
      brandSubtitle: 'स्मार्ट नगरपालिका एवं जिला शिकायत निवारण प्रणाली',
      quickLinksTitle: 'नागरिक सेवाएँ',
      supportColumnTitle: 'सहायता व पारदर्शिता',
      helplineTitle: '24×7 नागरिक हेल्पडेस्क',
      helplineTollFree: 'टोल-फ्री: 1800-XXX-0244',
      helplineHours: 'सोमवार से रविवार (24×7 उपलब्ध)',
      accessibilityTitle: 'पोर्टल भाषाएँ',
      accessibilityNote: 'अंग्रेजी, हिन्दी और मराठी भाषाओं तथा टेक्स्ट आकार नियंत्रण के साथ सुलभ पोर्टल।',
      howItWorksLabel: 'कार्यप्रणाली जानें',
      officerDeskLabel: 'अधिकारी डेस्क',
      backToTopLabel: 'शीर्ष पर जाएँ',
      slogan: 'सत्यमेव जयते • हर नागरिक के लिए उत्तरदायी शासन',
      copyright: '© 2026 लोक सहाय नागरिक शिकायत निवारण पोर्टल। सर्वाधिकार सुरक्षित।',
    },
    modals: {
      faqs: {
        title: 'अक्सर पूछे जाने वाले प्रश्न (FAQs)',
        subtitle: 'शिकायत दर्ज करने, विभागीय आवंटन और ट्रैकिंग से जुड़े मुख्य प्रश्न।',
        items: [
          {
            q: 'सुरक्षित शिकायत मोड (Protected Filing) मेरी पहचान कैसे बचाता है?',
            a: 'सुरक्षित शिकायत मोड चालू होने पर आपका नाम व संपर्क विवरण वार्ड स्तर की टीमों से गोपनीय रहता है और शिकायत केवल आपके आधिकारिक ट्रैकिंग कोड से खुलती है।',
          },
          {
            q: 'क्या शिकायत दर्ज करने के लिए मोबाइल/संपर्क सत्यापन अनिवार्य है?',
            a: ENABLE_BACKEND_API ? 'सामान्य शिकायत के लिए OTP आवश्यक है। सुरक्षित शिकायत के लिए नहीं।' : 'नहीं। संपर्क सत्यापन वैकल्पिक है (स्थानीय प्रीव्यू मोड में) और सुरक्षित शिकायत मोड में इसे स्वतः छोड़ दिया जाता है, जहाँ आपको केवल ट्रैकिंग कोड मिलता है।',
          },
          {
            q: 'यदि काम पूरा हुए बिना शिकायत को Resolved दिखाया जाए तो क्या करें?',
            a: 'ट्रैकर पेज पर "नागरिक समापन पुष्टि गेट" मौजूद है। "नहीं, शिकायत पुनः खोलें" चुनने पर मामला तुरंत संबंधित अधिकारी को भेज दिया जाता है।',
          },
          {
            q: 'लक्ष्य समयसीमा (SLA) की गणना कैसे होती है?',
            a: 'SLA मान श्रेणी नीति के अनुसार तय होते हैं — 12 घंटे (अति-गंभीर), 24 घंटे (उच्च), 48 घंटे (मध्यम) से लेकर 7 दिन (सामान्य) तक।',
          },
          {
            q: 'क्या मैं हिन्दी या मराठी में वॉइस नोट से शिकायत दर्ज कर सकता हूँ?',
            a: 'हाँ। शिकायत दर्ज करें पेज पर चैट असिस्टेंट के Send बटन के पास वॉइस नोट बटन से आप English, हिन्दी या मराठी में बोलकर शिकायत दर्ज कर सकते हैं—सहायक अपने आप श्रेणी व स्थान का सुझाव देता है।',
          },
          {
            q: 'एक ही क्षेत्र से कई समान शिकायतें आने पर पोर्टल उन्हें कैसे संभालता है?',
            a: 'एक ही क्षेत्र की संबंधित शिकायतों को अधिकारी डैशबोर्ड पर एक Incident Cluster में जोड़ा जाता है, ताकि किसी भी नागरिक की निजी जानकारी साझा किए बिना मूल समस्या का सामूहिक समाधान हो सके।',
          },
        ],
        closeBtn: 'बंद करें',
      },
      contact: {
        title: 'नागरिक हेल्पडेस्क एवं सहायता',
        subtitle: 'नीचे दिए गए किसी भी माध्यम से हमारी 24×7 नगर सहायता टीम से संपर्क करें:',
        tollFreeLabel: 'टोल-फ्री हेल्पलाइन',
        tollFreeHours: 'सोम–रवि • 24×7 सहायता',
        tollFreeNumber: '1800-XXX-0244',
        whatsappLabel: 'व्हाट्सएप शिकायत बॉट',
        whatsappHint: 'संदेश, फोटो या वॉइस नोट भेजें',
        whatsappNumber: '+91 915XX-XX244',
        emailLabel: 'ईमेल सहायता',
        emailHint: 'आधिकारिक एस्केलेशन एवं ऑडिट',
        emailAddress: 'clashroom.dev@gmail.com',
        emergencyLabel: 'आपातकालीन नागरिक नियंत्रण कक्ष',
        emergencyDesc: 'मुख्य पाइपलाइन फटने, बिजली के तार गिरने या बाढ़ की आपात स्थिति के लिए',
        emergencyNumber: '1916 / 112',
        closeBtn: 'बंद करें',
      },
      login: {
        title: 'पोर्टल लॉगिन',
        subtitle: 'अपना नागरिक शिकायत इतिहास या नगर अधिकारी डैशबोर्ड खोलें।',
        citizenTab: 'नागरिक लॉगिन',
        officerTab: 'नगर अधिकारी',
        aadhaarLabel: 'आधार नंबर',
        aadhaarPlaceholder: 'उदा. 4281 9034 4812',
        noAadhaarPrompt: 'आधार नंबर नहीं है?',
        createAadhaarLink: 'नया बनाएं',
        otpLabel: 'वन-टाइम पासवर्ड (OTP)',
        otpPlaceholder: '6 अंकों का OTP दर्ज करें',
        sendOtpBtn: 'OTP भेजें',
        verifyBtn: 'नागरिक के रूप में आगे बढ़ें',
        officerIdLabel: 'अधिकारी कर्मचारी / पोर्टल आईडी',
        officerIdPlaceholder: 'उदा. PMC-JE-1042',
        passwordLabel: 'पोर्टल पासवर्ड',
        passwordPlaceholder: 'पासवर्ड दर्ज करें',
        officerLoginBtn: 'अधिकारी डेस्क में लॉगिन करें',
        offlineNoticeTitle: 'ऑफ़लाइन प्रीव्यू मोड',
        offlineNoticeBody:
          'लॉगिन सेवा अभी प्रीव्यू मोड में है। आप बिना साइन-इन किए भी सीधे शिकायत दर्ज और ट्रैक कर सकते हैं।',
        demoSuccessMessage:
          'प्रीव्यू लॉगिन सत्यापित! लाइव लोकल स्टोरेज जांचने के लिए शिकायत दर्ज करें या ट्रैक करें।',
        emptyCitizenError: 'आगे बढ़ने के लिए कृपया 12 अंकों का आधार नंबर दर्ज करें।',
        invalidAadhaarError: 'कृपया एक मान्य 12 अंकों का आधार नंबर दर्ज करें।',
        emptyOfficerError: 'साइन इन करने के लिए अधिकारी पोर्टल आईडी और पासवर्ड दोनों दर्ज करें।',
        closeBtn: 'बंद करें',
      },
    },
  },
  mr: {
    common: {
      portalName: 'लोक सहाय',
      portalTagline: 'नागरी तक्रार निवारण पोर्टल',
      home: 'मुख्यपृष्ठ',
      backToHome: 'मुख्यपृष्ठावर जा',
      close: 'बंद करा',
      cancel: 'रद्द करा',
      languageName: 'मराठी',
    },
    topBar: {
      brandTitle: 'लोक सहाय • नागरी तक्रार निवारण पोर्टल',
      skipToContent: 'मुख्य मजकुराकडे जा',
      fontDecreaseLabel: 'अक्षरे लहान करा',
      fontResetLabel: 'सामान्य अक्षर आकार',
      fontIncreaseLabel: 'अक्षरे मोठी करा',
      languageLabel: 'भाषा',
    },
    nav: {
      home: 'मुख्यपृष्ठ',
      citizenDashboard: 'माझा डॅशबोर्ड',
      fileGrievance: 'तक्रार दाखल करा',
      trackStatus: 'स्थिती तपासा',
      faqs: 'नेहमीचे प्रश्न',
      contactUs: 'संपर्क साधा',
      login: 'लॉगिन',
      openMenu: 'नेव्हिगेशन मेनू उघडा',
      closeMenu: 'नेव्हिगेशन मेनू बंद करा',
    },
    footer: {
      brandTitle: 'लोक सहाय',
      brandSubtitle: 'स्मार्ट महानगरपालिका व जिल्हा तक्रार निवारण प्रणाली',
      quickLinksTitle: 'नागरी सेवा',
      supportColumnTitle: 'मदत व पारदर्शकता',
      helplineTitle: '२४×७ नागरिक हेल्पडेस्क',
      helplineTollFree: 'टोल-फ्री: 1800-XXX-0244',
      helplineHours: 'सोमवार ते रविवार (२४ तास सेवा)',
      accessibilityTitle: 'पोर्टल भाषा',
      accessibilityNote: 'मराठी, हिंदी आणि इंग्रजी भाषा तसेच अक्षर आकार नियंत्रणासह सुलभ पोर्टल.',
      howItWorksLabel: 'कार्यपद्धती पहा',
      officerDeskLabel: 'अधिकारी कक्ष',
      backToTopLabel: 'वर जा',
      slogan: 'सत्यमेव जयते • प्रत्येक नागरिकासाठी जबाबदार प्रशासन',
      copyright: '© २०२६ लोक सहाय नागरी तक्रार निवारण पोर्टल. सर्व हक्क राखीव.',
    },
    modals: {
      faqs: {
        title: 'नेहमी विचारले जाणारे प्रश्न (FAQs)',
        subtitle: 'तक्रार नोंदणी, विभाग वाटप आणि स्थिती तपासणीबाबत महत्त्वाची माहिती.',
        items: [
          {
            q: 'सुरक्षित तक्रार मोड (Protected Filing) माझी ओळख कशी जपतो?',
            a: 'सुरक्षित तक्रार मोड सुरू असल्यास तुमची वैयक्तिक संपर्क माहिती प्रभाग पातळीवरील पथकांपासून गुप्त ठेवली जाते आणि प्रकरण केवळ अधिकृत ट्रॅकिंग कोडद्वारे उघडते.',
          },
          {
            q: 'तक्रार दाखल करण्यासाठी मोबाईल/संपर्क पडताळणी आवश्यक आहे का?',
            a: ENABLE_BACKEND_API ? 'सामान्य तक्रारीसाठी OTP आवश्यक आहे. संरक्षित तक्रारीसाठी नाही.' : 'नाही. संपर्क पडताळणी ऐच्छिक आहे (लोकल प्रीव्ह्यू मोडमध्ये) आणि सुरक्षित तक्रार मोडमध्ये ती आपोआप वगळली जाते, जिथे स्वतंत्र ट्रॅकिंग कोड दिला जातो.',
          },
          {
            q: 'प्रत्यक्ष काम न होता तक्रार "Resolved" दाखवली गेल्यास काय करावे?',
            a: 'ट्रॅकर पृष्ठावर "नागरिक समाप्ती पुष्टी गेट" आहे. "नाही, तक्रार पुन्हा उघडा" निवडताच तक्रार थेट संबंधित अधिकाऱ्यांकडे वर्ग केली जाते.',
          },
          {
            q: 'अपेक्षित कालमर्यादा (SLA) कशी ठरवली जाते?',
            a: 'SLA मूल्ये विभाग व श्रेणी धोरणानुसार १२ तास (अतितातडी), २४ तास (तातडी), ४८ तास (मध्यम) ते ७ दिवस (सामान्य) अशी असतात.',
          },
          {
            q: 'मी हिन्दी किंवा मराठीतून व्हॉइस नोटद्वारे तक्रार नोंदवू शकतो का?',
            a: 'होय. तक्रार नोंदवा पृष्ठावर चॅट असिस्टंटच्या Send बटणाजवळील व्हॉइस नोट बटणावरून तुम्ही English, हिन्दी किंवा मराठीत बोलून तक्रार नोंदवू शकता—सहाय्यक आपोआप वर्गवारी व ठिकाण सुचवतो.',
          },
          {
            q: 'एकाच परिसरातून अनेक समान तक्रारी आल्यास पोर्टल त्या कशा हाताळते?',
            a: 'एकाच परिसरातील संबंधित तक्रारी अधिकारी डॅशबोर्डवर एका Incident Cluster मध्ये एकत्र केल्या जातात, जेणेकरून इतर तक्रारदारांची ओळख उघड न करता मुख्य समस्येचे निराकरण करता येईल.',
          },
        ],
        closeBtn: 'बंद करा',
      },
      contact: {
        title: 'नागरिक हेल्पडेस्क व मदत कक्ष',
        subtitle: 'खालील कोणत्याही माध्यमातून आमच्या २४×७ महानगरपालिका मदत कक्षाशी संपर्क साधा:',
        tollFreeLabel: 'टोल-फ्री हेल्पलाइन',
        tollFreeHours: 'सोम–रवि • २४×७ मदत सेवा',
        tollFreeNumber: '1800-XXX-0244',
        whatsappLabel: 'व्हॉट्सॲप तक्रार बॉट',
        whatsappHint: 'मजकूर, फोटो किंवा व्हॉईस नोट पाठवा',
        whatsappNumber: '+91 915XX-XX244',
        emailLabel: 'ईमेल मदत',
        emailHint: 'अधिकृत पाठपुरावा व तपासणी',
        emailAddress: 'clashroom.dev@gmail.com',
        emergencyLabel: 'आपत्कालीन नागरी नियंत्रण कक्ष',
        emergencyDesc: 'मुख्य जलवाहिनी फुटणे, विद्युत तारा तुटणे किंवा पूरसदृश स्थितीसाठी',
        emergencyNumber: '1916 / 112',
        closeBtn: 'बंद करा',
      },
      login: {
        title: 'पोर्टल लॉगिन',
        subtitle: 'आपला नागरी तक्रार इतिहास किंवा अधिकारी डॅशबोर्ड उघडा.',
        citizenTab: 'नागरिक लॉगिन',
        officerTab: 'महानगरपालिका अधिकारी',
        aadhaarLabel: 'आधार क्रमांक',
        aadhaarPlaceholder: 'उदा. 4281 9034 4812',
        noAadhaarPrompt: 'आधार क्रमांक नाही का?',
        createAadhaarLink: 'नवीन तयार करा',
        otpLabel: 'वन-टाइम पासवर्ड (OTP)',
        otpPlaceholder: '६ अंकी OTP टाका',
        sendOtpBtn: 'OTP मिळवा',
        verifyBtn: 'नागरिक म्हणून पुढे जा',
        officerIdLabel: 'अधिकारी कर्मचारी / पोर्टल आयडी',
        officerIdPlaceholder: 'उदा. PMC-JE-1042',
        passwordLabel: 'पोर्टल पासवर्ड',
        passwordPlaceholder: 'पासवर्ड टाका',
        officerLoginBtn: 'अधिकारी डेस्कवर लॉगिन करा',
        offlineNoticeTitle: 'ऑफलाइन प्रीव्ह्यू मोड',
        offlineNoticeBody:
          'लॉगिन सेवा सध्या प्रीव्ह्यू मोडमध्ये आहे. साइन-इन न करताही आपण थेट तक्रार दाखल व ट्रॅक करू शकता.',
        demoSuccessMessage:
          'प्रीव्ह्यू लॉगिन यशस्वी! स्थानिक स्टोरेज तपासण्यासाठी तक्रार दाखल करा किंवा स्थिती तपासा.',
        emptyCitizenError: 'पुढे जाण्यासाठी कृपया १२ अंकी आधार क्रमांक टाका.',
        invalidAadhaarError: 'कृपया वैध १२ अंकी आधार क्रमांक टाका.',
        emptyOfficerError: 'साइन इन करण्यासाठी अधिकारी पोर्टल आयडी आणि पासवर्ड दोन्ही टाका.',
        closeBtn: 'बंद करा',
      },
    },
  },
};
