import type { SiteLanguage } from './siteConfig';

export interface OfficerLocaleCopy {
  layout: {
    consoleTitle: string;
    consoleSubtitle: string;
    adminConsoleSubtitle: string;
    operationsHeading: string;
    adminHeading: string;
    citizenPortal: string;
    logout: string;
    expandSidebar: string;
    collapseSidebar: string;
    nav: {
      dashboard: string;
      reviewQueue: string;
      incidents: string;
      alertsSla: string;
      actionNeeded: string;
      policyViewer: string;
      auditLog: string;
      evalTraces: string;
    };
  };
  dashboard: {
    title: string;
    subtitle: string;
    reviewQueueBtn: string;
    slaAlertsBtn: string;
    kpiOpenCases: string;
    kpiOfTotalSuffix: string;
    kpiHumanReview: string;
    kpiFilteredClear: string;
    kpiCompliantSuffix: string;
    kpiSlaAtRisk: string;
    kpiOnTargetSuffix: string;
    kpiIncidentClusters: string;
    kpiManageClusters: string;
    searchPlaceholder: string;
    searchAria: string;
    filtersBtn: string;
    triageFiltersTitle: string;
    resetAll: string;
    departmentLabel: string;
    allDepartments: string;
    priorityLabel: string;
    statusLabel: string;
    allOption: string;
    sensitiveOnlyLabel: string;
    demoScenariosBtn: string;
    showingPrefix: string;
    ofWord: string;
    grievancesWord: string;
    deptChipPrefix: string;
    priorityChipPrefix: string;
    statusChipPrefix: string;
    sensitiveChip: string;
    clearAll: string;
    talukaSuffix: string;
    columns: {
      ticketPolicy: string;
      categoryDept: string;
      location: string;
      priorityStatus: string;
      sla: string;
      action: string;
    };
    inspectBtn: string;
    emptyTitle: string;
    emptyDesc: string;
    emptyResetBtn: string;
    pagePrefix: string;
    prevBtn: string;
    nextBtn: string;
  };
  demoDialog: {
    title: string;
    subtitle: string;
    closeAria: string;
    routineLabel: string;
    routineTag: string;
    sensitiveLabel: string;
    sensitiveTag: string;
    duplicateLabel: string;
    duplicateTag: string;
    slaBreachLabel: string;
    slaBreachTag: string;
    resolvedLabel: string;
    resolvedTag: string;
  };
}

