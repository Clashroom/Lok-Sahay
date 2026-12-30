import type { Language } from '../../context/AppContext';
import type { CaseStatus, CaseTimelineEvent, HistoryCaseRow, PriorityLevel } from '../../types/domain';
import { addDaysToIso, diffDaysFromToday } from '../../services/demoClock';

export interface TrackerExtendedStrings {
  trackerHeading: string;
  searchInputLabel: string;
  loadingText: string;
  summaryHeading: string;
  assignedUnitHeading: string;
  grievantInfoHeading: string;
  toggleSidebarShow: string;
  toggleSidebarHide: string;
  sensitivityLabel: string;
  sensitivityProtected: string;
  sensitivityStandard: string;
  statusLabel: string;
  priorityLabel: string;
  expectedDateLabel: string;
  yourGrievanceIsLabel: string;
  lastUpdatedLabel: string;
  resolutionStatusTitle: string;
  reopenTicketBtn: string;
  confirmResolvedBtn: string;
  cancelReopenBtn: string;
  submitReopenBtn: string;
  reopenReasonPlaceholder: string;
  reopenEligibilityHint: string;
  contactUsLink: string;
  statsIdLabel: string;
  statsElapsedLabel: string;
  statsRemainingLabel: string;
  statsUpdatesLabel: string;
  statsProgressLabel: string;
  daysUnit: string;
  overdueLabel: string;
  dueTodayLabel: string;
  demoSlaTag: string;
  demoSlaHint: string;
  unitAuthorityLabel: string;
  unitOfficerLabel: string;
  unitContactLabel: string;
  unitDemoChannelNote: string;
  grievantNameLabel: string;
  grievantProtectedName: string;
  grievantDefaultName: string;
  grievantLocationLabel: string;
  grievantOriginSession: string;
  grievantOriginSeed: string;
  protectedNoticeTitle: string;
  protectedNoticeDesc: string;
  protectedLocationHidden: string;
  clusterNotice: (otherCount: number) => string;
  feedbackHeading: string;
  feedbackSliderLabel: string;
  feedbackSubmitBtn: string;
  feedbackSubmittingBtn: string;
  feedbackCommentPlaceholder: string;
  feedbackCommentLabel: string;
  feedbackLockedTitle: string;
  feedbackLockedDesc: string;
  feedbackSuccessMsg: string;
  feedbackErrorMsg: string;
  feedbackRecordedTitle: string;
  feedbackRatingLabels: [string, string, string, string];
  timelineHeading: string;
  timelineDateColLabel: string;
  timelineDetailColLabel: string;
  timelineEmptyMsg: string;
  submittedStatus: string;
  portalNotificationNote: string;
  stepReceivedTitle: string;
  stepReceivedDetail: string;
  stepAssignedTitle: string;
  stepAssignedDetail: (dept: string, role: string) => string;
  stepInProgressTitle: string;
  stepInProgressDetail: string;
  stepResolvedTitle: string;
  stepResolvedDetailFallback: string;
  stepPendingClosureTitle: string;
  stepPendingClosureDetail: string;
  stepAwaitingCitizenTitle: string;
  stepAwaitingCitizenDetail: string;
  stepClosedTitle: string;
  stepReopenedTitle: string;
  reportBtn: string;
  reportModalTitle: string;
  reportModalBody: string;
  reportReasonLabel: string;
  reportReasonPlaceholder: string;
  reportCancelBtn: string;
  reportConfirmBtn: string;
  reportTimerHint: (seconds: number) => string;
  reopenModalTitle: string;
  reopenModalBody: string;
  reopenReasonLabel: string;
  reopenConfirmBtn: string;
}

