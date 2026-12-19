import type { Language } from '../../context/AppContext';

export interface CitizenDashboardStrings {
  pageTitle: string;
  headingDefault: string;
  headingWithUser: (name: string) => string;
  actionFinding: (count: number) => string;
  allOnTrackFinding: (activeCount: number) => string;
  idleFinding: string;
  fileNewBtn: string;
  trackByIdBtn: string;
  signInBtn: string;
  aadhaarLabel: string;
  mobileLabel: string;
  districtSuffix: string;
  guestScopeHint: string;
  kpiTotalLabel: string;
  kpiTotalSub: string;
  kpiActiveLabel: string;
  kpiActiveSub: string;
  kpiNeedsActionLabel: string;
  kpiNeedsActionSub: string;
  kpiClosedLabel: string;
  kpiClosedSub: string;
  tabs: {
    all: string;
    active: string;
    needsAction: string;
    closed: string;
  };
  searchPlaceholder: string;
  emptyTitle: string;
  emptyDesc: string;
  emptyAction: string;
  colTicket: string;
  colCategory: string;
  colDepartment: string;
  colSla: string;
  colStatus: string;
  inspectPromptTitle: string;
  inspectPromptDesc: string;
  inspectActionBtn: string;
  protectedTag: string;
  filedOriginSession: string;
  filedOriginSample: string;
  assignedDeptLabel: string;
  assignedOfficerLabel: string;
  locationLabel: string;
  stepsTitle: string;
  steps: [string, string, string, string];
  confirmResolvedBtn: string;
  reopenBtn: string;
  reopenPlaceholder: string;
  reopenSubmitBtn: string;
  reopenCancelBtn: string;
  reopenHint: string;
  ratingPrompt: string;
  ratingSaved: string;
  openFullTracker: string;
  closeInspector: string;
  daysLeftLabel: (days: number) => string;
  dueTodayLabel: string;
  overdueLabel: (days: number) => string;
  completedLabel: string;
  helplineNote: string;
}

