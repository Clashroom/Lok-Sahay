import type { SiteLanguage } from './siteConfig';

export interface LandingMetricItem {
  value: number;
  label: string;
  hint: string;
}

export interface LandingPipelineStep {
  id: string;
  stepNo: string;
  shortTitle: string;
  title: string;
  description: string;
  guarantee: string;
  actionLabel: string;
  actionTo: string;
}

export interface LandingHeroTranslation {
  headlinePrefix: string;
  headlineHighlight: string;
  subtitle: string;
  primaryCta: string;
  secondaryCta: string;
  trustLine: string;
  keyFeaturesTitle: string;
  features: {
    file: { title: string; description: string; actionLabel: string };
    track: { title: string; description: string; actionLabel: string };
    participate: { title: string; description: string; actionLabel: string };
  };
  metrics: LandingMetricItem[];
  pipelineHeading: string;
  pipelineSubheading: string;
  pipelineSteps: LandingPipelineStep[];
  contactSection: {
    heading: string;
    subtitle: string;
    githubLabel: string;
    githubValue: string;
    githubHint: string;
    githubBtn: string;
    callbackTitle: string;
    callbackSubtitle: string;
    namePlaceholder: string;
    phonePlaceholder: string;
    topicPlaceholder: string;
    submitBtn: string;
    successMessage: string;
  };
}

export const LANDING_ROUTES = {
  intake: '/intake',
  tracker: '/tracker',
  faqsHash: '#faqs',
  contactHash: '#contact',
} as const;