export const TRACKER_STRINGS: Record<Language, TrackerExtendedStrings> = {
  en: {
    trackerHeading: 'Grievance Tracker',
    searchInputLabel: 'Enter the Grievance Tracking Number',
    loadingText: 'Fetching live grievance record...',
    summaryHeading: 'Grievance Summary',
    assignedUnitHeading: 'Assigned Unit',
    grievantInfoHeading: 'Grievant Info',
    toggleSidebarShow: 'Show Grievance Details',
    toggleSidebarHide: 'Hide Grievance Details',
    sensitivityLabel: 'Sensitivity',
    sensitivityProtected: 'Protected / Sensitive',
    sensitivityStandard: 'Standard Public',
    statusLabel: 'Status',
    priorityLabel: 'Priority',
    expectedDateLabel: 'Expected Date',
    yourGrievanceIsLabel: 'Your Grievance is',
    lastUpdatedLabel: 'Last Updated',
    resolutionStatusTitle: 'Resolution Status',
    reopenTicketBtn: 'Reopen Ticket',
    confirmResolvedBtn: 'Confirm Resolved',
    cancelReopenBtn: 'Cancel',
    submitReopenBtn: 'Confirm & Reopen',
    reopenReasonPlaceholder: 'Briefly state why the issue needs further action...',
    reopenEligibilityHint: 'Reopen unlocks once marked Resolved.',
    contactUsLink: 'Contact Us',
    statsIdLabel: 'Grievance ID',
    statsElapsedLabel: 'Days Elapsed',
    statsRemainingLabel: 'SLA Remaining',
    statsUpdatesLabel: 'Timeline Updates',
    statsProgressLabel: 'Progress',
    daysUnit: 'd',
    overdueLabel: 'Overdue by',
    dueTodayLabel: 'Due today',
    demoSlaTag: 'Policy SLA',
    demoSlaHint: 'Estimated resolution window derived from category SLA days and submission date.',
    unitAuthorityLabel: 'Department / Authority',
    unitOfficerLabel: 'Assigned Officer / Unit',
    unitContactLabel: 'Unit Contact Channel',
    unitDemoChannelNote: 'Portal routing desk',
    grievantNameLabel: 'Citizen Name',
    grievantProtectedName: 'Shielded (Protected Filing)',
    grievantDefaultName: 'Verified Portal Citizen',
    grievantLocationLabel: 'Ward & Locality',
    grievantOriginSession: 'Citizen session submission',
    grievantOriginSeed: 'Official portal record',
    protectedNoticeTitle: 'Protected Filing (Identity Hidden)',
    protectedNoticeDesc:
      'Opened via tracking code only. Citizen identity and private landmarks remain shielded.',
    protectedLocationHidden: 'Specific landmark protected for privacy',
    clusterNotice: (otherCount) =>
      `Linked with ${otherCount} other ${otherCount === 1 ? 'report' : 'reports'} in this area.`,
    feedbackHeading: 'Feedback',
    feedbackSliderLabel: 'Review Slider (1–10)',
    feedbackSubmitBtn: 'Submit Feedback',
    feedbackSubmittingBtn: 'Submitting...',
    feedbackCommentPlaceholder: 'Optional notes on resolution quality or response time...',
    feedbackCommentLabel: 'Feedback Note (Optional)',
    feedbackLockedTitle: 'Feedback Unlocks Upon Resolution',
    feedbackLockedDesc:
      'Once the assigned unit resolves this grievance, you can rate your experience from 1 to 10 here.',
    feedbackSuccessMsg: 'Thank you. Your feedback rating has been recorded in the portal log.',
    feedbackErrorMsg: 'Unable to submit feedback right now. Verify grievance status and retry.',
    feedbackRecordedTitle: 'Citizen Satisfaction Recorded',
    feedbackRatingLabels: ['Needs Escalation', 'Fair', 'Satisfactory', 'Excellent Service'],
    timelineHeading: 'Tracking History',
    timelineDateColLabel: 'Date and Time',
    timelineDetailColLabel: 'Status Heading & Supporting Detail',
    timelineEmptyMsg: 'No timeline activity recorded yet for this grievance.',
    submittedStatus: 'Submitted',
    portalNotificationNote: 'Update sent through the portal',
    stepReceivedTitle: 'Grievance Submitted',
    stepReceivedDetail: 'Logged in Lok Sahay citizen portal and queued for automated intake verification.',
    stepAssignedTitle: 'Assigned to Department',
    stepAssignedDetail: (dept, role) => `Routed to ${dept} • Assigned Unit: ${role}`,
    stepInProgressTitle: 'Officer Reviewing Grievance',
    stepInProgressDetail: 'Assigned unit is reviewing site evidence and executing field redressal.',
    stepResolvedTitle: 'Action Taken / Grievance Resolved',
    stepResolvedDetailFallback: 'Assigned department marked field redressal complete.',
    stepPendingClosureTitle: 'Citizen Confirmation & Feedback',
    stepPendingClosureDetail:
      'Pending field completion • Confirmation & feedback open after department marks Resolved.',
    stepAwaitingCitizenTitle: 'Awaiting Citizen Confirmation',
    stepAwaitingCitizenDetail:
      'Review field resolution and confirm closure or reopen the ticket if work is incomplete.',
    stepClosedTitle: 'Closed by Citizen Confirmation',
    stepReopenedTitle: 'Reopened for further review',
    reportBtn: 'Report',
    reportModalTitle: 'Report to Admin & Reopen Grievance?',
    reportModalBody:
      'This grievance was already reopened earlier and still does not meet your expectations. Do you want to report this grievance to the District Admin for review and reopen it?',
    reportReasonLabel: 'Reason for reporting',
    reportReasonPlaceholder: 'Explain why the resolution is still unsatisfactory...',
    reportCancelBtn: 'Cancel',
    reportConfirmBtn: 'Report',
    reportTimerHint: (s) => `Please wait ${s}s before confirming to report this grievance to Admin.`,
    reopenModalTitle: 'Reopen Grievance?',
    reopenModalBody:
      'Are you unsatisfied with the resolution? Reopening this grievance sends it back to the department for further action and review.',
    reopenReasonLabel: 'Reason for reopening',
    reopenConfirmBtn: 'Reopen',
  },
  hi: {
    trackerHeading: 'शिकायत ट्रैकर',
    searchInputLabel: 'शिकायत ट्रैकिंग नंबर दर्ज करें',
    loadingText: 'शिकायत विवरण लोड हो रहा है...',
    summaryHeading: 'शिकायत सारांश',
    assignedUnitHeading: 'नामित इकाई',
    grievantInfoHeading: 'शिकायतकर्ता जानकारी',
    toggleSidebarShow: 'शिकायत विवरण दिखाएं',
    toggleSidebarHide: 'शिकायत विवरण छिपाएं',
    sensitivityLabel: 'संवेदनशीलता',
    sensitivityProtected: 'संरक्षित / संवेदनशील',
    sensitivityStandard: 'सामान्य सार्वजनिक',
    statusLabel: 'स्थिति',
    priorityLabel: 'प्राथमिकता',
    expectedDateLabel: 'अपेक्षित तिथि',
    yourGrievanceIsLabel: 'आपकी शिकायत की स्थिति',
    lastUpdatedLabel: 'अंतिम अद्यतन',
    resolutionStatusTitle: 'निवारण स्थिति',
    reopenTicketBtn: 'टिकट पुनः खोलें',
    confirmResolvedBtn: 'समाधान की पुष्टि करें',
    cancelReopenBtn: 'रद्द करें',
    submitReopenBtn: 'पुनः खोलें',
    reopenReasonPlaceholder: 'संक्षेप में बताएं कि आगे की कार्रवाई क्यों आवश्यक है...',
    reopenEligibilityHint: 'समाधान चिह्नित होने के बाद पुनः खोलने का विकल्प उपलब्ध होगा।',
    contactUsLink: 'संपर्क करें',
    statsIdLabel: 'शिकायत आईडी',
    statsElapsedLabel: 'बीते दिन',
    statsRemainingLabel: 'शेष SLA समय',
    statsUpdatesLabel: 'कुल अपडेट',
    statsProgressLabel: 'प्रगति',
    daysUnit: 'दिन',
    overdueLabel: 'अतिदेय:',
    dueTodayLabel: 'आज नियत',
    demoSlaTag: 'SLA',
    demoSlaHint: 'श्रेणी SLA दिनों और दर्ज तिथि पर आधारित अनुमानित निवारण समय।',
    unitAuthorityLabel: 'विभाग / प्राधिकरण',
    unitOfficerLabel: 'नामित अधिकारी / इकाई',
    unitContactLabel: 'इकाई संपर्क माध्यम',
    unitDemoChannelNote: 'पोर्टल रूटिंग डेस्क',
    grievantNameLabel: 'नागरिक का नाम',
    grievantProtectedName: 'गोपनीय (संरक्षित शिकायत)',
    grievantDefaultName: 'पंजीकृत नागरिक',
    grievantLocationLabel: 'वार्ड व क्षेत्र',
    grievantOriginSession: 'नागरिक सत्र सबमिशन',
    grievantOriginSeed: 'आधिकारिक पोर्टल रिकॉर्ड',
    protectedNoticeTitle: 'संरक्षित शिकायत (पहचान गोपनीय)',
    protectedNoticeDesc: 'केवल ट्रैकिंग कोड से खोली गई। पहचान और निजी स्थल सुरक्षित हैं।',
    protectedLocationHidden: 'गोपनीयता हेतु सटीक स्थान छिपाया गया है',
    clusterNotice: (otherCount) => `इसी क्षेत्र में ${otherCount} अन्य शिकायतों से संबद्ध।`,
    feedbackHeading: 'प्रतिक्रिया (Feedback)',
    feedbackSliderLabel: 'समीक्षा स्लाइडर (1–10)',
    feedbackSubmitBtn: 'प्रतिक्रिया सबमिट करें',
    feedbackSubmittingBtn: 'सबमिट हो रहा है...',
    feedbackCommentPlaceholder: 'समाधान की गुणवत्ता या समय पर वैकल्पिक टिप्पणी...',
    feedbackCommentLabel: 'प्रतिक्रिया टिप्पणी (वैकल्पिक)',
    feedbackLockedTitle: 'समाधान के बाद प्रतिक्रिया खुलेगी',
    feedbackLockedDesc: 'अधिकारी द्वारा शिकायत Resolved चिह्नित करने के बाद आप 1–10 रेटिंग दे सकते हैं।',
    feedbackSuccessMsg: 'धन्यवाद। आपकी प्रतिक्रिया पोर्टल लॉग में दर्ज कर ली गई है।',
    feedbackErrorMsg: 'प्रतिक्रिया दर्ज करने में समस्या आई। कृपया स्थिति जांच कर पुनः प्रयास करें।',
    feedbackRecordedTitle: 'नागरिक संतुष्टि रेटिंग दर्ज',
    feedbackRatingLabels: ['उच्च जांच आवश्यक', 'सामान्य', 'संतोषजनक', 'उत्कृष्ट सेवा'],
    timelineHeading: 'ट्रॅकिंग इतिहास',
    timelineDateColLabel: 'दिनांक एवं समय',
    timelineDetailColLabel: 'स्थिति शीर्षक एवं विवरण',
    timelineEmptyMsg: 'इस शिकायत के लिए अभी कोई टाइमलाइन अपडेट उपलब्ध नहीं है।',
    submittedStatus: 'दर्ज',
    portalNotificationNote: 'पोर्टल के माध्यम से सूचना भेजी गई',
    stepReceivedTitle: 'शिकायत दर्ज की गई',
    stepReceivedDetail: 'लोक सहाय पोर्टल पर पंजीकृत और वर्गीकरण हेतु अग्रेषित।',
    stepAssignedTitle: 'विभाग को आवंटित',
    stepAssignedDetail: (dept, role) => `${dept} को भेजा गया • इकाई: ${role}`,
    stepInProgressTitle: 'अधिकारी द्वारा समीक्षा',
    stepInProgressDetail: 'नामित दल स्थल निरीक्षण एवं निवारण कार्य कर रहा है।',
    stepResolvedTitle: 'कार्रवाई पूर्ण / शिकायत हल',
    stepResolvedDetailFallback: 'विभाग ने क्षेत्रीय कार्य पूर्ण होने की सूचना दर्ज की है।',
    stepPendingClosureTitle: 'नागरिक पुष्टि एवं प्रतिक्रिया',
    stepPendingClosureDetail: 'विभागीय कार्य पूर्ण होने पर नागरिक पुष्टि और प्रतिक्रिया सक्रिय होगी।',
    stepAwaitingCitizenTitle: 'नागरिक पुष्टि की प्रतीक्षा',
    stepAwaitingCitizenDetail: 'कृपया समाधान की पुष्टि करें या अपूर्ण कार्य पर टिकट पुनः खोलें।',
    stepClosedTitle: 'नागरिक पुष्टि द्वारा बंद',
    stepReopenedTitle: 'पुनः खोली गई एवं संबंधित अधिकारी को अग्रेषित',
    reportBtn: 'रिपोर्ट करें',
    reportModalTitle: 'क्या आप व्यवस्थापक (Admin) को रिपोर्ट करके शिकायत फिर से खोलना चाहते हैं?',
    reportModalBody:
      'यह शिकायत पहले ही पुनः खोली जा चुकी है और समाधान अभी भी संतोषजनक नहीं है। क्या आप समीक्षा के लिए इसे जिला व्यवस्थापक को रिपोर्ट कर पुनः खोलना चाहते हैं?',
    reportReasonLabel: 'रिपोर्ट करने का कारण',
    reportReasonPlaceholder: 'बताएँ कि समाधान अभी भी असंतोषजनक क्यों है...',
    reportCancelBtn: 'रद्द करें',
    reportConfirmBtn: 'रिपोर्ट करें',
    reportTimerHint: (s) => `व्यवस्थापक को रिपोर्ट करने से पहले कृपया ${s} सेकंड प्रतीक्षा करें।`,
    reopenModalTitle: 'शिकायत पुनः खोलें?',
    reopenModalBody:
      'क्या आप समाधान से असंतुष्ट हैं? इस शिकायत को पुनः खोलने से यह आगे की कार्रवाई और समीक्षा के लिए विभाग को वापस भेजी जाएगी।',
    reopenReasonLabel: 'पुनः खोलने का कारण',
    reopenConfirmBtn: 'पुनः खोलें',
  },
  mr: {
    trackerHeading: 'तक्रार ट्रॅकर',
    searchInputLabel: 'तक्रार ट्रॅकिंग क्रमांक टाका',
    loadingText: 'तक्रारीचा तपशील लोड होत आहे...',
    summaryHeading: 'तक्रारीचा सारांश',
    assignedUnitHeading: 'नियुक्त विभाग',
    grievantInfoHeading: 'तक्रारदाराची माहिती',
    toggleSidebarShow: 'तक्रारीचा तपशील पहा',
    toggleSidebarHide: 'तक्रारीचा तपशील लपवा',
    sensitivityLabel: 'संवेदनशीलता',
    sensitivityProtected: 'संरक्षित / संवेदनशील',
    sensitivityStandard: 'सामान्य सार्वजनिक',
    statusLabel: 'स्थिती',
    priorityLabel: 'प्राधान्य',
    expectedDateLabel: 'अपेक्षित दिनांक',
    yourGrievanceIsLabel: 'तुमची तक्रार सद्यस्थिती',
    lastUpdatedLabel: 'शेवटचे अद्यतन',
    resolutionStatusTitle: 'निवारण स्थिती',
    reopenTicketBtn: 'तिकीट पुन्हा उघडा',
    confirmResolvedBtn: 'निवारण निश्चित करा',
    cancelReopenBtn: 'रद्द करा',
    submitReopenBtn: 'पुन्हा उघडा',
    reopenReasonPlaceholder: 'पुढील कार्यवाही का आवश्यक आहे ते थोडक्यात लिहा...',
    reopenEligibilityHint: 'निवारण पूर्ण झाल्यावर पुन्हा उघडण्याचा पर्याय सुरू होईल.',
    contactUsLink: 'संपर्क साधा',
    statsIdLabel: 'तक्रार आयडी',
    statsElapsedLabel: 'झालेले दिवस',
    statsRemainingLabel: 'उर्वरित SLA',
    statsUpdatesLabel: 'एकूण टप्पे',
    statsProgressLabel: 'प्रगती',
    daysUnit: 'दिवस',
    overdueLabel: 'मुदत उलटली:',
    dueTodayLabel: 'आज अंतिम दिनांक',
    demoSlaTag: 'SLA',
    demoSlaHint: 'श्रेणी SLA दिवस व नोंदणी दिनांकावर आधारित अंदाजे निवारण मुदत.',
    unitAuthorityLabel: 'विभाग / प्राधिकरण',
    unitOfficerLabel: 'नियुक्त अधिकारी / कक्ष',
    unitContactLabel: 'विभाग संपर्क माध्यम',
    unitDemoChannelNote: 'पोर्टल रूटिंग कक्ष',
    grievantNameLabel: 'नागरिकाचे नाव',
    grievantProtectedName: 'गोपनीय (संरक्षित तक्रार)',
    grievantDefaultName: 'नोंदणीकृत नागरिक',
    grievantLocationLabel: 'प्रभाग व परिसर',
    grievantOriginSession: 'नागरिक सत्र नोंदणी',
    grievantOriginSeed: 'अधिकृत पोर्टल नोंद',
    protectedNoticeTitle: 'संरक्षित तक्रार (ओळख गोपनीय)',
    protectedNoticeDesc: 'केवळ ट्रॅकिंग कोडद्वारे उघडलेली. तक्रारदाराची ओळख सुरक्षित ठेवली आहे.',
    protectedLocationHidden: 'गोपनीयतेसाठी नेमके ठिकाण लपवले आहे',
    clusterNotice: (otherCount) => `याच परिसरातील इतर ${otherCount} तक्रारींशी जोडलेली.`,
    feedbackHeading: 'अभिप्राय (Feedback)',
    feedbackSliderLabel: 'समीक्षा स्लायडर (1–10)',
    feedbackSubmitBtn: 'अभिप्राय नोंदवा',
    feedbackSubmittingBtn: 'नोंदवत आहे...',
    feedbackCommentPlaceholder: 'निवारणाचा दर्जा किंवा वेळेबद्दल ऐच्छिक नोंद...',
    feedbackCommentLabel: 'अभिप्राय नोंद (ऐच्छिक)',
    feedbackLockedTitle: 'निवारण पूर्ण झाल्यावर अभिप्राय खुला होईल',
    feedbackLockedDesc: 'तक्रार Resolved झाल्यावर आपण १ ते १० दरम्यान रेटिंग देऊ शकता.',
    feedbackSuccessMsg: 'धन्यवाद. तुमचा अभिप्राय पोर्टलवर यशस्वीरित्या नोंदवला गेला.',
    feedbackErrorMsg: 'अभिप्राय नोंदवता आला नाही. तक्रार स्थिती तपासून पुन्हा प्रयत्न करा.',
    feedbackRecordedTitle: 'नागरिकांचा अभिप्राय नोंदवला',
    feedbackRatingLabels: ['त्वरित सुधारणा आवश्यक', 'साधारण', 'समाधानकारक', 'उत्कृष्ट सेवा'],
    timelineHeading: 'ट्रॅकिंग इतिहास',
    timelineDateColLabel: 'दिनांक व वेळ',
    timelineDetailColLabel: 'टप्पा शीर्षक व तपशील',
    timelineEmptyMsg: 'या तक्रारीसाठी अद्याप टप्पे नोंदवलेले नाहीत.',
    submittedStatus: 'दाखल',
    portalNotificationNote: 'पोर्टलद्वारे अद्यतन पाठवले गेले',
    stepReceivedTitle: 'तक्रार दाखल झाली',
    stepReceivedDetail: 'लोक सहाय पोर्टलवर नोंदवली व तपासणीसाठी पाठवली.',
    stepAssignedTitle: 'विभागाकडे नियुक्त',
    stepAssignedDetail: (dept, role) => `${dept} कडे सोपवले • पद: ${role}`,
    stepInProgressTitle: 'अधिकारी तपासणी सुरू',
    stepInProgressDetail: 'नियुक्त पथक प्रत्यक्ष तपासणी व निवारण काम करत आहे.',
    stepResolvedTitle: 'कार्यवाही पूर्ण / तक्रार सुटली',
    stepResolvedDetailFallback: 'विभागाने क्षेत्रीय काम पूर्ण झाल्याची नोंद केली आहे.',
    stepPendingClosureTitle: 'नागरिक पुष्टी व अभिप्राय',
    stepPendingClosureDetail: 'विभागीय काम पूर्ण झाल्यावर नागरिक पुष्टी व अभिप्राय सुरू होईल.',
    stepAwaitingCitizenTitle: 'नागरिक पुष्टीची प्रतीक्षा',
    stepAwaitingCitizenDetail: 'कृपया निवारणाची पुष्टी करा किंवा अपूर्ण कामासाठी तिकीट पुन्हा उघडा.',
    stepClosedTitle: 'नागरिकांच्या संमतीने बंद',
    stepReopenedTitle: 'पुन्हा सुरू व संबंधित अधिकाऱ्यांकडे वर्ग',
    reportBtn: 'तक्रार रिपोर्ट करा',
    reportModalTitle: 'व्यवस्थापकाकडे (Admin) रिपोर्ट करून तक्रार पुन्हा सुरू करायची का?',
    reportModalBody:
      'ही तक्रार यापूर्वीच पुन्हा उघडण्यात आली होती आणि निवारण अजूनही समाधानकारक नाही. तपासणीसाठी ती जिल्हा व्यवस्थापकाकडे रिपोर्ट करून पुन्हा सुरू करायची का?',
    reportReasonLabel: 'रिपोर्ट करण्याचे कारण',
    reportReasonPlaceholder: 'निवारण अजूनही असमाधानकारक का आहे ते लिहा...',
    reportCancelBtn: 'रद्द करा',
    reportConfirmBtn: 'रिपोर्ट करा',
    reportTimerHint: (s) => `व्यवस्थापकाकडे रिपोर्ट करण्यापूर्वी कृपया ${s} सेकंद थांबा.`,
    reopenModalTitle: 'तक्रार पुन्हा सुरू करायची का?',
    reopenModalBody:
      'तुम्ही निवारणाबद्दल असमाधानी आहात का? ही तक्रार पुन्हा सुरू केल्यास ती पुढील कार्यवाही व तपासणीसाठी विभागाकडे परत पाठवली जाईल.',
    reopenReasonLabel: 'पुन्हा सुरू करण्याचे कारण',
    reopenConfirmBtn: 'पुन्हा सुरू करा',
  },
};

