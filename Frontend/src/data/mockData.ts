export interface MunicipalCategory {
  id: string;
  code: string;
  nameEn: string;
  nameHi: string;
  nameMr: string;
  departmentEn: string;
  departmentMr: string;
  defaultSlaHours: number;
  urgencyLevel: 'Low' | 'Medium' | 'High' | 'Critical';
  isSensitive: boolean;
  requiresHumanReview: boolean;
  description: string;
}

export interface IntakeChatMessage {
  id: string;
  sender: 'citizen' | 'agent' | 'system';
  timestamp: string;
  text: string;
  language: 'mr' | 'hi' | 'en';
  isAudio?: boolean;
  audioDuration?: string;
  structuredDraftPreview?: boolean;
}

export interface StructuredGrievanceDraft {
  ticketDraftId: string;
  category: string;
  department: string;
  ward: string;
  locationDetails: string;
  urgency: 'Low' | 'Medium' | 'High' | 'Critical';
  slaHours: number;
  confidenceScore: number;
  isSensitive: boolean;
  requiresHumanReview: boolean;
  complainantNameMasked: string;
  contactNumberMasked: string;
  aadhaarNumberMasked: string;
  summaryOriginal: string;
  languageDetected: 'mr' | 'hi' | 'en';
  duplicateClusterId?: string;
  duplicateClusterCount?: number;
  duplicateClusterTitle?: string;
  aiReasoning: string;
}

export interface IntakeScenario {
  id: string;
  title: string;
  language: 'mr' | 'hi' | 'en';
  languageLabel: string;
  wardBadge: string;
  categoryTag: string;
  messages: IntakeChatMessage[];
  draft: StructuredGrievanceDraft;
}

export const CATEGORY_MASTER: MunicipalCategory[] = [
  {
    id: 'cat-water-supply',
    code: 'WTR-01',
    nameEn: 'Water Supply & Main Pipeline Leaks',
    nameHi: 'जल आपूर्ति एवं मुख्य पाइपलाइन रिसाव',
    nameMr: 'पाणी पुरवठा व मुख्य पाईपलाईन गळती',
    departmentEn: 'Water Supply & Sewerage Board',
    departmentMr: 'पाणी पुरवठा व मलनिस्सारण विभाग',
    defaultSlaHours: 24,
    urgencyLevel: 'High',
    isSensitive: false,
    requiresHumanReview: false,
    description: 'Breakages in distribution pipes, low water pressure, contaminated water supply, or damaged valves.',
  },
  {
    id: 'cat-roads-pwd',
    code: 'PWD-02',
    nameEn: 'Roads, Potholes & Footpaths',
    nameHi: 'सड़कें, गड्ढे एवं फुटपाथ',
    nameMr: 'रस्ते, खड्डे व पदपथ दुरुस्ती',
    departmentEn: 'Public Works Department (PWD)',
    departmentMr: 'सार्वजनिक बांधकाम विभाग (PWD)',
    defaultSlaHours: 48,
    urgencyLevel: 'Medium',
    isSensitive: false,
    requiresHumanReview: false,
    description: 'Pothole repairs, asphalt resurfacing, broken pavements, and unauthorized road digs.',
  },
  {
    id: 'cat-sanitation',
    code: 'SWM-03',
    nameEn: 'Garbage Collection & Solid Waste',
    nameHi: 'कचरा संग्रहण एवं ठोस अपशिष्ट प्रबंधन',
    nameMr: 'कचरा संकलन व घनकचरा व्यवस्थापन',
    departmentEn: 'Solid Waste Management',
    departmentMr: 'घनकचरा व्यवस्थापन विभाग',
    defaultSlaHours: 24,
    urgencyLevel: 'Medium',
    isSensitive: false,
    requiresHumanReview: false,
    description: 'Uncleaned community garbage bins, missed door-to-door waste collection, illegal open dumping.',
  },
  {
    id: 'cat-vigilance-corruption',
    code: 'VIG-09',
    nameEn: 'Corruption, Bribery & Office Harassment',
    nameHi: 'भ्रष्टाचार, रिश्वत एवं कार्यालयी उत्पीड़न',
    nameMr: 'भ्रष्टाचार, लाच मागणी व कार्यालयीन छळ',
    departmentEn: 'District Vigilance & Anti-Corruption Cell',
    departmentMr: 'जिल्हा दक्षता व भ्रष्टाचार विरोधी कक्ष',
    defaultSlaHours: 12,
    urgencyLevel: 'Critical',
    isSensitive: true,
    requiresHumanReview: true,
    description: 'Bribe demands, harassment during document issuing, abuse of office. NEVER auto-closed.',
  },
  {
    id: 'cat-street-lighting',
    code: 'ELE-04',
    nameEn: 'Street Lights & High-Mast Poles',
    nameHi: 'स्ट्रीट लाइट एवं हाई-मास्ट पोल',
    nameMr: 'पथदिवे व हाय-मास्ट दिवे',
    departmentEn: 'Electrical Engineering Department',
    departmentMr: 'विद्युत अभियांत्रिकी विभाग',
    defaultSlaHours: 48,
    urgencyLevel: 'Medium',
    isSensitive: false,
    requiresHumanReview: false,
    description: 'Non-functional street lamps, dangling electric cables, faulty timing sensor switches.',
  },
  {
    id: 'cat-health-dengue',
    code: 'HLT-07',
    nameEn: 'Vector Borne Diseases & Mosquito Fogging',
    nameHi: 'मच्छर प्रकोप एवं फागिंग छिड़काव',
    nameMr: 'कीटकजन्य आजार व धुरळणी (फॉगिंग)',
    departmentEn: 'Public Health Department',
    departmentMr: 'सार्वजनिक आरोग्य विभाग',
    defaultSlaHours: 36,
    urgencyLevel: 'High',
    isSensitive: false,
    requiresHumanReview: false,
    description: 'Stagnant wastewater breeding dengue/malaria larvae, pending fumigation requests.',
  },
];

