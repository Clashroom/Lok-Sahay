import type { Language, Translations } from '../context/AppContext';
import type { UrgencyLevel } from '../services/grievanceStore';

export const INTAKE_LIMITS = {
  maxAttachmentBytes: 5 * 1024 * 1024,
  maxDescriptionChars: 1000,
} as const;

export const INTAKE_FEATURE_FLAGS = {
  REQUIRE_OTP: false,
  FIXED_DISTRICT_NAME: 'Nanded',
  DEFAULT_TALUKA: 'Nanded',
  CHAT_THINKING_MS: 380,
  CHAT_TIMEOUT_MS: 4500,
} as const;

export const CATEGORY_KEYS = [
  'Water Supply',
  'Roads & Potholes',
  'Garbage & Waste',
  'Street Lighting',
  'Drainage & Sewage',
  'Public Health',
  'Encroachment',
  'Vigilance & Harassment',
] as const;

export const URGENCY_KEYS: UrgencyLevel[] = ['Low', 'Medium', 'High', 'Critical'];

export const DISTRICTS: Array<{ value: string; labels: Record<Language, string> }> = [
  { value: 'Pune', labels: { en: 'Pune (पुणे)', hi: 'पुणे', mr: 'पुणे' } },
  { value: 'Mumbai City', labels: { en: 'Mumbai City (मुंबई शहर)', hi: 'मुंबई शहर', mr: 'मुंबई शहर' } },
  { value: 'Mumbai Suburban', labels: { en: 'Mumbai Suburban (मुंबई उपनगर)', hi: 'मुंबई उपनगर', mr: 'मुंबई उपनगर' } },
  { value: 'Thane', labels: { en: 'Thane (ठाणे)', hi: 'ठाणे', mr: 'ठाणे' } },
  { value: 'Nagpur', labels: { en: 'Nagpur (नागपूर)', hi: 'नागपुर', mr: 'नागपूर' } },
  { value: 'Nashik', labels: { en: 'Nashik (नाशिक)', hi: 'नाशिक', mr: 'नाशिक' } },
  {
    value: 'Chhatrapati Sambhajinagar',
    labels: {
      en: 'Chhatrapati Sambhajinagar',
      hi: 'छत्रपति संभाजीनगर',
      mr: 'छत्रपती संभाजीनगर',
    },
  },
  { value: 'Solapur', labels: { en: 'Solapur (सोलापूर)', hi: 'सोलापुर', mr: 'सोलापूर' } },
  { value: 'Kolhapur', labels: { en: 'Kolhapur (कोल्हापूर)', hi: 'कोल्हापुर', mr: 'कोल्हापूर' } },
  { value: 'Amravati', labels: { en: 'Amravati (अमरावती)', hi: 'अमरावती', mr: 'अमरावती' } },
];

export const SAMPLE_VOICE_TRANSCRIPTS: Record<Language, string> = {
  en: 'Voice Note: Main water distribution pipeline burst near Vazirabad Main Road causing severe water outage since morning.',
  hi: 'वॉयस संदेश: कंधार के बहादुरपुरा मुख्य बाजार मार्ग पर गहरे गड्ढे हैं, कृपया तुरंत मरम्मत कराएं।',
  mr: 'ध्वनी संदेश: वजीराबाद मुख्य रस्त्यावर पाण्याची पाईपलाईन फुटल्याने रस्त्यावर पाणी वाहत आहे.',
};

export interface QuickDemoScenario {
  id: 'water' | 'road';
  titleKey: 'demoWaterTitle' | 'demoRoadTitle';
  subKey: 'demoWaterSub' | 'demoRoadSub';
  description: string;
  taluka: string;
  locality: string;
  landmark: string;
  categoryId: string;
  urgency: UrgencyLevel;
  attachmentNames: string[];
}

export const QUICK_DEMO_SCENARIOS: QuickDemoScenario[] = [
  {
    id: 'water',
    titleKey: 'demoWaterTitle',
    subKey: 'demoWaterSub',
    description:
      'Main water distribution pipeline burst near Vazirabad Main Road causing continuous water wastage since morning.',
    taluka: 'Nanded',
    locality: 'Vazirabad',
    landmark: 'Opposite Municipal Water Tank, Vazirabad Main Road',
    categoryId: 'C003',
    urgency: 'High',
    attachmentNames: ['pipeline-leak-photo.jpg'],
  },
  {
    id: 'road',
    titleKey: 'demoRoadTitle',
    subKey: 'demoRoadSub',
    description:
      'Deep potholes on Bahadarpura main market road near Old Bus Stand causing two-wheeler skids.',
    taluka: 'Kandhar',
    locality: 'Bahadarpura',
    landmark: 'Near Old Bus Stand, Bahadarpura',
    categoryId: 'C001',
    urgency: 'Medium',
    attachmentNames: [],
  },
];

export interface IntakePhase2Copy {
  modeLabel: string;
  chatTabLabel: string;
  chatRecommendedBadge: string;
  formTabLabel: string;
  chatGreeting: string;
  chatPlaceholder: string;
  chatSendBtn: string;
  chatThinking: string;
  chatFallbackLink: string;
  chatDetectedLangLabel: string;
  chatChangeLangLabel: string;
  chatPiiNotice: string;
  chatAskLocation: string;
  chatAskUrgency: string;
  chatProtectedPrompt: string;
  chatProtectedEnableBtn: string;
  chatDraftReadyNote: string;
  chatQuickUrgencyChips: Array<{ id: string; label: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; text: string }>;
  voiceConfirmTitle: string;
  voiceEditBtn: string;
  voiceLooksRightBtn: string;
  voiceSaveEditBtn: string;
  draftCardTitle: string;
  draftCardSubtitle: string;
  districtFixedValue: string;
  districtReadOnlyBadge: string;
  talukaLabel: string;
  talukaDefault: string;
  localityLabel: string;
  localityDefault: string;
  categorySearchLabel: string;
  categorySearchPlaceholder: string;
  categoryGroupLabel: string;
  categoryGroupDefault: string;
  subcategoryLabel: string;
  subcategoryDefault: string;
  handledByLabel: string;
  demoSlaLabel: string;
  slaUnitDays: string;
  policyPriorityNote: string;
  noMatchesFound: string;
  otpSectionTitle: string;
  otpLocalPreviewBadge: string;
  otpPhoneLabel: string;
  otpPhonePlaceholder: string;
  otpSendBtn: string;
  otpCodeLabel: string;
  otpCodePlaceholder: string;
  otpVerifyBtn: string;
  otpVerifiedBadge: string;
  otpSkippedProtected: string;
  otpInvalidPhoneError: string;
  otpRequiredError: string;
  otpDemoHint: string;
  switchToFormBtn: string;
  switchToChatBtn: string;
  viewSuggestedDraftBtn: string;
}