export function getUrgencyBadgeClasses(priority: PriorityLevel): string {
  switch (priority) {
    case 'CRITICAL':
      return 'bg-rose-50 text-rose-900 border-rose-300';
    case 'HIGH':
      return 'bg-orange-50 text-[#9A3412] border-orange-300';
    case 'MEDIUM':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'LOW':
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300';
  }
}

export function priorityToUrgencyKey(priority: PriorityLevel): 'Low' | 'Medium' | 'High' | 'Critical' {
  switch (priority) {
    case 'CRITICAL':
      return 'Critical';
    case 'HIGH':
      return 'High';
    case 'MEDIUM':
      return 'Medium';
    case 'LOW':
    default:
      return 'Low';
  }
}

export function buildTrackerTimeline(
  record: HistoryCaseRow,
  deptName: string,
  roleName: string,
  extra: TrackerExtendedStrings
): CaseTimelineEvent[] {
  if (
    record.data_origin === 'CITIZEN_SESSION_SUBMISSION' &&
    record.timeline_events &&
    record.timeline_events.length > 0
  ) {
    return record.timeline_events.map((evt, idx) => ({
      ...evt,
      channelNote:
        evt.channelNote ??
        (idx === 0 || evt.status === 'completed' ? extra.portalNotificationNote : undefined),
    }));
  }

  const baseEvents: CaseTimelineEvent[] = [];
  const isPostAssign =
    record.status === 'In Progress' ||
    record.status === 'Resolved' ||
    record.status === 'Closed' ||
    record.status === 'Reopened';
  const isPostProgress =
    record.status === 'Resolved' ||
    record.status === 'Closed' ||
    record.status === 'Reopened';

  baseEvents.push({
    id: 'base-received',
    timestamp: record.submitted_at ?? record.submission_date,
    actor: 'Lok Sahay Portal',
    title: extra.stepReceivedTitle,
    detail: extra.stepReceivedDetail,
    status: 'completed',
    channelNote: extra.portalNotificationNote,
  });

  if (record.data_origin === 'PORTAL') {
    const events = [...baseEvents, ...(record.timeline_events ?? [])];
    if (!record.timeline_events?.length && record.status !== 'Received') {
      events.push({ id: 'current', timestamp: '', actor: deptName, title: record.status,
        detail: roleName, status: record.status === 'Closed' ? 'completed' : 'active' });
    } else if (record.status !== 'Closed') {
      events.push({ id: 'current', timestamp: '', actor: deptName, title: record.status,
        detail: record.status === 'Resolved' ? record.resolution_text : roleName, status: 'active' });
    }
    return events;
  }

  baseEvents.push({
    id: 'base-assigned',
    timestamp: record.submission_date,
    actor: deptName,
    title: extra.stepAssignedTitle,
    detail: extra.stepAssignedDetail(deptName, roleName),
    status: record.status === 'Submitted' || record.status === 'Received' ? 'active' : 'completed',
    channelNote:
      record.status === 'Submitted' || record.status === 'Received'
        ? undefined
        : extra.portalNotificationNote,
  });

  baseEvents.push({
    id: 'base-progress',
    timestamp: isPostProgress
      ? record.resolution_date ?? record.submission_date
      : record.submission_date,
    actor: roleName,
    title: extra.stepInProgressTitle,
    detail: extra.stepInProgressDetail,
    status: isPostProgress ? 'completed' : isPostAssign ? 'active' : 'pending',
  });

  if (record.status === 'Resolved') {
    baseEvents.push({
      id: 'base-resolved',
      timestamp: record.resolution_date ?? record.submission_date,
      actor: 'HUMAN_OFFICER',
      title: extra.stepResolvedTitle,
      detail: record.resolution_text || extra.stepResolvedDetailFallback,
      status: 'completed',
      channelNote: extra.portalNotificationNote,
    });
    baseEvents.push({
      id: 'base-awaiting-citizen',
      timestamp: record.resolution_date ?? record.submission_date,
      actor: 'Citizen Confirmation Gate',
      title: extra.stepAwaitingCitizenTitle,
      detail: extra.stepAwaitingCitizenDetail,
      status: 'active',
    });
  } else if (record.status === 'Closed') {
    baseEvents.push({
      id: 'base-resolved',
      timestamp: record.resolution_date ?? record.submission_date,
      actor: 'HUMAN_OFFICER',
      title: extra.stepResolvedTitle,
      detail: record.resolution_text || extra.stepResolvedDetailFallback,
      status: 'completed',
    });
    if (!record.timeline_events?.some((e) => e.id.startsWith('evt-closure'))) {
      baseEvents.push({
        id: 'base-closed',
        timestamp:
          record.closure_feedback?.timestamp ?? record.resolution_date ?? record.submission_date,
        actor: 'CITIZEN_CONFIRMED',
        title: extra.stepClosedTitle,
        detail: record.closure_feedback?.comment || extra.stepAwaitingCitizenDetail,
        status: 'completed',
        channelNote: extra.portalNotificationNote,
      });
    }
  } else if (record.status === 'Reopened') {
    if (!record.timeline_events?.some((e) => e.id.startsWith('evt-closure'))) {
      baseEvents.push({
        id: 'base-reopened',
        timestamp: record.closure_feedback?.timestamp ?? record.submission_date,
        actor: 'CITIZEN_CONFIRMED',
        title: extra.stepReopenedTitle,
        detail: record.closure_feedback?.comment || extra.stepInProgressDetail,
        status: 'active',
        channelNote: extra.portalNotificationNote,
      });
    }
  } else {
    baseEvents.push({
      id: 'base-pending-closure',
      timestamp: 'Pending',
      actor: 'Citizen Confirmation Gate',
      title: extra.stepPendingClosureTitle,
      detail: extra.stepPendingClosureDetail,
      status: 'pending',
    });
  }

  const extraEvents = (record.timeline_events ?? []).filter(
    (evt) => !baseEvents.some((base) => base.id === evt.id)
  );

  return [...baseEvents, ...extraEvents];
}