export const INTAKE_SCENARIOS: IntakeScenario[] = [
  {
    id: 'scenario-marathi-water',
    title: 'Ward 12 Water Main Burst (मराठी)',
    language: 'mr',
    languageLabel: 'मराठी (Marathi)',
    wardBadge: 'Ward 12 - Shivaji Nagar',
    categoryTag: 'पाणी पुरवठा (Water Supply)',
    messages: [
      {
        id: 'msg-1',
        sender: 'citizen',
        timestamp: '10:14 AM',
        language: 'mr',
        isAudio: true,
        audioDuration: '0:14',
        text: 'वार्ड १२ मध्ये प्रभात रोडवर मुख्य पाण्याची पाईपलाईन फुटली आहे. गेल्या ३ तासांपासून रस्त्यावर खूप पाणी वाया जात आहे आणि घरात पाण्याचा थेंबही नाही. कृपया लवकरात लवकर दुरुस्त करा.',
      },
      {
        id: 'msg-2',
        sender: 'agent',
        timestamp: '10:14 AM',
        language: 'mr',
        text: 'आपली तक्रार नोंदवली आहे. पाणी पुरवठा विभागासाठी अचूक जागा आवश्यक आहे. कृपया जवळपासचे कोणतेही लँडमार्क (उदा. शाळा, हॉटेल किंवा गल्ली क्रमांक) सांगू शकाल का?',
      },
      {
        id: 'msg-3',
        sender: 'citizen',
        timestamp: '10:15 AM',
        language: 'mr',
        text: 'होय, प्रभात रोडवरील गल्ली क्र. ४, हॉटेल वैशालीच्या अगदी समोर पाईप फुटली आहे.',
      },
      {
        id: 'msg-4',
        sender: 'agent',
        timestamp: '10:15 AM',
        language: 'mr',
        text: 'धन्यवाद. तक्रारीचे वर्गीकरण पूर्ण झाले आहे. खालील तपशील तपासून "तक्रार सबमिट करा" वर क्लिक करा. आम्ही पाणी पुरवठा विभागाला तात्काळ पाचारण करत आहोत.',
        structuredDraftPreview: true,
      },
    ],
    draft: {
      ticketDraftId: 'DRAFT-MH-8924',
      category: 'पाणी पुरवठा व मुख्य पाईपलाईन गळती (Water Supply)',
      department: 'पाणी पुरवठा व मलनिस्सारण विभाग (PMC Water Board)',
      ward: 'Ward 12 (शिवाजी नगर / प्रभात रोड परिसर)',
      locationDetails: 'प्रभात रोड, गल्ली क्र. ४, हॉटेल वैशाली समोर',
      urgency: 'High',
      slaHours: 24,
      confidenceScore: 0.96,
      isSensitive: false,
      requiresHumanReview: false,
      complainantNameMasked: 'रा***** पा*** (Rahul P.)',
      contactNumberMasked: '+91 98XXX-XX124',
      aadhaarNumberMasked: 'XXXX-XXXX-8921',
      summaryOriginal: 'वार्ड १२ प्रभात रोडवर गल्ली ४ समोर मुख्य जलवाहिनी फुटली, रस्ता जलमय, पिण्याच्या पाण्याचा पुरवठा खंडित.',
      languageDetected: 'mr',
      duplicateClusterId: 'INC-892',
      duplicateClusterCount: 38,
      duplicateClusterTitle: 'Ward 12 Water Pipeline Burst Cluster (38 linked citizens, 0 dropped)',
      aiReasoning: 'Classified under WTR-01 based on keywords "पाण्याची पाईपलाईन", "पाणी वाया", "प्रभात रोड". Cross-matched with cluster INC-892 (38 complaints in past 2 hrs). Confidence 96%. Auto-routed directly to Ward 12 Junior Engineer.',
    },
  },
  {
    id: 'scenario-hindi-road',
    title: 'Ward 4 Road Pothole (हिंदी)',
    language: 'hi',
    languageLabel: 'हिंदी (Hindi)',
    wardBadge: 'Ward 4 - Gandhi Chowk',
    categoryTag: 'सड़कें एवं गड्ढे (PWD Roads)',
    messages: [
      {
        id: 'msg-h1',
        sender: 'citizen',
        timestamp: '11:02 AM',
        language: 'hi',
        isAudio: false,
        text: 'वार्ड ४ में गांधी चौक मुख्य बाजार रोड पर बहुत गहरे गड्ढे हो गए हैं। कल रात एक दोपहिया वाहन गिर गया था। तुरंत डामरीकरण करवाएं।',
      },
      {
        id: 'msg-h2',
        sender: 'agent',
        timestamp: '11:02 AM',
        language: 'hi',
        text: 'नमस्ते। शिकायत दर्ज की जा रही है। क्या यह गड्ढा मुख्य सड़क पर है या किसी आंतरिक गली में? कृपया सटीक दूरी बताएं।',
      },
      {
        id: 'msg-h3',
        sender: 'citizen',
        timestamp: '11:03 AM',
        language: 'hi',
        text: 'यह मुख्य बाजार मार्ग है, पुराना बस स्टैंड से 50 मीटर पहले, स्टेट बैंक के सामने।',
      },
      {
        id: 'msg-h4',
        sender: 'agent',
        timestamp: '11:03 AM',
        language: 'hi',
        text: 'शिकायत का मसौदा तैयार है। PWD विभाग के अनुसार इसका निवारण 48 घंटे की समयसीमा (SLA) में किया जाएगा।',
        structuredDraftPreview: true,
      },
    ],
    draft: {
      ticketDraftId: 'DRAFT-HI-4019',
      category: 'सड़कें, गड्ढे एवं फुटपाथ (Roads & Potholes)',
      department: 'लोक निर्माण विभाग (Public Works Department)',
      ward: 'Ward 4 (गांधी चौक / पुराना बस स्टैंड)',
      locationDetails: 'गांधी चौक मुख्य मार्ग, स्टेट बैंक के सामने, 50 मीटर दूरी',
      urgency: 'Medium',
      slaHours: 48,
      confidenceScore: 0.92,
      isSensitive: false,
      requiresHumanReview: false,
      complainantNameMasked: 'सु*** श*** (Suresh S.)',
      contactNumberMasked: '+91 97XXX-XX551',
      aadhaarNumberMasked: 'XXXX-XXXX-4102',
      summaryOriginal: 'गांधी चौक मुख्य बाजार मार्ग पर गहरे गड्ढे, दुर्घटना का खतरा। PWD सड़क मरम्मत अपेक्षित।',
      languageDetected: 'hi',
      duplicateClusterId: 'INC-410',
      duplicateClusterCount: 6,
      duplicateClusterTitle: 'Ward 4 Road Resurfacing Request',
      aiReasoning: 'Classified under PWD-02 based on "सड़क पर गहरे गड्ढे", "डामरीकरण". Confidence 92%. SLA standard 48 hours.',
    },
  },
  {
    id: 'scenario-english-sensitive',
    title: 'Ration Office Harassment & Bribe (Sensitive)',
    language: 'en',
    languageLabel: 'English (Protected)',
    wardBadge: 'District HQ - Civil Supplies',
    categoryTag: 'दक्षता व छळ (Vigilance / Sensitive)',
    messages: [
      {
        id: 'msg-e1',
        sender: 'citizen',
        timestamp: '09:30 AM',
        language: 'en',
        isAudio: false,
        text: 'Officer at District Rationing Counter 4 is demanding cash bribe of ₹1,500 to release subsidized Antyodaya card and threatening senior citizens.',
      },
      {
        id: 'msg-e2',
        sender: 'agent',
        timestamp: '09:30 AM',
        language: 'en',
        text: 'Under District Vigilance & Whistleblower guidelines, this case involves corruption and harassment. Full PII masking is enabled. This will NEVER be auto-closed and is routed directly to the Human Review Queue.',
      },
      {
        id: 'msg-e3',
        sender: 'citizen',
        timestamp: '09:31 AM',
        language: 'en',
        text: 'Thank you. I have audio evidence and token receipt number #RC-881.',
      },
      {
        id: 'msg-e4',
        sender: 'agent',
        timestamp: '09:31 AM',
        language: 'en',
        text: 'Draft created with strict encryption. Your personal identity will not be visible to the field department.',
        structuredDraftPreview: true,
      },
    ],
    draft: {
      ticketDraftId: 'DRAFT-EN-9910',
      category: 'Corruption, Bribery & Office Harassment (दक्षता व भ्रष्टाचार)',
      department: 'District Vigilance & Anti-Corruption Cell (Secretariat)',
      ward: 'District HQ / Sub-Divisional Magistrate Zone',
      locationDetails: 'Food & Civil Supplies Office, Counter 4, Token #RC-881',
      urgency: 'Critical',
      slaHours: 12,
      confidenceScore: 0.98,
      isSensitive: true,
      requiresHumanReview: true,
      complainantNameMasked: 'ANONYMOUS / PROTECTED (Whistleblower)',
      contactNumberMasked: '+91 91XXX-XX889 (Encrypted)',
      aadhaarNumberMasked: 'PROTECTED BY AUDIT VAULT',
      summaryOriginal: 'Rationing desk counter 4 demand of illegal gratification ₹1,500 for ration card delivery.',
      languageDetected: 'en',
      aiReasoning: 'Triggered Category Master rule VIG-09. Mandatory human escalation flag = TRUE. Auto-closure disabled. Identity redacted.',
    },
  },
];