export const CITIZEN_DASHBOARD_STRINGS: Record<Language, CitizenDashboardStrings> = {
  en: {
    pageTitle: 'Citizen Dashboard',
    headingDefault: 'My Grievance Desk',
    headingWithUser: (name) => `${name} • Grievance Desk`,
    actionFinding: (count) =>
      `${count} resolved ${count === 1 ? 'grievance awaits' : 'grievances await'} your closure confirmation.`,
    allOnTrackFinding: (activeCount) =>
      `${activeCount} active ${activeCount === 1 ? 'grievance is' : 'grievances are'} progressing under department SLA.`,
    idleFinding: 'All listed grievances have been resolved and closed.',
    fileNewBtn: 'File a Grievance',
    trackByIdBtn: 'Track by Ticket ID',
    signInBtn: 'Citizen Sign In',
    aadhaarLabel: 'Aadhaar',
    mobileLabel: 'Mobile',
    districtSuffix: 'Nanded District',
    guestScopeHint: 'Showing your browser-filed grievances & Nanded civic preview records.',
    kpiTotalLabel: 'Total Grievances',
    kpiTotalSub: 'In your workspace',
    kpiActiveLabel: 'Active in Progress',
    kpiActiveSub: 'Assigned to field units',
    kpiNeedsActionLabel: 'Awaiting Confirmation',
    kpiNeedsActionSub: 'Confirm or reopen',
    kpiClosedLabel: 'Closed & Verified',
    kpiClosedSub: 'Citizen confirmed',
    tabs: {
      all: 'All',
      active: 'Active',
      needsAction: 'Needs Action',
      closed: 'Closed',
    },
    searchPlaceholder: 'Search ticket, issue, or area',
    emptyTitle: 'No grievances match this view',
    emptyDesc: 'Try switching filters or file a new civic grievance with guided intake.',
    emptyAction: 'Clear Filters',
    colTicket: 'Ticket',
    colCategory: 'Issue & Locality',
    colDepartment: 'Department',
    colSla: 'SLA',
    colStatus: 'Status',
    inspectPromptTitle: 'No grievance selected',
    inspectPromptDesc:
      'Select any row on the left to inspect department progress, SLA countdown, and closure actions.',
    inspectActionBtn: 'Inspect Action Item',
    protectedTag: 'Identity Protected',
    filedOriginSession: 'Filed by You',
    filedOriginSample: 'Civic Record',
    assignedDeptLabel: 'Assigned Department',
    assignedOfficerLabel: 'Duty Unit',
    locationLabel: 'Ward / Locality',
    stepsTitle: 'Resolution Progress',
    steps: ['Filed', 'Routed', 'Field Action', 'Closed'],
    confirmResolvedBtn: 'Confirm Resolved & Close',
    reopenBtn: 'Reopen Grievance',
    reopenPlaceholder: 'Explain why this issue needs follow-up...',
    reopenSubmitBtn: 'Submit Reopen',
    reopenCancelBtn: 'Cancel',
    reopenHint: 'Reopen and closure confirmation become available once marked Resolved.',
    ratingPrompt: 'Quick Satisfaction Score (1–10)',
    ratingSaved: 'Citizen rating recorded.',
    openFullTracker: 'Open Full Timeline',
    closeInspector: 'Clear selection',
    daysLeftLabel: (days) => `${days}d left`,
    dueTodayLabel: 'Due today',
    overdueLabel: (days) => `${days}d overdue`,
    completedLabel: 'Completed',
    helplineNote: '24×7 Civic Helpdesk: 1800-XXX-0244',
  },
  hi: {
    pageTitle: 'नागरिक डैशबोर्ड',
    headingDefault: 'मेरा शिकायत डेस्क',
    headingWithUser: (name) => `${name} • शिकायत डेस्क`,
    actionFinding: (count) =>
      `${count} निवारित ${count === 1 ? 'शिकायत आपकी पुष्टि की प्रतीक्षा में है' : 'शिकायतें आपकी पुष्टि की प्रतीक्षा में हैं'}।`,
    allOnTrackFinding: (activeCount) =>
      `${activeCount} सक्रिय ${activeCount === 1 ? 'शिकायत' : 'शिकायतें'} विभागीय SLA के अंतर्गत प्रगति पर हैं।`,
    idleFinding: 'सभी सूचीबद्ध शिकायतें निवारित और बंद हो चुकी हैं।',
    fileNewBtn: 'नई शिकायत दर्ज करें',
    trackByIdBtn: 'ID से ट्रैक करें',
    signInBtn: 'नागरिक लॉगिन',
    aadhaarLabel: 'आधार',
    mobileLabel: 'मोबाइल',
    districtSuffix: 'नांदेड़ जिला',
    guestScopeHint: 'इस ब्राउज़र में दर्ज आपकी शिकायतें और नांदेड नागरिक रिकॉर्ड दिखाए जा रहे हैं।',
    kpiTotalLabel: 'कुल शिकायतें',
    kpiTotalSub: 'आपके डेस्क में',
    kpiActiveLabel: 'प्रगति पर',
    kpiActiveSub: 'विभागीय कार्रवाई जारी',
    kpiNeedsActionLabel: 'पुष्टि अपेक्षित',
    kpiNeedsActionSub: 'पुष्टि करें या पुनः खोलें',
    kpiClosedLabel: 'बंद व सत्यापित',
    kpiClosedSub: 'नागरिक द्वारा पुष्ट',
    tabs: {
      all: 'सभी',
      active: 'सक्रिय',
      needsAction: 'कार्रवाई अपेक्षित',
      closed: 'बंद',
    },
    searchPlaceholder: 'टिकट ID, श्रेणी या क्षेत्र खोजें',
    emptyTitle: 'इस फ़िल्टर में कोई शिकायत नहीं मिली',
    emptyDesc: 'फ़िल्टर बदलें या गाइडेड फ़ॉर्म से नई शिकायत दर्ज करें।',
    emptyAction: 'फ़िल्टर हटाएँ',
    colTicket: 'टिकट',
    colCategory: 'समस्या व क्षेत्र',
    colDepartment: 'विभाग',
    colSla: 'SLA',
    colStatus: 'स्थिति',
    inspectPromptTitle: 'कोई शिकायत चयनित नहीं',
    inspectPromptDesc:
      'विभागीय प्रगति, SLA शेष समय और समाधान पुष्टि देखने के लिए बाईं सूची से किसी शिकायत का चयन करें।',
    inspectActionBtn: 'लंबित पुष्टि देखें',
    protectedTag: 'पहचान सुरक्षित',
    filedOriginSession: 'आपके द्वारा दर्ज',
    filedOriginSample: 'नागरिक रिकॉर्ड',
    assignedDeptLabel: 'नियुक्त विभाग',
    assignedOfficerLabel: 'कार्य इकाई',
    locationLabel: 'वार्ड / क्षेत्र',
    stepsTitle: 'समाधान चरण',
    steps: ['दर्ज', 'आवंटित', 'कार्रवाई', 'बंद'],
    confirmResolvedBtn: 'समाधान की पुष्टि करें',
    reopenBtn: 'शिकायत पुनः खोलें',
    reopenPlaceholder: 'कृपया पुनः खोलने का कारण लिखें...',
    reopenSubmitBtn: 'पुनः खोलें',
    reopenCancelBtn: 'रद्द करें',
    reopenHint: 'स्थिति "Resolved" होने पर पुष्टि और पुनः खोलने के विकल्प सक्रिय होते हैं।',
    ratingPrompt: 'त्वरित संतुष्टि रेटिंग (1–10)',
    ratingSaved: 'रेटिंग दर्ज की गई।',
    openFullTracker: 'पूर्ण टाइमलाइन खोलें',
    closeInspector: 'चयन हटाएँ',
    daysLeftLabel: (days) => `${days} दिन शेष`,
    dueTodayLabel: 'आज अंतिम दिन',
    overdueLabel: (days) => `${days} दिन विलंबित`,
    completedLabel: 'पूर्ण',
    helplineNote: '24×7 नागरिक हेल्पडेस्क: 1800-XXX-0244',
  },
  mr: {
    pageTitle: 'नागरिक डॅशबोर्ड',
    headingDefault: 'माझा तक्रार कक्ष',
    headingWithUser: (name) => `${name} • तक्रार कक्ष`,
    actionFinding: (count) =>
      `${count} निकाली निघालेल्या ${count === 1 ? 'तक्रारीवर तुमची खात्री प्रतीक्षेत आहे' : 'तक्रारींवर तुमची खात्री प्रतीक्षेत आहे'}.`,
    allOnTrackFinding: (activeCount) =>
      `${activeCount} सक्रिय ${activeCount === 1 ? 'तक्रार' : 'तक्रारी'} विभागीय SLA अंतर्गत प्रगतीपथावर आहेत.`,
    idleFinding: 'सर्व यादीतील तक्रारी निकाली निघून बंद झाल्या आहेत.',
    fileNewBtn: 'नवीन तक्रार नोंदवा',
    trackByIdBtn: 'ID ने तपासा',
    signInBtn: 'नागरिक लॉगिन',
    aadhaarLabel: 'आधार',
    mobileLabel: 'मोबाईल',
    districtSuffix: 'नांदेड जिल्हा',
    guestScopeHint: 'या ब्राउझरमध्ये नोंदवलेल्या तुमच्या तक्रारी आणि नांदेड नागरी नोंदी दर्शवत आहे.',
    kpiTotalLabel: 'एकूण तक्रारी',
    kpiTotalSub: 'तुमच्या कक्षात',
    kpiActiveLabel: 'प्रगतीपथावर',
    kpiActiveSub: 'विभागीय कार्यवाही सुरू',
    kpiNeedsActionLabel: 'खात्री प्रतीक्षेत',
    kpiNeedsActionSub: 'निराकरण पुष्टी किंवा पुन्हा उघडा',
    kpiClosedLabel: 'बंद व सत्यापित',
    kpiClosedSub: 'नागरिक खात्री पूर्ण',
    tabs: {
      all: 'सर्व',
      active: 'सक्रिय',
      needsAction: 'कारवाई अपेक्षित',
      closed: 'बंद',
    },
    searchPlaceholder: 'तिकीट ID, श्रेणी किंवा परिसर शोधा',
    emptyTitle: 'या फिल्टरमध्ये तक्रार आढळली नाही',
    emptyDesc: 'फिल्टर बदला किंवा नवीन नागरी तक्रार नोंदवा.',
    emptyAction: 'फिल्टर काढा',
    colTicket: 'तिकीट',
    colCategory: 'समस्या व परिसर',
    colDepartment: 'विभाग',
    colSla: 'SLA',
    colStatus: 'स्थिती',
    inspectPromptTitle: 'कोणतीही तक्रार निवडलेली नाही',
    inspectPromptDesc:
      'विभागीय प्रगती, SLA मुदत आणि निराकरण खात्री पाहण्यासाठी डावीकडील यादीतून तक्रार निवडा.',
    inspectActionBtn: 'प्रलंबित खात्री पहा',
    protectedTag: 'ओळख गोपनीय',
    filedOriginSession: 'तुम्ही नोंदवलेली',
    filedOriginSample: 'नागरी नोंद',
    assignedDeptLabel: 'नियुक्त विभाग',
    assignedOfficerLabel: 'कार्य विभाग',
    locationLabel: 'प्रभाग / परिसर',
    stepsTitle: 'निराकरण टप्पे',
    steps: ['नोंदवली', 'नियुक्त', 'कार्यवाही', 'बंद'],
    confirmResolvedBtn: 'निराकरण मान्य करून बंद करा',
    reopenBtn: 'तक्रार पुन्हा उघडा',
    reopenPlaceholder: 'ही तक्रार पुन्हा का उघडायची आहे ते लिहा...',
    reopenSubmitBtn: 'पुन्हा उघडा',
    reopenCancelBtn: 'रद्द करा',
    reopenHint: 'स्थिती "Resolved" झाल्यावर निराकरण पुष्टी व पुन्हा उघडण्याचे पर्याय उपलब्ध होतात.',
    ratingPrompt: 'त्वरित समाधान गुण (1–10)',
    ratingSaved: 'तुमची रेटिंग नोंदवली गेली.',
    openFullTracker: 'संपूर्ण टाइमलाइन पहा',
    closeInspector: 'निवड काढा',
    daysLeftLabel: (days) => `${days} दि. बाकी`,
    dueTodayLabel: 'आज अंतिम दिवस',
    overdueLabel: (days) => `${days} दि. विलंब`,
    completedLabel: 'पूर्ण',
    helplineNote: '२४×७ नागरी हेल्पडेस्क: 1800-XXX-0244',
  },
};