export interface TrackerCaseMetrics {
  dueDateIso: string;
  daysElapsed: number;
  daysRemaining: number;
  totalUpdates: number;
  completedUpdates: number;
  progressPercent: number | null;
  lastUpdatedRaw: string;
}

/**
 * Derives verifiable statistics directly from a grievance record and its timeline.
 */
export function computeTrackerCaseMetrics(
  record: HistoryCaseRow,
  timelineEvents: CaseTimelineEvent[]
): TrackerCaseMetrics {
  const dueDateIso = record.due_at?.slice(0, 10) ?? addDaysToIso(record.submission_date, record.sla_days);
  const daysElapsed = Math.max(0, diffDaysFromToday(record.submission_date));
  const daysRemaining = -diffDaysFromToday(dueDateIso);

  const totalUpdates = timelineEvents.length;
  const completedUpdates = timelineEvents.filter((e) => e.status === 'completed').length;
  const progressPercent =
    totalUpdates > 0 ? Math.round((completedUpdates / totalUpdates) * 100) : null;

  // Determine actual latest activity timestamp from timeline/closure/resolution/submission
  const datedEvents = [...timelineEvents]
    .reverse()
    .find((evt) => evt.timestamp && evt.timestamp !== 'Pending' && evt.timestamp !== 'Action Required');

  const lastUpdatedRaw =
    (record.data_origin === 'PORTAL' ? datedEvents?.timestamp : undefined) ??
    record.rating_feedback?.timestamp ??
    record.closure_feedback?.timestamp ??
    record.resolution_date ??
    datedEvents?.timestamp ??
    record.submission_date;

  return {
    dueDateIso,
    daysElapsed,
    daysRemaining,
    totalUpdates,
    completedUpdates,
    progressPercent,
    lastUpdatedRaw,
  };
}

export function getLocalizedStepText(
  step: CaseTimelineEvent,
  language: Language,
  field: 'title' | 'detail'
): string {
  if (field === 'title') {
    if (language === 'hi') return step.titleHi || step.title;
    if (language === 'mr') return step.titleMr || step.title;
    return step.title;
  }
  if (language === 'hi') return step.detailHi || step.detail;
  if (language === 'mr') return step.detailMr || step.detail;
  return step.detail;
}

export function formatRemainingText(
  status: CaseStatus,
  daysRemaining: number,
  extra: TrackerExtendedStrings
): string {
  if (status === 'Closed' || status === 'Resolved') {
    return status;
  }
  if (daysRemaining > 0) {
    return `${daysRemaining}${extra.daysUnit}`;
  }
  if (daysRemaining === 0) {
    return extra.dueTodayLabel;
  }
  return `${extra.overdueLabel} ${Math.abs(daysRemaining)}${extra.daysUnit}`;
}
