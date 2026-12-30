import type { Language } from '../context/AppContext';
import type { CCIDField, DisclosureStatus } from '../types/ccid';

export const CCID_FIELD_LABELS: Record<Language, Record<CCIDField, string>> = {
  en: {
    full_name: 'Full name',
    mobile: 'Contact number',
    passport_photo: 'Passport Size Image (from aadhar)',
    address: 'Residential address',
  },
  hi: {
    full_name: 'पूरा नाम',
    mobile: 'संपर्क नंबर',
    passport_photo: 'पासपोर्ट आकार फ़ोटो (आधार से)',
    address: 'निवास पता',
  },
  mr: {
    full_name: 'पूर्ण नाव',
    mobile: 'संपर्क क्रमांक',
    passport_photo: 'पासपोर्ट आकाराचे छायाचित्र (आधारमधून)',
    address: 'निवासी पत्ता',
  },
};

export const CCID_STATUS_LABELS: Record<Language, Record<DisclosureStatus, string>> = {
  en: {
    PENDING_ADMIN: 'Pending Approval',
    APPROVED: 'Approved',
    REJECTED: 'Rejected',
    WITHDRAWN: 'Withdrawn',
    ACCESSED: 'Accessed',
    EXPIRED: 'Expired',
    REVOKED: 'Revoked',
  },
  hi: {
    PENDING_ADMIN: 'स्वीकृति लंबित',
    APPROVED: 'स्वीकृत',
    REJECTED: 'अस्वीकृत',
    WITHDRAWN: 'वापस लिया गया',
    ACCESSED: 'देखा गया',
    EXPIRED: 'समाप्त',
    REVOKED: 'निरस्त',
  },
  mr: {
    PENDING_ADMIN: 'मंजुरी प्रलंबित',
    APPROVED: 'मंजूर',
    REJECTED: 'नाकारले',
    WITHDRAWN: 'मागे घेतले',
    ACCESSED: 'पाहिले',
    EXPIRED: 'मुदत संपली',
    REVOKED: 'रद्द',
  },
};

export interface CCIDLocaleStrings {
  sidebarLabel: string;
  officerTitle: string;
  officerSubtitle: string;
  bannerText: string;
  adminTitle: string;
  adminSubtitle: string;
  summary: {
    total: string;
    pending: string;
    approved: string;
    rejected: string;
    adminPending: string;
    adminApprovedToday: string;
    adminRejectedToday: string;
    adminCompleted: string;
  };
  tabs: {
    newRequest: string;
    myRequests: string;
    pendingRequests: string;
    requestHistory: string;
    disclosureAudit: string;
  };
  lookup: {
    title: string;
    description: string;
    placeholder: string;
    button: string;
    emptyError: string;
  };
  profile: {
    title: string;
    identityProtected: string;
    syntheticTag: string;
    grievanceInfo: string;
    personalInfo: string;
    footerNote: string;
    unmaskBtn: string;
  };
  dialog: {
    title: string;
    subtitle: string;
    reasonCategory: string;
    requestedFields: string;
    requestedFieldsHint: string;
    justification: string;
    justificationPlaceholder: string;
    declaration: string;
    cancel: string;
    submit: string;
    minCharsError: string;
  };
  timeline: {
    title: string;
    stage1: string;
    stage2: string;
    stage3: string;
    authorized: string;
    awaitingApproval: string;
    locked: string;
    accessGranted: string;
    rejected: string;
    pendingNote: string;
    refreshBtn: string;
    withdrawBtn: string;
    viewApprovedBtn: string;
    expiredNote: string;
    revokedNote: string;
    consumedNote: string;
  };
  reveal: {
    warning: string;
    passwordLabel: string;
    passwordPrompt: string;
    revealBtn: string;
    hideBtn: string;
    autoHidePrefix: string;
    watermarkNote: string;
  };
  citizen: {
    heading: string;
    subtitle: string;
    empty: string;
    reportMisuseBtn: string;
    misuseTitle: string;
    misuseSubtitle: string;
    misuseCategory: string;
    misuseDesc: string;
    misuseEvidence: string;
    misuseSubmit: string;
    misuseSuccess: string;
    oversightNotice: string;
  };
}