export const landingTranslations: Record<SiteLanguage, LandingHeroTranslation> = {
  en: {
    headlinePrefix: 'Your Voice, ',
    headlineHighlight: 'Our Priority!!',
    subtitle:
      'Report civic & municipal service issues and track resolution in real time. Together, let’s build a more responsive and accountable local administration.',
    primaryCta: 'File a Grievance',
    secondaryCta: 'Track Your Grievance',
    trustLine:
      'Municipal & district service desk • Replies are sent in your selected language',
    keyFeaturesTitle: 'Key Features',
    features: {
      file: {
        title: 'File Your Grievance',
        description: 'Submit complaints in minutes via guided multilingual chat, voice note, or 3-step form.',
        actionLabel: 'Start Intake',
      },
      track: {
        title: 'Track Your Complaint',
        description: 'Monitor real-time department routing, live SLA deadlines, and resolution status anytime.',
        actionLabel: 'Check Live Status',
      },
      participate: {
        title: 'Be a Part of a Responsive India',
        description: 'Confirm closures directly and help strengthen accountability across municipal and civic wards.',
        actionLabel: 'Explore FAQs',
      },
    },
    metrics: [
      { value: 16, label: 'Zones Covered', hint: 'Across Municipal & Taluka Wards' },
      { value: 20, label: 'Civic Departments', hint: 'Municipal & District Desks' },
      { value: 30, label: 'SLA Categories', hint: '24h to 168h Policy Targets' },
      { value: 3, label: 'Citizen Languages', hint: 'English • हिन्दी • मराठी' },
    ],
    pipelineHeading: 'How Every Grievance Moves Safely',
    pipelineSubheading:
      'Transparent AI triage backed by human officer accountability and citizen closure confirmation.',
    pipelineSteps: [
      {
        id: 'intake',
        stepNo: '01',
        shortTitle: 'Citizen Intake',
        title: 'Speak or Type in Your Preferred Language',
        description:
          'Submit complaints via guided Chat Assistant, Voice Note, 3-Step Form, or Confidential Anonymous mode with instant locality suggestions.',
        guarantee: 'PII protection on all sensitive filings',
        actionLabel: 'Open Grievance Intake',
        actionTo: '/intake',
      },
      {
        id: 'triage',
        stepNo: '02',
        shortTitle: 'AI Routing & Policy',
        title: 'Policy-Grounded Classification & Duplicate Detection',
        description:
          'Extracts taluka, department, and official SLA window while clustering nearby recurring incidents—with automatic Human Review if confidence is below 75%.',
        guarantee: 'Human Review Guardrail (<75% or Sensitive)',
        actionLabel: 'How It Works',
        actionTo: '/about',
      },
      {
        id: 'action',
        stepNo: '03',
        shortTitle: 'Department SLA',
        title: 'Assigned Officer Resolution Under Live SLA Clocks',
        description:
          'Department nodal officers inspect historical precedents, coordinate field work, and post verified resolution notes before the statutory SLA deadline.',
        guarantee: 'Auto-escalation alerts on approaching deadlines',
        actionLabel: 'Check Live Tracking',
        actionTo: '/tracker',
      },
      {
        id: 'closure',
        stepNo: '04',
        shortTitle: 'Citizen Confirmation',
        title: 'You Confirm Resolution Before the Ticket Closes',
        description:
          'Resolved tickets await citizen verification—confirm work is complete or reopen immediately for Executive Engineer review.',
        guarantee: 'AI auto-close disabled across policy engine',
        actionLabel: 'Track Ticket Status',
        actionTo: '/tracker',
      },
    ],
    contactSection: {
      heading: 'Contact Citizen Helpdesk',
      subtitle:
        'Need assistance filing, verifying, or escalating a civic grievance? Reach our citizen support desk.\n',
      githubLabel: 'GitHub',
      githubValue: 'Clashroom / Lok-Sahay',
      githubHint: 'Inspect source code, documentation & backend',
      githubBtn: 'View Repo',
      callbackTitle: 'Request a Helpdesk Callback',
      callbackSubtitle: 'Leave your callback note for guided filing support (local preview demo).',
      namePlaceholder: 'Your full name',
      phonePlaceholder: '10-digit mobile number',
      topicPlaceholder: 'Brief topic (e.g. Water Supply, Ticket Follow-up)',
      submitBtn: 'Submit Callback Request',
      successMessage: 'Helpdesk callback logged (Demo Preview). Reference Desk #LOKSAHAY-HD.',
    },
  },
  hi: {
    headlinePrefix: 'आपकी आवाज़, ',
    headlineHighlight: 'हमारी प्राथमिकता',
    subtitle:
      'नागरिक और नगरपालिका सेवाओं से जुड़ी शिकायतें आसानी से दर्ज करें और रीयल-टाइम में उनकी स्थिति ट्रैक करें। आइए मिलकर अधिक उत्तरदायी प्रशासन बनाएं।',
    primaryCta: 'शिकायत दर्ज करें',
    secondaryCta: 'शिकायत ट्रैक करें',
    trustLine: 'नागरिक सेवा पोर्टल • उत्तर आपकी चुनी हुई भाषा में भेजे जाते हैं',
    keyFeaturesTitle: 'प्रमुख विशेषताएँ',
    features: {
      file: {
        title: 'अपनी शिकायत दर्ज करें',
        description: 'चैट, वॉइस नोट या 3-चरणीय फ़ॉर्म से कुछ ही मिनटों में अपनी शिकायत सबमिट करें।',
        actionLabel: 'शिकायत दर्ज करें',
      },
      track: {
        title: 'शिकायत की स्थिति जानें',
        description: 'कहीं से भी अपनी शिकायत की विभागीय प्रगति और SLA समय-सीमा ट्रैक करें।',
        actionLabel: 'स्थिति देखें',
      },
      participate: {
        title: 'सजग भारत का हिस्सा बनें',
        description: 'समाधान की पुष्टि करें और जन सेवाओं को अधिक पारदर्शी बनाने में सहयोग करें।',
        actionLabel: 'प्रश्न देखें',
      },
    },
    metrics: [
      { value: 16, label: 'क्षेत्र शामिल', hint: 'नगरपालिका व क्षेत्रीय वार्ड' },
      { value: 20, label: 'नागरिक विभाग', hint: 'नगरपालिका व जिला डेस्क' },
      { value: 30, label: 'SLA श्रेणियाँ', hint: '24 से 168 घंटे के लक्ष्य' },
      { value: 3, label: 'पोर्टल भाषाएँ', hint: 'English • हिन्दी • मराठी' },
    ],
    pipelineHeading: 'आपकी शिकायत कैसे सुरक्षित आगे बढ़ती है',
    pipelineSubheading:
      'मानव अधिकारी जवाबदेही और नागरिक पुष्टि के साथ पारदर्शी AI-सहायता प्राप्त निवारण।',
    pipelineSteps: [
      {
        id: 'intake',
        stepNo: '01',
        shortTitle: 'शिकायत दर्ज',
        title: 'अपनी पसंदीदा भाषा में बोलें या लिखें',
        description:
          'चैट सहायक, वॉइस नोट, 3-चरणीय फ़ॉर्म या गोपनीय गुमनाम मोड के माध्यम से स्थानीय क्षेत्र सुझावों के साथ शिकायत दर्ज करें।',
        guarantee: 'संवेदनशील मामलों में पहचान सुरक्षा',
        actionLabel: 'शिकायत दर्ज करें',
        actionTo: '/intake',
      },
      {
        id: 'triage',
        stepNo: '02',
        shortTitle: 'AI वर्गीकरण',
        title: 'नीति-आधारित विभागीय रूटिंग और क्लस्टरिंग',
        description:
          'तालुका, विभाग और आधिकारिक SLA समय स्वतः तय होता है; 75% से कम विश्वास या संवेदनशील श्रेणी सीधे मानव समीक्षा में जाती है।',
        guarantee: 'मानव समीक्षा सुरक्षा (<75% या संवेदनशील)',
        actionLabel: 'प्रक्रिया जानें',
        actionTo: '/about',
      },
      {
        id: 'action',
        stepNo: '03',
        shortTitle: 'विभागीय SLA',
        title: 'लाइव SLA निगरानी में अधिकारी कार्रवाई',
        description:
          'विभागीय अधिकारी क्षेत्रीय निरीक्षण कर प्रमाणित समाधान नोट दर्ज करते हैं, और देरी से पहले स्वचालित अलर्ट जारी होते हैं।',
        guarantee: 'समय-सीमा से पूर्व स्वचालित एस्केलेशन अलर्ट',
        actionLabel: 'स्टेटस ट्रैक करें',
        actionTo: '/tracker',
      },
      {
        id: 'closure',
        stepNo: '04',
        shortTitle: 'नागरिक पुष्टि',
        title: 'टिकट बंद होने से पहले आपकी अंतिम स्वीकृति',
        description:
          'समाधान के बाद आप काम की पुष्टि कर सकते हैं या असंतुष्ट होने पर तुरंत पुनः खोलने का अनुरोध कर सकते हैं।',
        guarantee: 'AI द्वारा स्वतः टिकट बंद करने पर रोक',
        actionLabel: 'शिकायत ट्रैक करें',
        actionTo: '/tracker',
      },
    ],
    contactSection: {
      heading: 'नागरिक सहायता डेस्क से संपर्क करें',
      subtitle:
        'शिकायत दर्ज करने, सत्यापन या एस्केलेशन सहायता के लिए हमारे समर्पित नागरिक हेल्पडेस्क से जुड़ें।',
      githubLabel: 'GitHub बॉक्स',
      githubValue: 'Clashroom / Lok-Sahay',
      githubHint: 'सोर्स कोड, दस्तावेज़ और इश्यू देखें',
      githubBtn: 'GitHub रेपो देखें',
      callbackTitle: 'हेल्पडेस्क कॉलबैक अनुरोध',
      callbackSubtitle: 'शिकायत दर्ज करने में सहायता के लिए अपना विवरण साझा करें (डेमो प्रीव्यू)।',
      namePlaceholder: 'आपका पूरा नाम',
      phonePlaceholder: '10 अंकों का मोबाइल नंबर',
      topicPlaceholder: 'संक्षिप्त विषय (जैसे पेयजल, टिकट फॉलो-अप)',
      submitBtn: 'कॉलबैक अनुरोध भेजें',
      successMessage: 'हेल्पडेस्क कॉलबैक दर्ज हो गया (डेमो प्रीव्यू)। डेस्क #LOKSAHAY-HD.',
    },
  },
  mr: {
    headlinePrefix: 'तुमचा आवाज, ',
    headlineHighlight: 'आमचे प्राधान्य',
    subtitle:
      'नागरी व महानगरपालिका सेवांबाबतच्या तक्रारी सहज दाखल करा आणि त्यांची स्थिती थेट तपासा. चला एकत्र येऊन अधिक संवेदनशील व उत्तरदायी प्रशासन घडवूया.',
    primaryCta: 'तक्रार दाखल करा',
    secondaryCta: 'तक्रार ट्रॅक करा',
    trustLine: 'नागरी सेवा पोर्टल • उत्तरे तुमच्या निवडलेल्या भाषेत पाठवली जातात',
    keyFeaturesTitle: 'प्रमुख वैशिष्ट्ये',
    features: {
      file: {
        title: 'तुमची तक्रार नोंदवा',
        description: 'चॅट, व्हॉइस नोट किंवा ३-टप्प्यांच्या फॉर्मद्वारे काही मिनिटांत तक्रार सादर करा.',
        actionLabel: 'तक्रार दाखल करा',
      },
      track: {
        title: 'तक्रारीची स्थिती पहा',
        description: 'कुठूनही तुमच्या तक्रारीची विभागीय प्रगती व SLA कालमर्यादा तपासा.',
        actionLabel: 'स्थिती पहा',
      },
      participate: {
        title: 'सजग भारताचा भाग व्हा',
        description: 'कामाच्या समाधानाची खात्री करा आणि सार्वजनिक सेवा अधिक पारदर्शक बनवण्यास मदत करा.',
        actionLabel: 'नेहमीचे प्रश्न',
      },
    },
    metrics: [
      { value: 16, label: 'विभाग व प्रभाग', hint: 'महानगरपालिका व तालुका स्तर' },
      { value: 20, label: 'नागरी विभाग', hint: 'महानगरपालिका व जिल्हा कक्ष' },
      { value: 30, label: 'SLA प्रकार', hint: '२४ ते १६८ तासांची कालमर्यादा' },
      { value: 3, label: 'पोर्टल भाषा', hint: 'English • हिन्दी • मराठी' },
    ],
    pipelineHeading: 'तुमची तक्रार सुरक्षितपणे कशी निकाली निघते',
    pipelineSubheading:
      'अधिकारी जबाबदारी आणि नागरिकांच्या अंतिम खात्रीसह पारदर्शक AI-सहाय्यित निवारण प्रणाली.',
    pipelineSteps: [
      {
        id: 'intake',
        stepNo: '01',
        shortTitle: 'तक्रार नोंदणी',
        title: 'तुमच्या पसंतीच्या भाषेत बोला किंवा लिहा',
        description:
          'चॅट सहाय्यक, व्हॉइस नोट, ३-टप्प्यांचा फॉर्म किंवा गोपनीय निनावी पर्यायाद्वारे तात्काळ परिसर सूचनांसह तक्रार दाखल करा.',
        guarantee: 'संवेदनशील तक्रारींसाठी ओळख संरक्षण',
        actionLabel: 'तक्रार दाखल करा',
        actionTo: '/intake',
      },
      {
        id: 'triage',
        stepNo: '02',
        shortTitle: 'AI वर्गीकरण',
        title: 'धोरण-आधारित विभाग निवड आणि क्लस्टरिंग',
        description:
          'तालुका, विभाग आणि अधिकृत SLA ठरवला जातो; ७५% पेक्षा कमी खात्री किंवा संवेदनशील प्रकरणे थेट मानवी तपासणीसाठी पाठवली जातात.',
        guarantee: 'मानवी तपासणी संरक्षण (<७५% किंवा संवेदनशील)',
        actionLabel: 'कार्यपद्धती पहा',
        actionTo: '/about',
      },
      {
        id: 'action',
        stepNo: '03',
        shortTitle: 'विभागीय SLA',
        title: 'थेट SLA वेळेनुसार अधिकारी कार्यवाही',
        description:
          'संबंधित विभागाचे अधिकारी प्रत्यक्ष पाहणी करून नोंद अद्ययावत करतात आणि मुदत संपण्यापूर्वी स्वयंचलित सूचना दिल्या जातात.',
        guarantee: 'वेळेपूर्वी स्वयंचलित वाढीव सतर्कता सूचना',
        actionLabel: 'प्रगती तपासा',
        actionTo: '/tracker',
      },
      {
        id: 'closure',
        stepNo: '04',
        shortTitle: 'नागरिक खात्री',
        title: 'तक्रार बंद होण्यापूर्वी तुमची अंतिम संमती',
        description:
          'काम पूर्ण झाल्यावर तुम्ही त्याची खात्री करू शकता किंवा असमाधानी असल्यास तक्रार पुन्हा सुरू करण्याची विनंती करू शकता.',
        guarantee: 'AI द्वारे परस्पर तक्रार बंद करण्यास बंदी',
        actionLabel: 'तक्रार ट्रॅक करा',
        actionTo: '/tracker',
      },
    ],
    contactSection: {
      heading: 'नागरिक मदत कक्षाशी संपर्क साधा',
      subtitle:
        'तक्रार नोंदवण्यासाठी, पडताळणीसाठी किंवा पाठपुराव्यासाठी आमच्या समर्पित मदत कक्षाशी संपर्क साधा.',
      githubLabel: 'GitHub बॉक्स',
      githubValue: 'Clashroom / Lok-Sahay',
      githubHint: 'सोर्स कोड, दस्तऐवज आणि इश्यू पहा',
      githubBtn: 'GitHub रेपो पहा',
      callbackTitle: 'मदत कक्ष कॉलबॅक विनंती',
      callbackSubtitle: 'तक्रार नोंदणी मार्गदर्शनासाठी तुमचा संपर्क तपशील नोंदवा (डेमो प्रीव्ह्यू).',
      namePlaceholder: 'तुमचे पूर्ण नाव',
      phonePlaceholder: '१० अंकी मोबाईल क्रमांक',
      topicPlaceholder: 'थोडक्यात विषय (उदा. पाणीपुरवठा, तक्रार पाठपुरावा)',
      submitBtn: 'कॉलबॅक विनंती पाठवा',
      successMessage: 'कॉलबॅक विनंती नोंदवली गेली (डेमो प्रीव्ह्यू). कक्ष #LOKSAHAY-HD.',
    },
  },
};