export const intakePhase2Copy: Record<Language, IntakePhase2Copy> = {
  en: {
    modeLabel: 'Choose filing experience',
    chatTabLabel: 'Chat Assistant',
    chatRecommendedBadge: 'Recommended',
    formTabLabel: 'Form (3-Step Wizard)',
    chatGreeting:
      'Namaskar! Tell me about the civic issue you are facing in Nanded district. You can type or record a voice note — I will suggest the category, department, and draft details for you to review.',
    chatPlaceholder: 'Describe what happened, where in Nanded, and since when...',
    chatSendBtn: 'Send',
    chatThinking: 'Reviewing your complaint and matching category policy...',
    chatFallbackLink: 'Taking too long? Switch to Form',
    chatDetectedLangLabel: 'Detected language',
    chatChangeLangLabel: 'Change',
    chatPiiNotice: 'Phone & Aadhaar numbers are automatically masked in chat history.',
    chatAskLocation: 'Which Nanded taluka or locality is this happening in? Pick a locality or type it:',
    chatAskUrgency: 'When did this start or how urgent is it?',
    chatProtectedPrompt:
      'This category supports Protected Filing. Your identity will stay hidden from field departments and a private tracking code will be issued.',
    chatProtectedEnableBtn: 'Enable Protected Filing',
    chatDraftReadyNote:
      'I have prepared an AI-suggested Draft Card below. Review or edit any field, tick the accuracy declaration, and submit.',
    chatQuickUrgencyChips: [
      { id: 'today', label: 'Started today', priority: 'MEDIUM', text: 'This issue started today.' },
      { id: 'days3', label: '3+ days ongoing', priority: 'HIGH', text: 'This has been ongoing for over 3 days.' },
      { id: 'hazard', label: 'Safety hazard / Urgent', priority: 'CRITICAL', text: 'This is an urgent safety hazard needing immediate attention.' },
    ],
    voiceConfirmTitle: 'Voice transcript preview — please confirm before sending',
    voiceEditBtn: 'Edit',
    voiceLooksRightBtn: 'Looks right',
    voiceSaveEditBtn: 'Use edited text',
    draftCardTitle: 'Suggested Grievance Draft',
    draftCardSubtitle: 'Review and edit any field below before submitting.',
    districtFixedValue: 'Nanded',
    districtReadOnlyBadge: 'District fixed',
    talukaLabel: 'Taluka',
    talukaDefault: 'Select Nanded taluka',
    localityLabel: 'Locality / Area',
    localityDefault: 'Select locality',
    categorySearchLabel: 'Search Category or Subcategory (30 civic categories)',
    categorySearchPlaceholder: 'Type keyword e.g. pipeline, pothole, streetlight, harassment...',
    categoryGroupLabel: 'Category',
    categoryGroupDefault: 'Select category',
    subcategoryLabel: 'Subcategory',
    subcategoryDefault: 'Select subcategory',
    handledByLabel: 'Handled by',
    demoSlaLabel: 'Demo SLA',
    slaUnitDays: 'days',
    policyPriorityNote: 'Official priority and Demo SLA come from the Category Master policy.',
    noMatchesFound: 'No matching categories found. Clear search to view all 30.',
    otpSectionTitle: 'Contact Verification (Optional)',
    otpLocalPreviewBadge: 'Local preview',
    otpPhoneLabel: 'Mobile Number for SMS updates',
    otpPhonePlaceholder: '10-digit mobile number',
    otpSendBtn: 'Send Demo OTP',
    otpCodeLabel: 'Enter Demo OTP (any 4–6 digits, e.g. 123456)',
    otpCodePlaceholder: '123456',
    otpVerifyBtn: 'Verify OTP',
    otpVerifiedBadge: 'Contact verified (Local preview)',
    otpSkippedProtected: 'Contact verification skipped for Protected Filing. A private tracking code will be issued upon submission.',
    otpInvalidPhoneError: 'Please enter a valid 10-digit mobile number.',
    otpRequiredError: 'Please complete contact OTP verification before submitting.',
    otpDemoHint: 'Preview mode only — no real SMS is sent.',
    switchToFormBtn: 'Edit in 3-Step Form',
    switchToChatBtn: 'Switch to Chat Assistant',
    viewSuggestedDraftBtn: 'View Suggested Draft ↓',
  },
  hi: {
    modeLabel: 'शिकायत दर्ज करने का तरीका चुनें',
    chatTabLabel: 'चैट सहायक',
    chatRecommendedBadge: 'सुझावित',
    formTabLabel: 'फ़ॉर्म (3-चरणीय विज़ार्ड)',
    chatGreeting:
      'नमस्कार! नांदेड़ जिले में अपनी नागरिक समस्या बताएं। आप लिख सकते हैं या आवाज रिकॉर्ड कर सकते हैं — मैं आपकी समीक्षा के लिए श्रेणी, विभाग और ड्राफ्ट विवरण सुझाऊँगा।',
    chatPlaceholder: 'समस्या क्या है, नांदेड़ में कहाँ है और कब से है लिखें...',
    chatSendBtn: 'भेजें',
    chatThinking: 'आपकी शिकायत का विश्लेषण और श्रेणी नीति का मिलान हो रहा है...',
    chatFallbackLink: 'समय लग रहा है? फ़ॉर्म पर जाएं',
    chatDetectedLangLabel: 'पहचानी गई भाषा',
    chatChangeLangLabel: 'बदलें',
    chatPiiNotice: 'चैट इतिहास में फ़ोन और आधार नंबर स्वतः मास्क किए जाते हैं।',
    chatAskLocation: 'यह समस्या नांदेड़ के किस तालुका या क्षेत्र में है? नीचे से चुनें या लिखें:',
    chatAskUrgency: 'यह समस्या कब से है या कितनी तात्कालिक है?',
    chatProtectedPrompt:
      'इस श्रेणी में सुरक्षित गोपनीय शिकायत उपलब्ध है। आपकी पहचान विभागों से गुप्त रखी जाएगी और एक निजी ट्रैकिंग कोड मिलेगा।',
    chatProtectedEnableBtn: 'गोपनीय शिकायत चालू करें',
    chatDraftReadyNote:
      'मैंने नीचे एआई-सुझावित ड्राफ्ट कार्ड तैयार किया है। विवरण जांचें या बदलें, घोषणा पर टिक करें और सबमिट करें।',
    chatQuickUrgencyChips: [
      { id: 'today', label: 'आज शुरू हुई', priority: 'MEDIUM', text: 'यह समस्या आज शुरू हुई है।' },
      { id: 'days3', label: '3+ दिनों से जारी', priority: 'HIGH', text: 'यह समस्या 3 से अधिक दिनों से बनी हुई है।' },
      { id: 'hazard', label: 'सुरक्षा खतरा / अत्यावश्यक', priority: 'CRITICAL', text: 'यह तत्काल ध्यान देने योग्य सुरक्षा खतरा है।' },
    ],
    voiceConfirmTitle: 'वॉयस ट्रांसक्रिप्ट पूर्वावलोकन — भेजने से पहले पुष्टि करें',
    voiceEditBtn: 'संपादित करें',
    voiceLooksRightBtn: 'सही है',
    voiceSaveEditBtn: 'संशोधित पाठ उपयोग करें',
    draftCardTitle: 'सुझावित शिकायत ड्राफ्ट',
    draftCardSubtitle: 'सबमिट करने से पहले नीचे कोई भी फ़ील्ड जांचें या बदलें।',
    districtFixedValue: 'नांदेड़ (Nanded)',
    districtReadOnlyBadge: 'निर्धारित जिला',
    talukaLabel: 'तालुका',
    talukaDefault: 'नांदेड़ तालुका चुनें',
    localityLabel: 'क्षेत्र / मोहल्ला',
    localityDefault: 'क्षेत्र चुनें',
    categorySearchLabel: 'श्रेणी या उपश्रेणी खोजें (30 श्रेणियाँ)',
    categorySearchPlaceholder: 'खोजें जैसे: पाइपलाइन, गड्ढे, स्ट्रीट लाइट, सुरक्षा...',
    categoryGroupLabel: 'श्रेणी',
    categoryGroupDefault: 'श्रेणी चुनें',
    subcategoryLabel: 'उपश्रेणी',
    subcategoryDefault: 'उपश्रेणी चुनें',
    handledByLabel: 'संबंधित विभाग',
    demoSlaLabel: 'डेमो SLA',
    slaUnitDays: 'दिन',
    policyPriorityNote: 'आधिकारिक प्राथमिकता और डेमो SLA श्रेणी नीति से निर्धारित होते हैं।',
    noMatchesFound: 'कोई मिलान श्रेणी नहीं मिली। सभी 30 देखने के लिए खोज साफ़ करें।',
    otpSectionTitle: 'संपर्क सत्यापन (वैकल्पिक)',
    otpLocalPreviewBadge: 'लोकल पूर्वावलोकन',
    otpPhoneLabel: 'एसएमएस अपडेट के लिए मोबाइल नंबर',
    otpPhonePlaceholder: '10 अंकों का मोबाइल नंबर',
    otpSendBtn: 'डेमो OTP भेजें',
    otpCodeLabel: 'डेमो OTP दर्ज करें (कोई भी 4–6 अंक, जैसे 123456)',
    otpCodePlaceholder: '123456',
    otpVerifyBtn: 'OTP सत्यापित करें',
    otpVerifiedBadge: 'संपर्क सत्यापित (लोकल पूर्वावलोकन)',
    otpSkippedProtected: 'गोपनीय शिकायत के लिए संपर्क सत्यापन आवश्यक नहीं है। सबमिट पर निजी ट्रैकिंग कोड मिलेगा।',
    otpInvalidPhoneError: 'कृपया 10 अंकों का मान्य मोबाइल नंबर दर्ज करें।',
    otpRequiredError: 'कृपया सबमिट करने से पहले संपर्क OTP सत्यापन पूरा करें।',
    otpDemoHint: 'केवल पूर्वावलोकन — कोई वास्तविक एसएमएस नहीं भेजा जाता।',
    switchToFormBtn: '3-चरणीय फ़ॉर्म में बदलें',
    switchToChatBtn: 'चैट सहायक पर जाएं',
    viewSuggestedDraftBtn: 'सुझावित ड्राफ्ट देखें ↓',
  },
  mr: {
    modeLabel: 'तक्रार नोंदवण्याची पद्धत निवडा',
    chatTabLabel: 'चॅट सहाय्यक',
    chatRecommendedBadge: 'शिफारस केलेले',
    formTabLabel: 'फॉर्म (३-टप्प्यांचा विझार्ड)',
    chatGreeting:
      'नमस्कार! नांदेड जिल्ह्यातील तुमची नागरी समस्या सांगा. तुम्ही टाईप करू शकता किंवा आवाज रेकॉर्ड करू शकता — मी तुमच्या तपासणीसाठी प्रकार, विभाग आणि मसुदा तपशील सुचवेन.',
    chatPlaceholder: 'समस्या काय आहे, नांदेडमध्ये कुठे आहे आणि कधीपासून आहे ते लिहा...',
    chatSendBtn: 'पाठवा',
    chatThinking: 'तुमच्या तक्रारीचे विश्लेषण आणि श्रेणी धोरण तपासले जात आहे...',
    chatFallbackLink: 'उशीर होत आहे? फॉर्मवर जा',
    chatDetectedLangLabel: 'ओळखलेली भाषा',
    chatChangeLangLabel: 'बदला',
    chatPiiNotice: 'चॅट इतिहासामध्ये फोन व आधार क्रमांक आपोआप झाकले (मास्क) जातात.',
    chatAskLocation: 'ही समस्या नांदेडमधील कोणत्या तालुका किंवा भागात आहे? खाली निवडा किंवा लिहा:',
    chatAskUrgency: 'ही समस्या कधीपासून सुरू झाली किंवा किती तातडीची आहे?',
    chatProtectedPrompt:
      'या प्रकारामध्ये गोपनीय नोंदणी उपलब्ध आहे. तुमची ओळख विभागांपासून गुप्त ठेवली जाईल आणि खाजगी ट्रॅकिंग कोड दिला जाईल.',
    chatProtectedEnableBtn: 'गोपनीय नोंदणी सुरू करा',
    chatDraftReadyNote:
      'मी खाली एआय-सुचवलेले मसुदा कार्ड तयार केले आहे. तपशील तपासा किंवा बदला, खात्री बॉक्सवर टिक करा आणि सबमिट करा.',
    chatQuickUrgencyChips: [
      { id: 'today', label: 'आज सुरू झाली', priority: 'MEDIUM', text: 'ही समस्या आज सुरू झाली आहे.' },
      { id: 'days3', label: '३+ दिवसांपासून सुरू', priority: 'HIGH', text: 'ही समस्या ३ पेक्षा जास्त दिवसांपासून सुरू आहे.' },
      { id: 'hazard', label: 'सुरक्षा धोका / तातडीचे', priority: 'CRITICAL', text: 'हा तात्काळ लक्ष देण्याजोगा सुरक्षा धोका आहे.' },
    ],
    voiceConfirmTitle: 'आवाज मजकूर पूर्वावलोकन — पाठवण्यापूर्वी खात्री करा',
    voiceEditBtn: 'बदल करा',
    voiceLooksRightBtn: 'योग्य आहे',
    voiceSaveEditBtn: 'सुधारित मजकूर वापरा',
    draftCardTitle: 'सुचवलेला तक्रार मसुदा',
    draftCardSubtitle: 'सादर करण्यापूर्वी खालील कोणताही तपशील तपासा किंवा बदला.',
    districtFixedValue: 'नांदेड (Nanded)',
    districtReadOnlyBadge: 'निश्चित जिल्हा',
    talukaLabel: 'तालुका',
    talukaDefault: 'नांदेड तालुका निवडा',
    localityLabel: 'परिसर / भाग',
    localityDefault: 'परिसर निवडा',
    categorySearchLabel: 'प्रकार किंवा उपप्रकार शोधा (३० नागरी प्रकार)',
    categorySearchPlaceholder: 'उदा. पाईपलाईन, खड्डे, पथदिवे, सुरक्षा...',
    categoryGroupLabel: 'प्रकार',
    categoryGroupDefault: 'प्रकार निवडा',
    subcategoryLabel: 'उपप्रकार',
    subcategoryDefault: 'उपप्रकार निवडा',
    handledByLabel: 'संबंधित विभाग',
    demoSlaLabel: 'डेमो SLA',
    slaUnitDays: 'दिवस',
    policyPriorityNote: 'अधिकृत प्राधान्य व डेमो SLA श्रेणी धोरणानुसार निश्चित केले जातात.',
    noMatchesFound: 'जुळणारे प्रकार आढळले नाहीत. सर्व ३० पाहण्यासाठी शोध रिकामा करा.',
    otpSectionTitle: 'संपर्क पडताळणी (ऐच्छिक)',
    otpLocalPreviewBadge: 'स्थानिक पूर्वावलोकन',
    otpPhoneLabel: 'एसएमएस अपडेटसाठी मोबाईल क्रमांक',
    otpPhonePlaceholder: '१० अंकी मोबाईल क्रमांक',
    otpSendBtn: 'डेमो OTP पाठवा',
    otpCodeLabel: 'डेमो OTP टाका (कोणतेही ४–६ अंक, उदा. १२३४५६)',
    otpCodePlaceholder: '123456',
    otpVerifyBtn: 'OTP पडताळा',
    otpVerifiedBadge: 'संपर्क पडताळणी पूर्ण (स्थानिक पूर्वावलोकन)',
    otpSkippedProtected: 'गोपनीय तक्रारीसाठी संपर्क पडताळणी वगळली आहे. सादर केल्यावर खाजगी ट्रॅकिंग कोड मिळेल.',
    otpInvalidPhoneError: 'कृपया १० अंकी वैध मोबाईल क्रमांक टाका.',
    otpRequiredError: 'सादर करण्यापूर्वी कृपया संपर्क OTP पडताळणी पूर्ण करा.',
    otpDemoHint: 'फक्त पूर्वावलोकन — कोणताही प्रत्यक्ष एसएमएस पाठवला जात नाही.',
    switchToFormBtn: '३-टप्प्यांच्या फॉर्ममध्ये बदला',
    switchToChatBtn: 'चॅट सहाय्यकावर जा',
    viewSuggestedDraftBtn: 'सुचवलेला मसुदा पहा ↓',
  },
};