export const CCID_COPY: Record<Language, CCIDLocaleStrings> = {
  en: {
    sidebarLabel: 'CCID',
    officerTitle: 'Controlled Complainant Identity Disclosure',
    officerSubtitle: 'Request authorized access to masked complainant information for legitimate grievance investigation and resolution.',
    bannerText: 'Complainant identities are protected by default. Disclosure requires administrative approval. Every authorized access is recorded and communicated to the complainant.',
    adminTitle: 'Identity Disclosure Approvals',
    adminSubtitle: 'Review and authorize departmental requests for access to protected complainant information.',
    summary: {
      total: 'Total Requests',
      pending: 'Pending Approval',
      approved: 'Approved Requests',
      rejected: 'Rejected Requests',
      adminPending: 'Pending Review',
      adminApprovedToday: 'Approved Today',
      adminRejectedToday: 'Rejected Today',
      adminCompleted: 'Completed Disclosures',
    },
    tabs: {
      newRequest: 'New Request',
      myRequests: 'My Requests',
      pendingRequests: 'Pending Requests',
      requestHistory: 'Request History',
      disclosureAudit: 'Disclosure Audit',
    },
    lookup: {
      title: 'Grievance Identification',
      description: 'Enter a grievance ID to retrieve the associated masked complainant profile.',
      placeholder: 'GRV26D00001',
      button: 'Fetch Complainant Details',
      emptyError: 'Enter a valid Grievance ID to look up.',
    },
    profile: {
      title: 'Complainant Profile',
      identityProtected: 'Identity Protected',
      syntheticTag: 'Synthetic Demo Record',
      grievanceInfo: 'Grievance Information',
      personalInfo: 'Masked Personal Information',
      footerNote: 'Access to personal information requires mutual authorization from the Senior Officer and Portal Administrator.',
      unmaskBtn: 'Unmask Details',
    },
    dialog: {
      title: 'Request Identity Disclosure',
      subtitle: 'Provide a valid justification for accessing protected complainant information.',
      reasonCategory: 'Reason Category',
      requestedFields: 'Requested Information',
      requestedFieldsHint: 'Select only the minimum fields necessary for official investigation.',
      justification: 'Detailed Justification',
      justificationPlaceholder: 'Explain why the requested information is necessary, how it will assist the investigation, and why the masked information is insufficient.',
      declaration: 'I confirm that the requested information is necessary for official grievance handling. I understand that this request, its approval and subsequent access will be recorded and communicated to the complainant.',
      cancel: 'Cancel',
      submit: 'Submit for Admin Approval',
      minCharsError: 'Justification must be at least 30 characters.',
    },
    timeline: {
      title: 'Disclosure Authorization Status',
      stage1: 'Senior Officer Authorization',
      stage2: 'Administrator Approval',
      stage3: 'Identity Disclosure',
      authorized: 'Authorized',
      awaitingApproval: 'Awaiting Approval',
      locked: 'Locked',
      accessGranted: 'Access Granted',
      rejected: 'Rejected',
      pendingNote: 'Your disclosure request has been submitted to the Portal Administrator. Complainant information will remain masked until approval is granted.',
      refreshBtn: 'Refresh Status',
      withdrawBtn: 'Withdraw Request',
      viewApprovedBtn: 'View Approved Details',
      expiredNote: 'The 10-minute authorization window has expired. All information remains masked.',
      revokedNote: 'Authorization was revoked because the grievance changed state, department, or protection level.',
      consumedNote: 'Single-use authorization has already been consumed. Information is re-masked.',
    },
    reveal: {
      warning: 'Confidential information. Authorized for official use only. This access has been recorded.',
      passwordLabel: 'Confirm Your Password',
      passwordPrompt: 'Reauthenticate before revealing the approved complainant details (single-use reveal).',
      revealBtn: 'Reveal Approved Details',
      hideBtn: 'Hide Details',
      autoHidePrefix: 'Auto re-masking in',
      watermarkNote: 'Screenshots or manual copying are not prevented by interface controls.',
    },
    citizen: {
      heading: 'Privacy & Access History',
      subtitle: 'Transparent record of authorized identity disclosure events for your grievances.',
      empty: 'No identity disclosure authorizations have been recorded for your grievances.',
      reportMisuseBtn: 'Report Misuse',
      misuseTitle: 'Report Suspected Identity Misuse',
      misuseSubtitle: 'This report is routed to an independent oversight authority excluding the requesting officer and approving administrator.',
      misuseCategory: 'Misuse Category',
      misuseDesc: 'Description of Concern',
      misuseEvidence: 'Optional Supporting Reference / Evidence Note',
      misuseSubmit: 'Submit Oversight Report',
      misuseSuccess: 'Misuse report submitted for independent oversight review.',
      oversightNotice: 'Confidential investigation notes and raw administrative justifications are never exposed here.',
    },
  },
  hi: {
    sidebarLabel: 'CCID',
    officerTitle: 'नियंत्रित शिकायतकर्ता पहचान प्रकटीकरण',
    officerSubtitle: 'वैध शिकायत जाँच और समाधान के लिए छिपी हुई शिकायतकर्ता जानकारी तक अधिकृत पहुँच का अनुरोध करें।',
    bannerText: 'शिकायतकर्ता की पहचान डिफ़ॉल्ट रूप से सुरक्षित है। प्रकटीकरण के लिए प्रशासनिक स्वीकृति आवश्यक है। प्रत्येक अधिकृत पहुँच दर्ज की जाती है और शिकायतकर्ता को सूचित की जाती है।',
    adminTitle: 'पहचान प्रकटीकरण स्वीकृतियाँ',
    adminSubtitle: 'सुरक्षित शिकायतकर्ता जानकारी तक पहुँच के विभागीय अनुरोधों की समीक्षा और स्वीकृति दें।',
    summary: {
      total: 'कुल अनुरोध',
      pending: 'स्वीकृति लंबित',
      approved: 'स्वीकृत अनुरोध',
      rejected: 'अस्वीकृत अनुरोध',
      adminPending: 'समीक्षा लंबित',
      adminApprovedToday: 'आज स्वीकृत',
      adminRejectedToday: 'आज अस्वीकृत',
      adminCompleted: 'पूर्ण प्रकटीकरण',
    },
    tabs: {
      newRequest: 'नया अनुरोध',
      myRequests: 'मेरे अनुरोध',
      pendingRequests: 'लंबित अनुरोध',
      requestHistory: 'अनुरोध इतिहास',
      disclosureAudit: 'प्रकटीकरण ऑडिट',
    },
    lookup: {
      title: 'शिकायत पहचान',
      description: 'मास्क्ड शिकायतकर्ता प्रोफ़ाइल प्राप्त करने के लिए शिकायत आईडी दर्ज करें।',
      placeholder: 'GRV26D00001',
      button: 'शिकायतकर्ता विवरण लाएँ',
      emptyError: 'कृपया वैध शिकायत आईडी दर्ज करें।',
    },
    profile: {
      title: 'शिकायतकर्ता प्रोफ़ाइल',
      identityProtected: 'पहचान सुरक्षित',
      syntheticTag: 'कृत्रिम डेमो रिकॉर्ड',
      grievanceInfo: 'शिकायत जानकारी',
      personalInfo: 'मास्क्ड व्यक्तिगत जानकारी',
      footerNote: 'व्यक्तिगत जानकारी तक पहुँच के लिए वरिष्ठ अधिकारी और पोर्टल व्यवस्थापक दोनों की स्वीकृति आवश्यक है।',
      unmaskBtn: 'विवरण उजागर करें',
    },
    dialog: {
      title: 'पहचान प्रकटीकरण का अनुरोध करें',
      subtitle: 'सुरक्षित शिकायतकर्ता जानकारी तक पहुँच के लिए वैध औचित्य प्रदान करें।',
      reasonCategory: 'कारण श्रेणी',
      requestedFields: 'अनुरोधित जानकारी',
      requestedFieldsHint: 'केवल आधिकारिक जाँच के लिए न्यूनतम आवश्यक फ़ील्ड चुनें।',
      justification: 'विस्तृत औचित्य',
      justificationPlaceholder: 'स्पष्ट करें कि अनुरोधित जानकारी क्यों आवश्यक है और मास्क्ड जानकारी पर्याप्त क्यों नहीं है।',
      declaration: 'मैं पुष्टि करता/करती हूँ कि अनुरोधित जानकारी आधिकारिक शिकायत निवारण के लिए आवश्यक है और इसकी सूचना शिकायतकर्ता को दी जाएगी।',
      cancel: 'रद्द करें',
      submit: 'प्रशासनिक स्वीकृति हेतु भेजें',
      minCharsError: 'औचित्य कम से कम 30 अक्षरों का होना चाहिए।',
    },
    timeline: {
      title: 'प्रकटीकरण प्राधिकरण स्थिति',
      stage1: 'वरिष्ठ अधिकारी प्राधिकरण',
      stage2: 'व्यवस्थापक स्वीकृति',
      stage3: 'पहचान प्रकटीकरण',
      authorized: 'अधिकृत',
      awaitingApproval: 'स्वीकृति प्रतीक्षारत',
      locked: 'लॉक',
      accessGranted: 'पहुँच प्रदान',
      rejected: 'अस्वीकृत',
      pendingNote: 'आपका अनुरोध पोर्टल व्यवस्थापक को भेज दिया गया है। स्वीकृति मिलने तक जानकारी छिपी रहेगी।',
      refreshBtn: 'स्थिति ताज़ा करें',
      withdrawBtn: 'अनुरोध वापस लें',
      viewApprovedBtn: 'स्वीकृत विवरण देखें',
      expiredNote: '10 मिनट की अनुमति अवधि समाप्त हो गई है। जानकारी सुरक्षित है।',
      revokedNote: 'शिकायत की स्थिति या विभाग बदलने से प्राधिकरण निरस्त हो गया है।',
      consumedNote: 'एकल-उपयोग अनुमति का उपयोग हो चुका है। जानकारी पुनः छिपा दी गई है।',
    },
    reveal: {
      warning: 'गोपनीय जानकारी। केवल आधिकारिक उपयोग के लिए अधिकृत। यह पहुँच दर्ज कर ली गई है।',
      passwordLabel: 'अपना पासवर्ड दर्ज करें',
      passwordPrompt: 'स्वीकृत विवरण देखने से पहले पुनः सत्यापन करें (एकल-उपयोग)।',
      revealBtn: 'स्वीकृत विवरण दिखाएँ',
      hideBtn: 'विवरण छिपाएँ',
      autoHidePrefix: 'स्वतः छिपने में शेष',
      watermarkNote: 'स्क्रीनशॉट या मैन्युअल कॉपी करना इस इंटरफ़ेस द्वारा रोका नहीं जा सकता।',
    },
    citizen: {
      heading: 'गोपनीयता एवं पहुँच इतिहास',
      subtitle: 'आपकी शिकायतों के लिए अधिकृत पहचान प्रकटीकरण घटनाओं का पारदर्शी रिकॉर्ड।',
      empty: 'आपकी शिकायतों के लिए कोई पहचान प्रकटीकरण स्वीकृति दर्ज नहीं है।',
      reportMisuseBtn: 'दुरुपयोग की रिपोर्ट करें',
      misuseTitle: 'संदिग्ध पहचान दुरुपयोग की रिपोर्ट करें',
      misuseSubtitle: 'यह रिपोर्ट अनुरोधकर्ता अधिकारी और स्वीकृतिदाता व्यवस्थापक से अलग स्वतंत्र निरीक्षण प्राधिकरण को भेजी जाती है।',
      misuseCategory: 'दुरुपयोग श्रेणी',
      misuseDesc: 'समस्या का विवरण',
      misuseEvidence: 'ऐच्छिक सहायक संदर्भ',
      misuseSubmit: 'निरीक्षण रिपोर्ट भेजें',
      misuseSuccess: 'दुरुपयोग रिपोर्ट स्वतंत्र समीक्षा के लिए दर्ज कर दी गई है।',
      oversightNotice: 'गोपनीय जाँच टिप्पणियाँ यहाँ प्रदर्शित नहीं की जाती हैं।',
    },
  },
  mr: {
    sidebarLabel: 'CCID',
    officerTitle: 'नियंत्रित तक्रारदार ओळख प्रकटीकरण',
    officerSubtitle: 'वैध तक्रार तपासणी व निवारणासाठी सुरक्षित तक्रारदार माहितीसाठी अधिकृत प्रवेशाची विनंती करा.',
    bannerText: 'तक्रारदाराची ओळख डीफॉल्टनुसार सुरक्षित असते. प्रकटीकरणासाठी प्रशासकीय मंजुरी आवश्यक आहे. प्रत्येक अधिकृत प्रवेशाची नोंद ठेवून तक्रारदाराला कळवले जाते.',
    adminTitle: 'ओळख प्रकटीकरण मंजुरी',
    adminSubtitle: 'सुरक्षित तक्रारदार माहितीच्या प्रवेशासाठी विभागीय विनंत्यांची तपासणी व मंजुरी द्या.',
    summary: {
      total: 'एकूण विनंत्या',
      pending: 'मंजुरी प्रलंबित',
      approved: 'मंजूर विनंत्या',
      rejected: 'नाकारलेल्या विनंत्या',
      adminPending: 'तपासणी प्रलंबित',
      adminApprovedToday: 'आज मंजूर',
      adminRejectedToday: 'आज नाकारले',
      adminCompleted: 'पूर्ण प्रकटीकरणे',
    },
    tabs: {
      newRequest: 'नवीन विनंती',
      myRequests: 'माझ्या विनंत्या',
      pendingRequests: 'प्रलंबित विनंत्या',
      requestHistory: 'विनंती इतिहास',
      disclosureAudit: 'प्रकटीकरण ऑडिट',
    },
    lookup: {
      title: 'तक्रार ओळख',
      description: 'मास्क्ड तक्रारदार प्रोफाइल पाहण्यासाठी तक्रार आयडी प्रविष्ट करा.',
      placeholder: 'GRV26D00001',
      button: 'तक्रारदार तपशील मिळवा',
      emptyError: 'कृपया वैध तक्रार आयडी टाका.',
    },
    profile: {
      title: 'तक्रारदार प्रोफाइल',
      identityProtected: 'ओळख सुरक्षित',
      syntheticTag: 'कृत्रिम डेमो नोंद',
      grievanceInfo: 'तक्रार माहिती',
      personalInfo: 'मास्क्ड वैयक्तिक माहिती',
      footerNote: 'वैयक्तिक माहिती पाहण्यासाठी वरिष्ठ अधिकारी व पोर्टल व्यवस्थापक दोघांची मंजुरी आवश्यक आहे.',
      unmaskBtn: 'तपशील उघडा',
    },
    dialog: {
      title: 'ओळख प्रकटीकरणाची विनंती',
      subtitle: 'सुरक्षित तक्रारदार माहिती पाहण्यासाठी वैध कारण द्या.',
      reasonCategory: 'कारण श्रेणी',
      requestedFields: 'मागितलेली माहिती',
      requestedFieldsHint: 'तपासणीसाठी केवळ किमान आवश्यक माहिती निवडा.',
      justification: 'सविस्तर कारण',
      justificationPlaceholder: 'मागितलेली माहिती का आवश्यक आहे आणि मास्क्ड माहिती पुरेशी का नाही हे स्पष्ट करा.',
      declaration: 'मी पुष्टी करतो/करते की ही माहिती अधिकृत तक्रार निवारणासाठी आवश्यक आहे व तिची नोंद तक्रारदाराला कळवली जाईल.',
      cancel: 'रद्द करा',
      submit: 'व्यवस्थापक मंजुरीसाठी पाठवा',
      minCharsError: 'सविस्तर कारण किमान ३० अक्षरांचे असणे आवश्यक आहे.',
    },
    timeline: {
      title: 'प्रकटीकरण मंजुरी स्थिती',
      stage1: 'वरिष्ठ अधिकारी मंजुरी',
      stage2: 'व्यवस्थापक मंजुरी',
      stage3: 'ओळख प्रकटीकरण',
      authorized: 'अधिकृत',
      awaitingApproval: 'मंजुरी प्रलंबित',
      locked: 'सुरक्षित',
      accessGranted: 'प्रवेश मंजूर',
      rejected: 'नाकारले',
      pendingNote: 'तुमची विनंती पोर्टल व्यवस्थापकाकडे पाठवली आहे. मंजुरी मिळेपर्यंत माहिती सुरक्षित राहील.',
      refreshBtn: 'स्थिती रिफ्रेश करा',
      withdrawBtn: 'विनंती मागे घ्या',
      viewApprovedBtn: 'मंजूर तपशील पहा',
      expiredNote: '१० मिनिटांची मंजुरी मुदत संपली आहे.',
      revokedNote: 'तक्रारीची स्थिती किंवा विभाग बदलल्याने मंजुरी रद्द झाली आहे.',
      consumedNote: 'एकदाच वापरता येणारी मंजुरी वापरली गेली आहे.',
    },
    reveal: {
      warning: 'गोपनीय माहिती. केवळ अधिकृत वापरासाठी मंजूर. या प्रवेशाची नोंद झाली आहे.',
      passwordLabel: 'तुमचा पासवर्ड टाका',
      passwordPrompt: 'मंजूर तपशील पाहण्यापूर्वी पुन्हा सत्यापन करा.',
      revealBtn: 'मंजूर तपशील पहा',
      hideBtn: 'तपशील लपवा',
      autoHidePrefix: 'आपोआप लपण्यास वेळ',
      watermarkNote: 'स्क्रीनशॉट किंवा मॅन्युअल कॉपी करणे या इंटरफेसद्वारे थांबवले जात नाही.',
    },
    citizen: {
      heading: 'गोपनीयता व प्रवेश इतिहास',
      subtitle: 'तुमच्या तक्रारींवरील अधिकृत ओळख प्रकटीकरण नोंदी.',
      empty: 'तुमच्या तक्रारींसाठी कोणतीही ओळख प्रकटीकरण मंजुरी नोंदवलेली नाही.',
      reportMisuseBtn: 'दुरुपयोगाची तक्रार करा',
      misuseTitle: 'संशयित ओळख दुरुपयोगाची तक्रार',
      misuseSubtitle: 'ही तक्रार संबंधित अधिकारी व व्यवस्थापकाव्यतिरिक्त स्वतंत्र निरीक्षण प्राधिकरणाकडे पाठवली जाते.',
      misuseCategory: 'दुरुपयोग श्रेणी',
      misuseDesc: 'तक्रारीचे वर्णन',
      misuseEvidence: 'ऐच्छिक पुरावा संदर्भ',
      misuseSubmit: 'निरीक्षण तक्रार पाठवा',
      misuseSuccess: 'दुरुपयोग तक्रार स्वतंत्र तपासणीसाठी नोंदवली गेली.',
      oversightNotice: 'गोपनीय तपासणी नोंदी येथे दाखवल्या जात नाहीत.',
    },
  },
};