export const officerTranslations: Record<SiteLanguage, OfficerLocaleCopy> = {
  en: {
    layout: {
      consoleTitle: 'Lok Sahay Console',
      consoleSubtitle: 'Nanded District • Officer Operations Desk',
      adminConsoleSubtitle: 'Nanded District • Governance & Admin Desk',
      operationsHeading: 'Operations',
      adminHeading: 'Governance & Admin',
      citizenPortal: 'Citizen Portal',
      logout: 'Logout',
      expandSidebar: 'Expand navigation sidebar',
      collapseSidebar: 'Collapse navigation sidebar',
      nav: {
        dashboard: 'Dashboard',
        reviewQueue: 'Review Queue',
        incidents: 'Incidents',
        alertsSla: 'Alerts & SLA',
        actionNeeded: 'Action Needed',
        policyViewer: 'Policy Viewer',
        auditLog: 'Audit Log',
        evalTraces: 'Eval & Traces',
      },
    },
    dashboard: {
      title: 'Officer Operations Dashboard',
      subtitle: 'Municipal & District Grievance Triage • Nanded Civic Dataset',
      reviewQueueBtn: 'Review Queue',
      slaAlertsBtn: 'SLA Alerts',
      kpiOpenCases: 'Open Cases',
      kpiOfTotalSuffix: 'total',
      kpiHumanReview: 'Human Review',
      kpiFilteredClear: 'Filtered • Clear',
      kpiCompliantSuffix: 'compliant',
      kpiSlaAtRisk: 'SLA At-Risk',
      kpiOnTargetSuffix: 'on target',
      kpiIncidentClusters: 'Incident Clusters',
      kpiManageClusters: 'Manage clusters →',
      searchPlaceholder: 'Search ticket ID, locality, or keywords...',
      searchAria: 'Search Ticket, Locality, or Keywords',
      filtersBtn: 'Filters',
      triageFiltersTitle: 'Triage Filters',
      resetAll: 'Reset all',
      departmentLabel: 'Department',
      allDepartments: 'All Departments (20)',
      priorityLabel: 'Priority',
      statusLabel: 'Status',
      allOption: 'All',
      sensitiveOnlyLabel: 'Show only Sensitive / Protected cases',
      demoScenariosBtn: 'Workflow Scenarios',
      showingPrefix: 'Showing',
      ofWord: 'of',
      grievancesWord: 'grievances',
      deptChipPrefix: 'Dept',
      priorityChipPrefix: 'Priority',
      statusChipPrefix: 'Status',
      sensitiveChip: 'Sensitive / Protected only',
      clearAll: 'Clear all',
      talukaSuffix: 'Taluka',
      columns: {
        ticketPolicy: 'Ticket & Policy',
        categoryDept: 'Category & Department',
        location: 'Location',
        priorityStatus: 'Priority & Status',
        sla: 'SLA',
        action: 'Action',
      },
      inspectBtn: 'Inspect',
      emptyTitle: 'No matching grievances',
      emptyDesc:
        'Try clearing your search query or adjusting the department, priority, or status filters.',
      emptyResetBtn: 'Reset Filters',
      pagePrefix: 'Page',
      prevBtn: 'Previous',
      nextBtn: 'Next',
    },
    demoDialog: {
      title: 'Workflow Scenarios',
      subtitle: 'Jump directly to 5 curated synthetic grievance presets.',
      closeAria: 'Close scenarios dialog',
      routineLabel: 'Routine Municipal Grievance',
      routineTag: 'On Track',
      sensitiveLabel: 'Sensitive + Identity Protected',
      sensitiveTag: 'Human Review',
      duplicateLabel: 'Clustered Duplicate Incident',
      duplicateTag: 'Grouped',
      slaBreachLabel: 'SLA Deadline Breach',
      slaBreachTag: 'Breached',
      resolvedLabel: 'Citizen-Confirmable Resolved',
      resolvedTag: 'Awaiting Closure',
    },
  },
  hi: {
    layout: {
      consoleTitle: 'लोक सहाय कंसोल',
      consoleSubtitle: 'नांदेड जिला • अधिकारी संचालन डेस्क',
      adminConsoleSubtitle: 'नांदेड जिला • प्रशासन एवं शासन डेस्क',
      operationsHeading: 'संचालन',
      adminHeading: 'नीति एवं प्रशासन',
      citizenPortal: 'नागरिक पोर्टल',
      logout: 'लॉग आउट',
      expandSidebar: 'साइडबार खोलें',
      collapseSidebar: 'साइडबार बंद करें',
      nav: {
        dashboard: 'डैशबोर्ड',
        reviewQueue: 'समीक्षा कतार',
        incidents: 'घटना समूह',
        alertsSla: 'अलर्ट और SLA',
        actionNeeded: 'कार्रवाई अपेक्षित',
        policyViewer: 'नीति दर्शक',
        auditLog: 'ऑडिट लॉग',
        evalTraces: 'मूल्यांकन और ट्रेस',
      },
    },
    dashboard: {
      title: 'अधिकारी संचालन डैशबोर्ड',
      subtitle: 'नगरपालिका व जिला शिकायत ट्राइएज • नांदेड डेटासेट',
      reviewQueueBtn: 'समीक्षा कतार',
      slaAlertsBtn: 'SLA अलर्ट',
      kpiOpenCases: 'खुले मामले',
      kpiOfTotalSuffix: 'कुल में से',
      kpiHumanReview: 'मानवीय समीक्षा',
      kpiFilteredClear: 'फ़िल्टर सक्रिय • हटाएं',
      kpiCompliantSuffix: 'अनुपालन',
      kpiSlaAtRisk: 'SLA जोखिम में',
      kpiOnTargetSuffix: 'लक्ष्य पर',
      kpiIncidentClusters: 'घटना क्लस्टर',
      kpiManageClusters: 'क्लस्टर प्रबंधित करें →',
      searchPlaceholder: 'टिकट ID, क्षेत्र या कीवर्ड खोजें...',
      searchAria: 'टिकट, क्षेत्र या कीवर्ड खोजें',
      filtersBtn: 'फ़िल्टर',
      triageFiltersTitle: 'ट्राइएज फ़िल्टर',
      resetAll: 'सभी रीसेट करें',
      departmentLabel: 'विभाग',
      allDepartments: 'सभी विभाग (20)',
      priorityLabel: 'प्राथमिकता',
      statusLabel: 'स्थिति',
      allOption: 'सभी',
      sensitiveOnlyLabel: 'केवल संवेदनशील / सुरक्षित मामले दिखाएं',
      demoScenariosBtn: 'वर्कफ़्लो परिदृश्य',
      showingPrefix: 'दिखा रहे हैं',
      ofWord: 'में से',
      grievancesWord: 'शिकायतें',
      deptChipPrefix: 'विभाग',
      priorityChipPrefix: 'प्राथमिकता',
      statusChipPrefix: 'स्थिति',
      sensitiveChip: 'केवल संवेदनशील / सुरक्षित',
      clearAll: 'सभी साफ़ करें',
      talukaSuffix: 'तालुका',
      columns: {
        ticketPolicy: 'टिकट और नीति',
        categoryDept: 'श्रेणी और विभाग',
        location: 'स्थान',
        priorityStatus: 'प्राथमिकता और स्थिति',
        sla: 'SLA',
        action: 'कार्रवाई',
      },
      inspectBtn: 'निरीक्षण करें',
      emptyTitle: 'कोई मेल खाने वाली शिकायत नहीं',
      emptyDesc:
        'अपनी खोज साफ़ करें या विभाग, प्राथमिकता या स्थिति फ़िल्टर बदलकर देखें।',
      emptyResetBtn: 'फ़िल्टर रीसेट करें',
      pagePrefix: 'पृष्ठ',
      prevBtn: 'पिछला',
      nextBtn: 'अगला',
    },
    demoDialog: {
      title: 'वर्कफ़्लो परिदृश्य',
      subtitle: '5 चयनित सिंथेटिक शिकायत प्रीसेट पर सीधे जाएं।',
      closeAria: 'परिदृश्य संवाद बंद करें',
      routineLabel: 'सामान्य नगरपालिका शिकायत',
      routineTag: 'समय पर',
      sensitiveLabel: 'संवेदनशील + पहचान सुरक्षित',
      sensitiveTag: 'मानवीय समीक्षा',
      duplicateLabel: 'समूहित डुप्लिकेट घटना',
      duplicateTag: 'समूहित',
      slaBreachLabel: 'SLA समय-सीमा उल्लंघन',
      slaBreachTag: 'उल्लंघन',
      resolvedLabel: 'नागरिक-पुष्टि योग्य समाधान',
      resolvedTag: 'पुष्टि प्रतीक्षित',
    },
  },
  mr: {
    layout: {
      consoleTitle: 'लोक सहाय कन्सोल',
      consoleSubtitle: 'नांदेड जिल्हा • अधिकारी कामकाज डेस्क',
      adminConsoleSubtitle: 'नांदेड जिल्हा • धोरण आणि प्रशासन डेस्क',
      operationsHeading: 'कामकाज',
      adminHeading: 'धोरण आणि प्रशासन',
      citizenPortal: 'नागरिक पोर्टल',
      logout: 'लॉग आउट',
      expandSidebar: 'साइडबार उघडा',
      collapseSidebar: 'साइडबार बंद करा',
      nav: {
        dashboard: 'डॅशबोर्ड',
        reviewQueue: 'पुनरावलोकन रांग',
        incidents: 'घटना समूह',
        alertsSla: 'अलर्ट आणि SLA',
        actionNeeded: 'कारवाई अपेक्षित',
        policyViewer: 'धोरण दर्शक',
        auditLog: 'ऑडिट लॉग',
        evalTraces: 'मूल्यांकन व ट्रेस',
      },
    },
    dashboard: {
      title: 'अधिकारी कामकाज डॅशबोर्ड',
      subtitle: 'महानगरपालिका व जिल्हा तक्रार ट्रायएज • नांदेड डेटासेट',
      reviewQueueBtn: 'पुनरावलोकन रांग',
      slaAlertsBtn: 'SLA अलर्ट',
      kpiOpenCases: 'खुली प्रकरणे',
      kpiOfTotalSuffix: 'एकूणपैकी',
      kpiHumanReview: 'मानवी पुनरावलोकन',
      kpiFilteredClear: 'फिल्टर लागू • काढा',
      kpiCompliantSuffix: 'पूर्तता',
      kpiSlaAtRisk: 'SLA जोखमीत',
      kpiOnTargetSuffix: 'लक्ष्यावर',
      kpiIncidentClusters: 'घटना क्लस्टर्स',
      kpiManageClusters: 'क्लस्टर्स व्यवस्थापित करा →',
      searchPlaceholder: 'तिकीट ID, परिसर किंवा शब्द शोधा...',
      searchAria: 'तिकीट, परिसर किंवा शब्द शोधा',
      filtersBtn: 'फिल्टर्स',
      triageFiltersTitle: 'ट्रायएज फिल्टर्स',
      resetAll: 'सर्व रीसेट करा',
      departmentLabel: 'विभाग',
      allDepartments: 'सर्व विभाग (20)',
      priorityLabel: 'प्राधान्य',
      statusLabel: 'स्थिती',
      allOption: 'सर्व',
      sensitiveOnlyLabel: 'केवळ संवेदनशील / संरक्षित प्रकरणे दाखवा',
      demoScenariosBtn: 'वर्कफ्लो परिस्थिती',
      showingPrefix: 'दाखवत आहे',
      ofWord: 'पैकी',
      grievancesWord: 'तक्रारी',
      deptChipPrefix: 'विभाग',
      priorityChipPrefix: 'प्राधान्य',
      statusChipPrefix: 'स्थिती',
      sensitiveChip: 'केवळ संवेदनशील / संरक्षित',
      clearAll: 'सर्व साफ करा',
      talukaSuffix: 'तालुका',
      columns: {
        ticketPolicy: 'तिकीट आणि धोरण',
        categoryDept: 'वर्गवारी आणि विभाग',
        location: 'ठिकाण',
        priorityStatus: 'प्राधान्य आणि स्थिती',
        sla: 'SLA',
        action: 'कृती',
      },
      inspectBtn: 'तपासा',
      emptyTitle: 'जुळणाऱ्या तक्रारी आढळल्या नाहीत',
      emptyDesc:
        'कृपया शोध रिकामा करा किंवा विभाग, प्राधान्य व स्थिती फिल्टर्स बदलून पहा.',
      emptyResetBtn: 'फिल्टर्स रीसेट करा',
      pagePrefix: 'पान',
      prevBtn: 'मागील',
      nextBtn: 'पुढील',
    },
    demoDialog: {
      title: 'वर्कफ्लो परिस्थिती',
      subtitle: '5 निवडलेल्या सिंथेटिक तक्रार नमुन्यांवर थेट जा.',
      closeAria: 'परिस्थिती संवाद बंद करा',
      routineLabel: 'नियमित महानगरपालिका तक्रार',
      routineTag: 'वेळेवर',
      sensitiveLabel: 'संवेदनशील + ओळख संरक्षित',
      sensitiveTag: 'मानवी पुनरावलोकन',
      duplicateLabel: 'एकत्रित डुप्लिकेट घटना',
      duplicateTag: 'एकत्रित',
      slaBreachLabel: 'SLA मुदत उल्लंघन',
      slaBreachTag: 'उल्लंघन',
      resolvedLabel: 'नागरिक-पुष्टीसाठी निराकरण',
      resolvedTag: 'पुष्टी प्रलंबित',
    },
  },
};