export const intakeTranslations: Record<Language, Translations['intake']> = {
  en: {
    title: 'File a Grievance',
    subtitle: "Tell us what's wrong. We're here to help get it resolved.",
    langLabel: 'Language',
    nextBtn: 'Next Step',
    backBtn: 'Previous Step',
    stepper: {
      title: 'Your submission',
      stepPrefix: 'Step',
      ofLabel: 'of',
      step1: 'Complaint details',
      step2: 'Location & category',
      step3: 'Review & submit',
      step1Short: 'Details',
      step2Short: 'Location',
      step3Short: 'Review',
      done: 'Done',
    },
    identity: {
      identityToggleTitle: 'Filing Identity',
      identityStandardTitle: 'Standard Citizen Filing',
      identityStandardDesc: 'Receive SMS and portal updates linked to your ticket.',
      identityAnonTitle: 'Anonymous / Protected Filing',
      identityAnonDesc: 'Personal identity is encrypted and hidden from field departments.',
      vigilanceAnonHint:
        'Recommended for Vigilance, Bribery & Harassment complaints. Your identity stays protected.',
    },
    anonymousBanner: {
      text: 'Anonymous filing is enabled. Your identity will remain confidential.',
      disableBtn: 'Disable',
    },
    section1: {
      title: 'Tell us about the issue',
      subtitle: 'Describe the problem so the right department can take action.',
      typeTab: 'Type Your Complaint',
      voiceTab: 'Record a Voice Note',
      descLabel: 'Complaint Description',
      descPlaceholder: 'Describe the issue, exact spot, and how long it has been occurring...',
      descHint: 'Include what happened, where it happened, and when you first noticed it.',
      charSuffix: '/1000',
    },
    voice: {
      title: 'Voice complaint',
      recordingTitle: 'Recording your complaint…',
      speakHint: 'Speak clearly in your chosen language.',
      startBtn: 'Start recording',
      stopBtn: 'Stop recording',
      recordAgainBtn: 'Record again',
      recordingActivePrefix: 'Recording',
      transcribedNotice: 'Voice note transcribed into the description below',
      simulatedBadge: 'Simulated demo transcription (microphone unavailable)',
      micUnavailableTitle: 'Microphone not available in this browser',
      micUnavailableDesc:
        'You can still type your complaint directly or insert a sample voice transcript to preview the workflow.',
      insertDemoVoiceBtn: 'Insert Sample Voice Transcript',
      playbackLabel: 'Recorded audio playback',
      speakPromptPrefix: 'Speak in',
    },
    attachments: {
      title: 'Add supporting documents or photos',
      optional: '(optional)',
      subtitle: 'Attach a photo, PDF or document (max 5 MB per file) to help explain the issue.',
      chooseBtn: 'Choose files',
      selectedCountLabel: 'selected',
      removeBtn: 'Remove',
      fileTooLargeError: 'One or more files exceed the 5 MB attachment limit and were skipped.',
    },
    section2: {
      title: 'Where is this happening?',
      subtitle: 'A precise location helps us assign your grievance correctly.',
      districtLabel: 'District',
      wardLabel: 'Ward / Area',
      wardPlaceholder: 'e.g. Ward 12 - Shivaji Nagar',
      landmarkLabel: 'Nearest Landmark',
      landmarkPlaceholder: 'e.g. Near Hotel Vaishali, Prabhat Road',
    },
    section3: {
      title: 'Help us classify your issue',
      subtitle: 'Choose the category and how urgently it needs attention.',
      categoryLabel: 'Grievance Category',
      categoryDefault: 'Select category',
      urgencyLabel: 'Urgency & Target SLA',
      urgencyHint: 'Target response time is indicative and may vary by department.',
    },
    urgencyOptions: {
      Low: { label: 'Low', sla: '7 days' },
      Medium: { label: 'Medium', sla: '48 hrs' },
      High: { label: 'High', sla: '24 hrs' },
      Critical: { label: 'Critical', sla: '12 hrs' },
    },
    categories: {
      'Water Supply': 'Water Supply & Main Pipeline Leaks',
      'Roads & Potholes': 'Roads, Potholes & Footpaths',
      'Garbage & Waste': 'Garbage Collection & Solid Waste',
      'Street Lighting': 'Street Lights & Electricity',
      'Drainage & Sewage': 'Drainage & Sewage Overflow',
      'Public Health': 'Public Health & Dengue Fogging',
      Encroachment: 'Building Approvals & Encroachment',
      'Vigilance & Harassment': 'Vigilance, Bribes & Harassment',
    },
    declaration: {
      confirmText: 'I confirm that the information provided is accurate to the best of my knowledge.',
      saveDraftBtn: 'Save Draft',
      continueBtn: 'Continue to Review',
      incompleteHint: 'Complete the required fields and declaration to continue.',
    },
    validation: {
      descRequiredError: 'Please describe the grievance (at least 10 characters) before continuing.',
      wardRequiredError: 'Please enter the Ward or Area where the issue is located.',
      categoryRequiredError: 'Please select a Grievance Category so we can route your complaint.',
      confirmRequiredError: 'Please check the accuracy declaration box before submitting.',
      validationBanner: 'Please fix the highlighted fields before moving to the next step.',
    },
    sidebar: {
      sensitiveTitle: 'Sensitive Issue?',
      privacyBadge: 'Privacy-first filing',
      sensitiveText: 'File anonymously to keep your identity encrypted and confidential.',
      anonymousBtn: 'File Anonymous Grievance',
      anonymousActiveBtn: 'Anonymous Mode Active',
      helpTitle: 'Need Assistance?',
      helpText: 'Prefer filing by phone or WhatsApp? Our 24×7 helpdesk is ready.',
      contactBtn: 'View Support Channels',
      demoTitle: 'Quick demo scenarios',
      demoBadge: 'Sample data',
      loadSampleLink: 'Load sample grievance',
      demoWaterTitle: 'Water main burst',
      demoWaterSub: 'Ward 12 · Marathi sample',
      demoRoadTitle: 'Road pothole',
      demoRoadSub: 'Ward 4 · Hindi sample',
      privacyNote: 'Your information is used only to process and respond to this grievance.',
    },
    draft: {
      savedToast: 'Draft saved successfully!',
      restoredBanner: 'Saved draft restored from your browser.',
      discardBtn: 'Discard Draft',
    },
    reviewModal: {
      title: 'Confirm & Submit Grievance',
      descLabel: 'Description',
      locationLabel: 'District & Ward',
      landmarkLabel: 'Landmark',
      noneProvided: 'None provided',
      notSpecified: 'Not specified',
      categoryLabel: 'Category',
      urgencyLabel: 'Urgency',
      prioritySuffix: 'Priority',
      identityLabel: 'Filing Identity Mode',
      identityAnon: 'Anonymous (Identity Encrypted)',
      identityStandard: 'Standard Citizen Account',
      attachmentsLabel: 'Attachments',
      editBtn: 'Edit Form',
      submitBtn: 'Confirm & Submit to Municipal Office',
    },
    successModal: {
      badge: 'Grievance Submitted Successfully',
      title: 'Your Grievance Has Been Registered!',
      subtitlePrefix: 'Your ticket has been officially dispatched to',
      subtitleSuffix: 'Municipal Redressal Unit.',
      ticketLabel: 'Official Tracking Ticket Number',
      targetLabel: 'Resolution Target',
      copyTicketBtn: 'Copy Ticket ID',
      copiedTicketBtn: 'Copied!',
      trackBtn: 'Track Status',
      fileAnotherBtn: 'File Another',
    },
  },
  hi: {
    title: 'शिकायत दर्ज करें',
    subtitle: 'अपनी समस्या हमें बताएं। हम इसके त्वरित समाधान के लिए तैयार हैं।',
    langLabel: 'भाषा',
    nextBtn: 'अगला चरण',
    backBtn: 'पिछला चरण',
    stepper: {
      title: 'आपका आवेदन',
      stepPrefix: 'चरण',
      ofLabel: 'में से',
      step1: 'शिकायत का विवरण',
      step2: 'स्थान एवं श्रेणी',
      step3: 'समीक्षा एवं सबमिट',
      step1Short: 'विवरण',
      step2Short: 'स्थान',
      step3Short: 'समीक्षा',
      done: 'पूर्ण',
    },
    identity: {
      identityToggleTitle: 'पहचान विकल्प',
      identityStandardTitle: 'सामान्य नागरिक शिकायत',
      identityStandardDesc: 'टिकट से जुड़े एसएमएस और पोर्टल अपडेट प्राप्त करें।',
      identityAnonTitle: 'गुमनाम / गोपनीय शिकायत',
      identityAnonDesc: 'आपकी पहचान एन्क्रिप्टेड रहेगी और क्षेत्रीय विभागों से छिपी रहेगी।',
      vigilanceAnonHint:
        'सतर्कता, रिश्वत व उत्पीड़न मामलों के लिए अनुशंसित। आपकी पहचान सुरक्षित रहती है।',
    },
    anonymousBanner: {
      text: 'गुमनाम शिकायत मोड सक्रिय है। आपकी पहचान पूर्णतः गोपनीय रखी जाएगी।',
      disableBtn: 'बंद करें',
    },
    section1: {
      title: 'समस्या के बारे में बताएं',
      subtitle: 'समस्या का स्पष्ट विवरण दें ताकि सही विभाग त्वरित कार्रवाई कर सके।',
      typeTab: 'शिकायत लिखें',
      voiceTab: 'आवाज रिकॉर्ड करें',
      descLabel: 'शिकायत का विवरण',
      descPlaceholder: 'समस्या, सटीक स्थान और यह कब से हो रही है इसका वर्णन लिखें...',
      descHint: 'क्या हुआ, कहाँ हुआ और आपने इसे सबसे पहले कब देखा — यह अवश्य लिखें।',
      charSuffix: '/1000',
    },
    voice: {
      title: 'आवाज द्वारा शिकायत',
      recordingTitle: 'आपकी शिकायत रिकॉर्ड हो रही है…',
      speakHint: 'चुनी हुई भाषा में स्पष्ट रूप से बोलें।',
      startBtn: 'रिकॉर्डिंग शुरू करें',
      stopBtn: 'रिकॉर्डिंग रोकें',
      recordAgainBtn: 'फिर से रिकॉर्ड करें',
      recordingActivePrefix: 'रिकॉर्डिंग',
      transcribedNotice: 'आपकी आवाज का पाठ नीचे विवरण बॉक्स में जोड़ दिया गया है',
      simulatedBadge: 'सिम्युलेटेड डेमो ट्रांसक्रिप्शन (माइक्रोफ़ोन उपलब्ध नहीं)',
      micUnavailableTitle: 'इस ब्राउज़र में माइक्रोफ़ोन उपलब्ध नहीं है',
      micUnavailableDesc:
        'आप सीधे शिकायत लिख सकते हैं या प्रक्रिया देखने के लिए सैंपल वॉयस ट्रांसक्रिप्ट जोड़ सकते हैं।',
      insertDemoVoiceBtn: 'सैंपल वॉयस ट्रांसक्रिप्ट जोड़ें',
      playbackLabel: 'रिकॉर्ड किया गया ऑडियो सुनें',
      speakPromptPrefix: 'बोलने की भाषा:',
    },
    attachments: {
      title: 'सहायक दस्तावेज़ या फ़ोटो जोड़ें',
      optional: '(वैकल्पिक)',
      subtitle: 'समस्या समझाने के लिए फ़ोटो, PDF या दस्तावेज़ संलग्न करें (अधिकतम 5 MB प्रति फ़ाइल)।',
      chooseBtn: 'फ़ाइलें चुनें',
      selectedCountLabel: 'चयनित',
      removeBtn: 'हटाएं',
      fileTooLargeError: 'एक या अधिक फ़ाइलें 5 MB की सीमा से अधिक हैं और उन्हें छोड़ा गया।',
    },
    section2: {
      title: 'यह समस्या कहाँ है?',
      subtitle: 'सटीक स्थान देने से शिकायत सही अधिकारी तक जल्दी पहुँचती है।',
      districtLabel: 'जिला',
      wardLabel: 'वार्ड / क्षेत्र',
      wardPlaceholder: 'उदा. वार्ड 4 - गांधी चौक',
      landmarkLabel: 'निकटतम प्रमुख स्थान',
      landmarkPlaceholder: 'उदा. पुराने बस स्टैंड के पास, स्टेट बैंक के सामने',
    },
    section3: {
      title: 'शिकायत का वर्गीकरण करें',
      subtitle: 'उपयुक्त श्रेणी और कार्य की तात्कालिकता चुनें।',
      categoryLabel: 'शिकायत की श्रेणी',
      categoryDefault: 'श्रेणी चुनें',
      urgencyLabel: 'तात्कालिकता एवं लक्ष्य समयसीमा (SLA)',
      urgencyHint: 'अपेक्षित समाधान समय विभाग के अनुसार भिन्न हो सकता है।',
    },
    urgencyOptions: {
      Low: { label: 'सामान्य (Low)', sla: '7 दिन' },
      Medium: { label: 'मध्यम (Medium)', sla: '48 घंटे' },
      High: { label: 'उच्च (High)', sla: '24 घंटे' },
      Critical: { label: 'अति-गंभीर (Critical)', sla: '12 घंटे' },
    },
    categories: {
      'Water Supply': 'जल आपूर्ति एवं मुख्य पाइपलाइन रिसाव',
      'Roads & Potholes': 'सड़कें, गड्ढे एवं फुटपाथ',
      'Garbage & Waste': 'कचरा संग्रहण एवं ठोस अपशिष्ट प्रबंधन',
      'Street Lighting': 'स्ट्रीट लाइट एवं विद्युत व्यवस्था',
      'Drainage & Sewage': 'नाली एवं सीवेज ओवरफ़्लो',
      'Public Health': 'जन स्वास्थ्य एवं मच्छर फ़ॉगिंग',
      Encroachment: 'भवन स्वीकृति एवं अतिक्रमण',
      'Vigilance & Harassment': 'सतर्कता, रिश्वत एवं उत्पीड़न',
    },
    declaration: {
      confirmText: 'मैं पुष्टि करता/करती हूँ कि दी गई जानकारी मेरी जानकारी के अनुसार सत्य और सटीक है।',
      saveDraftBtn: 'ड्राफ्ट सहेजें',
      continueBtn: 'समीक्षा के लिए आगे बढ़ें',
      incompleteHint: 'आगे बढ़ने के लिए कृपया सभी अनिवार्य फ़ील्ड भरें और घोषणा पर टिक करें।',
    },
    validation: {
      descRequiredError: 'कृपया आगे बढ़ने से पहले शिकायत का विवरण (कम से कम 10 अक्षर) लिखें।',
      wardRequiredError: 'कृपया उस वार्ड या क्षेत्र का नाम दर्ज करें जहाँ समस्या है।',
      categoryRequiredError: 'कृपया शिकायत की श्रेणी चुनें ताकि इसे सही विभाग को भेजा जा सके।',
      confirmRequiredError: 'कृपया सबमिट करने से पहले सत्यता घोषणा बॉक्स पर टिक करें।',
      validationBanner: 'अगले चरण पर जाने से पहले कृपया हाइलाइट किए गए फ़ील्ड सही करें।',
    },
    sidebar: {
      sensitiveTitle: 'संवेदनशील मामला?',
      privacyBadge: 'गोपनीय शिकायत सुविधा',
      sensitiveText: 'अपनी पहचान सुरक्षित व एन्क्रिप्टेड रखने के लिए गुमनाम रूप से शिकायत दर्ज करें।',
      anonymousBtn: 'गुमनाम शिकायत दर्ज करें',
      anonymousActiveBtn: 'गुमनाम मोड सक्रिय है',
      helpTitle: 'सहायता चाहिए?',
      helpText: 'फ़ोन या व्हाट्सएप से शिकायत दर्ज करने के लिए हमारी 24×7 हेल्पडेस्क से जुड़ें।',
      contactBtn: 'सहायता विकल्प देखें',
      demoTitle: 'त्वरित डेमो उदाहरण',
      demoBadge: 'सैंपल डेटा',
      loadSampleLink: 'सैंपल शिकायत भरें',
      demoWaterTitle: 'पाइपलाइन फटना',
      demoWaterSub: 'वार्ड 12 · मराठी सैंपल',
      demoRoadTitle: 'सड़क के गड्ढे',
      demoRoadSub: 'वार्ड 4 · हिंदी सैंपल',
      privacyNote: 'आपकी जानकारी का उपयोग केवल इस शिकायत के निवारण हेतु किया जाएगा।',
    },
    draft: {
      savedToast: 'ड्राफ्ट सफलतापूर्वक सहेजा गया!',
      restoredBanner: 'ब्राउज़र से आपका पिछला सहेजा गया ड्राफ्ट लोड किया गया है।',
      discardBtn: 'ड्राफ्ट हटाएं',
    },
    reviewModal: {
      title: 'पुष्टि करें एवं सबमिट करें',
      descLabel: 'शिकायत विवरण',
      locationLabel: 'जिला एवं वार्ड',
      landmarkLabel: 'निकटतम स्थान',
      noneProvided: 'उल्लेखित नहीं',
      notSpecified: 'निर्दिष्ट नहीं',
      categoryLabel: 'श्रेणी',
      urgencyLabel: 'तात्कालिकता',
      prioritySuffix: 'प्राथमिकता',
      identityLabel: 'पहचान मोड',
      identityAnon: 'गुमनाम (पहचान गोपनीय/एन्क्रिप्टेड)',
      identityStandard: 'सामान्य नागरिक खाता',
      attachmentsLabel: 'संलग्न फ़ाइलें',
      editBtn: 'फॉर्म संपादित करें',
      submitBtn: 'पुष्टि करें और नगर कार्यालय को भेजें',
    },
    successModal: {
      badge: 'शिकायत सफलतापूर्वक दर्ज',
      title: 'आपकी शिकायत पंजीकृत हो गई है!',
      subtitlePrefix: 'आपकी शिकायत आधिकारिक रूप से',
      subtitleSuffix: 'नगर निवारण इकाई को भेज दी गई है।',
      ticketLabel: 'आधिकारिक ट्रैकिंग टिकट नंबर',
      targetLabel: 'अपेक्षित निवारण लक्ष्य',
      copyTicketBtn: 'टिकट आईडी कॉपी करें',
      copiedTicketBtn: 'कॉपी हो गया!',
      trackBtn: 'स्थिति ट्रैक करें',
      fileAnotherBtn: 'नई शिकायत दर्ज करें',
    },
  },
  mr: {
    title: 'तक्रार दाखल करा',
    subtitle: 'आपली समस्या आम्हाला कळवा. आम्ही ती सोडवण्यासाठी तत्पर आहोत.',
    langLabel: 'भाषा',
    nextBtn: 'पुढील टप्पा',
    backBtn: 'मागील टप्पा',
    stepper: {
      title: 'तुमचा अर्ज',
      stepPrefix: 'टप्पा',
      ofLabel: 'पैकी',
      step1: 'तक्रारीचा तपशील',
      step2: 'ठिकाण व प्रकार',
      step3: 'तपासणी व सादर',
      step1Short: 'तपशील',
      step2Short: 'ठिकाण',
      step3Short: 'तपासणी',
      done: 'पूर्ण',
    },
    identity: {
      identityToggleTitle: 'ओळख पर्याय',
      identityStandardTitle: 'सामान्य नागरिक तक्रार',
      identityStandardDesc: 'तिकिटाशी संबंधित एसएमएस आणि पोर्टल अपडेट्स मिळवा.',
      identityAnonTitle: 'गोपनीय / निनावी तक्रार',
      identityAnonDesc: 'तुमची वैयक्तिक ओळख कूटबद्ध राहते आणि विभागांपासून गुप्त ठेवली जाते.',
      vigilanceAnonHint:
        'दक्षता, लाच मागणी व छळ तक्रारींसाठी शिफारस केलेले. तुमची ओळख पूर्णतः सुरक्षित राहते.',
    },
    anonymousBanner: {
      text: 'गोपनीय तक्रार मोड सुरू आहे. तुमची ओळख पूर्णपणे गुप्त ठेवली जाईल.',
      disableBtn: 'बंद करा',
    },
    section1: {
      title: 'समस्येबाबत सविस्तर सांगा',
      subtitle: 'समस्येचे स्पष्ट वर्णन करा जेणेकरून संबंधित विभाग त्वरित कार्यवाही करेल.',
      typeTab: 'तक्रार टाईप करा',
      voiceTab: 'आवाज रेकॉर्ड करा',
      descLabel: 'तक्रारीचे सविस्तर वर्णन',
      descPlaceholder: 'समस्या, नेमके ठिकाण आणि ती किती दिवसांपासून आहे ते येथे लिहा...',
      descHint: 'काय घडले, कुठे घडले आणि पहिल्यांदा कधी निदर्शनास आले ते नमूद करा.',
      charSuffix: '/1000',
    },
    voice: {
      title: 'आवाजाद्वारे तक्रार',
      recordingTitle: 'तुमची तक्रार रेकॉर्ड होत आहे…',
      speakHint: 'निवडलेल्या भाषेत स्पष्टपणे बोला.',
      startBtn: 'रेकॉर्डिंग सुरू करा',
      stopBtn: 'रेकॉर्डिंग थांबवा',
      recordAgainBtn: 'पुन्हा रेकॉर्ड करा',
      recordingActivePrefix: 'रेकॉर्डिंग',
      transcribedNotice: 'तुमच्या आवाजाचा मजकूर खालील वर्णन बॉक्समध्ये जोडला आहे',
      simulatedBadge: 'सिम्युलेटेड डेमो रूपांतरण (मायक्रोफोन उपलब्ध नाही)',
      micUnavailableTitle: 'या ब्राउझरमध्ये मायक्रोफोन उपलब्ध नाही',
      micUnavailableDesc:
        'आपण थेट तक्रार टाईप करू शकता किंवा कार्यप्रवाह तपासण्यासाठी नमुना व्हॉईस मजकूर जोडू शकता.',
      insertDemoVoiceBtn: 'नमुना व्हॉईस मजकूर जोडा',
      playbackLabel: 'रेकॉर्ड केलेला आवाज ऐका',
      speakPromptPrefix: 'बोलण्याची भाषा:',
    },
    attachments: {
      title: 'सहाय्यक कागदपत्रे किंवा फोटो जोडा',
      optional: '(ऐच्छिक)',
      subtitle: 'समस्या स्पष्ट करण्यासाठी फोटो, PDF किंवा दस्तऐवज जोडा (कमाल ५ MB प्रति फाईल).',
      chooseBtn: 'फाईल्स निवडा',
      selectedCountLabel: 'निवडलेल्या',
      removeBtn: 'काढा',
      fileTooLargeError: 'एक किंवा अधिक फाईल्स ५ MB मर्यादेपेक्षा मोठ्या असल्याने वगळण्यात आल्या.',
    },
    section2: {
      title: 'ही समस्या कुठे घडत आहे?',
      subtitle: 'अचूक ठिकाण दिल्यास तक्रार योग्य विभागाकडे तात्काळ पाठवता येते.',
      districtLabel: 'जिल्हा',
      wardLabel: 'प्रभाग / क्षेत्र',
      wardPlaceholder: 'उदा. प्रभाग १२ - शिवाजी नगर',
      landmarkLabel: 'जवळची खूण',
      landmarkPlaceholder: 'उदा. हॉटेल वैशाली समोर, प्रभात रोड',
    },
    section3: {
      title: 'समस्येचे वर्गीकरण निवडा',
      subtitle: 'तक्रारीचा प्रकार आणि तातडीची पातळी निवडा.',
      categoryLabel: 'तक्रारीचा प्रकार',
      categoryDefault: 'प्रकार निवडा',
      urgencyLabel: 'तातडीची पातळी व अपेक्षित कालमर्यादा (SLA)',
      urgencyHint: 'अपेक्षित निवारण कालावधी विभागानुसार बदलू शकतो.',
    },
    urgencyOptions: {
      Low: { label: 'कमी (Low)', sla: '७ दिवस' },
      Medium: { label: 'मध्यम (Medium)', sla: '४८ तास' },
      High: { label: 'तातडीची (High)', sla: '२४ तास' },
      Critical: { label: 'अतितातडीची (Critical)', sla: '१२ तास' },
    },
    categories: {
      'Water Supply': 'पाणी पुरवठा व मुख्य पाईपलाईन गळती',
      'Roads & Potholes': 'रस्ते, खड्डे व पदपथ दुरुस्ती',
      'Garbage & Waste': 'कचरा संकलन व घनकचरा व्यवस्थापन',
      'Street Lighting': 'पथदिवे व विद्युत पुरवठा',
      'Drainage & Sewage': 'गटारे व सांडपाणी गळती',
      'Public Health': 'सार्वजनिक आरोग्य व धुरळणी (फॉगिंग)',
      Encroachment: 'बांधकाम परवानगी व अतिक्रमण',
      'Vigilance & Harassment': 'दक्षता, लाच मागणी व छळ',
    },
    declaration: {
      confirmText: 'मी खात्री देतो/देते की दिलेली माहिती माझ्या माहितीनुसार खरी व अचूक आहे.',
      saveDraftBtn: 'मसुदा जतन करा',
      continueBtn: 'तपासणीसाठी पुढे जा',
      incompleteHint: 'पुढे जाण्यासाठी कृपया सर्व आवश्यक माहिती भरा आणि खात्री बटनावर टिक करा.',
    },
    validation: {
      descRequiredError: 'पुढे जाण्यापूर्वी कृपया तक्रारीचे सविस्तर वर्णन (किमान १० अक्षरे) लिहा.',
      wardRequiredError: 'कृपया समस्या असलेल्या प्रभाग किंवा क्षेत्राचे नाव प्रविष्ट करा.',
      categoryRequiredError: 'कृपया योग्य विभागाकडे पाठवण्यासाठी तक्रारीचा प्रकार निवडा.',
      confirmRequiredError: 'कृपया सादर करण्यापूर्वी सत्यता पडताळणी बॉक्सवर टिक करा.',
      validationBanner: 'पुढील टप्प्यावर जाण्यापूर्वी कृपया हायलाइट केलेली माहिती पूर्ण करा.',
    },
    sidebar: {
      sensitiveTitle: 'संवेदनशील तक्रार?',
      privacyBadge: 'गोपनीय नोंदणी सुविधा',
      sensitiveText: 'तुमची ओळख कूटबद्ध व गोपनीय ठेवण्यासाठी निनावी तक्रार दाखल करा.',
      anonymousBtn: 'गोपनीय तक्रार दाखल करा',
      anonymousActiveBtn: 'गोपनीय मोड सुरू आहे',
      helpTitle: 'मदतीची गरज आहे?',
      helpText: 'फोन किंवा व्हॉट्सॲपद्वारे तक्रार नोंदवण्यासाठी आमच्या २४×७ हेल्पडेस्कशी संपर्क साधा.',
      contactBtn: 'मदत पर्याय पहा',
      demoTitle: 'त्वरित डेमो उदाहरणे',
      demoBadge: 'नमुना माहिती',
      loadSampleLink: 'नमुना तक्रार भरा',
      demoWaterTitle: 'जलवाहिनी फुटली',
      demoWaterSub: 'प्रभाग १२ · मराठी नमुना',
      demoRoadTitle: 'रस्त्यावरील खड्डे',
      demoRoadSub: 'प्रभाग ४ · हिंदी नमुना',
      privacyNote: 'तुमची माहिती केवळ या तक्रारीच्या निवारणासाठीच वापरली जाईल.',
    },
    draft: {
      savedToast: 'मसुदा यशस्वीरित्या जतन केला!',
      restoredBanner: 'ब्राउझरमध्ये जतन केलेला मसुदा पुन्हा लोड केला आहे.',
      discardBtn: 'मसुदा काढून टाका',
    },
    reviewModal: {
      title: 'खात्री करा व सादर करा',
      descLabel: 'तक्रार वर्णन',
      locationLabel: 'जिल्हा व प्रभाग',
      landmarkLabel: 'जवळची खूण',
      noneProvided: 'नमूद केलेले नाही',
      notSpecified: 'निर्दिष्ट नाही',
      categoryLabel: 'प्रकार',
      urgencyLabel: 'तातडीची पातळी',
      prioritySuffix: 'प्राधान्य',
      identityLabel: 'नोंदणी ओळख मोड',
      identityAnon: 'गोपनीय (ओळख कूटबद्ध)',
      identityStandard: 'सामान्य नागरिक खाते',
      attachmentsLabel: 'जोडलेल्या फाईल्स',
      editBtn: 'अर्ज बदला',
      submitBtn: 'खात्री करा आणि कार्यालयाकडे पाठवा',
    },
    successModal: {
      badge: 'तक्रार यशस्वीरित्या नोंदवली',
      title: 'तुमची तक्रार यशस्वीरित्या नोंदवली गेली!',
      subtitlePrefix: 'तुमची तक्रार अधिकृतरीत्या',
      subtitleSuffix: 'महानगरपालिका निवारण कक्षाकडे पाठवली आहे.',
      ticketLabel: 'अधिकृत ट्रॅकिंग तिकीट क्रमांक',
      targetLabel: 'अपेक्षित निवारण कालावधी',
      copyTicketBtn: 'तिकीट क्रमांक कॉपी करा',
      copiedTicketBtn: 'कॉपी झाले!',
      trackBtn: 'स्थिती तपासा',
      fileAnotherBtn: 'नवीन तक्रार नोंदवा',
    },
  },
};
