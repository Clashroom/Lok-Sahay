import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheckIcon,
  LockClosedIcon,
  UserGroupIcon,
  CheckBadgeIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline';
import { motion, useReducedMotion } from 'motion/react';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import CivicMetricsBand from '../components/hero/CivicMetricsBand';
import KeyFeaturesSection from '../components/hero/KeyFeaturesSection';
import { useApp } from '../context/AppContext';
import { CIVIC_EASE, CIVIC_VIEWPORT } from '../lib/motion';
import {
  ArrowLeftGovIcon,
  DocumentGovIcon,
  SearchGovIcon,
} from '../components/icons/GovIcons';

const ABOUT_COPY = {
  en: {
    backBtn: 'Back to Citizen Portal',
    eyebrow: 'Lok Sahay • Public Grievance Redressal Portal',
    heading: 'Policy-First, Multilingual Civic Grievance Resolution',
    intro:
      'Lok Sahay is designed to make municipal grievance filing accessible in citizens’ preferred languages while enforcing strict human-in-the-loop accountability, identity protection for sensitive complaints, and transparent SLA tracking.',
    fileBtn: 'File a Grievance',
    trackBtn: 'Track Ticket Status',
    pipelineTitle: 'How Lok Sahay Works',
    stepPrefix: 'STEP',
    steps: [
      {
        step: '01',
        title: 'Multilingual Citizen Intake',
        description:
          'File in English, हिन्दी, or मराठी via guided Chat Assistant, voice notes, and optional Protected Filing.',
        icon: DocumentTextIcon,
      },
      {
        step: '02',
        title: 'Policy-First Category Routing',
        description:
          'The 30-row Category Master acts as the source of truth for department routing, SLA targets, Sensitive flags, and Identity-Hiding rules.',
        icon: ShieldCheckIcon,
      },
      {
        step: '03',
        title: 'Human Officer Oversight & Clustering',
        description:
          'AI provides advisory suggestions and groups related locality reports into incidents. Sensitive cases always route to mandatory human review.',
        icon: UserGroupIcon,
      },
      {
        step: '04',
        title: 'Citizen Closure Confirmation Gate',
        description:
          'Tickets marked Resolved wait for the citizen to confirm closure or reopen with Executive Engineer escalation.',
        icon: CheckBadgeIcon,
      },
    ],
    privacyTitle: 'Privacy & Protected Filing',
    privacyItems: [
      'Categories marked identity-hiding offer Protected Filing, issuing a tracking code with zero personal identity exposure.',
      'Phone numbers and Aadhaar digits are masked in chat echoes and officer summaries.',
      'Administrative audit logs store operational metadata only—never complaint text.',
    ],
    safetyTitle: 'Human-in-the-Loop AI Safety',
    safetyItems: [
      'AI classifications, priority suggestions, and similar-case lookups are strictly advisory recommendations.',
      'Sensitive cases disable automated closure and can only be resolved by a human officer.',
      'Duplicate clusters link related reports without exposing other complainants’ details.',
    ],
  },
  hi: {
    backBtn: 'नागरिक पोर्टल पर वापस जाएं',
    eyebrow: 'लोक सहाय • जन शिकायत निवारण पोर्टल',
    heading: 'नीति-आधारित, बहुभाषी नागरिक शिकायत समाधान',
    intro:
      'लोक सहाय को नागरिकों की पसंदीदा भाषा में शिकायत दर्ज करना सरल बनाने के लिए तैयार किया गया है, जिसमें मानवीय अधिकारी जवाबदेही, संवेदनशील मामलों की पहचान सुरक्षा और पारदर्शी SLA ट्रैकिंग शामिल है।',
    fileBtn: 'शिकायत दर्ज करें',
    trackBtn: 'स्थिति ट्रैक करें',
    pipelineTitle: 'लोक सहाय कैसे काम करता है',
    stepPrefix: 'चरण',
    steps: [
      {
        step: '01',
        title: 'बहुभाषी नागरिक इनटेक',
        description:
          'चैट असिस्टेंट, वॉइस नोट और वैकल्पिक गोपनीय फाइलिंग के साथ English, हिन्दी या मराठी में शिकायत दर्ज करें।',
        icon: DocumentTextIcon,
      },
      {
        step: '02',
        title: 'नीति-आधारित श्रेणी रूटिंग',
        description:
          '30-पंक्ति श्रेणी मास्टर विभाग रूटिंग, SLA लक्ष्य, संवेदनशील फ्लैग और पहचान सुरक्षा नियमों का मुख्य स्रोत है।',
        icon: ShieldCheckIcon,
      },
      {
        step: '03',
        title: 'मानव अधिकारी निगरानी एवं क्लस्टरिंग',
        description:
          'AI सलाहकारी सुझाव देता है और संबंधित क्षेत्रीय रिपोर्टों को जोड़ता है। संवेदनशील मामले अनिवार्य मानवीय समीक्षा पर जाते हैं।',
        icon: UserGroupIcon,
      },
      {
        step: '04',
        title: 'नागरिक समापन पुष्टि गेट',
        description:
          'समाधान चिह्नित टिकट नागरिक द्वारा पुष्टि करने या पुनः खोलने तक प्रतीक्षा करते हैं।',
        icon: CheckBadgeIcon,
      },
    ],
    privacyTitle: 'गोपनीयता और सुरक्षित फाइलिंग',
    privacyItems: [
      'पहचान-सुरक्षा श्रेणियाँ बिना व्यक्तिगत विवरण उजागर किए ट्रैकिंग कोड जारी करती हैं।',
      'चैट और अधिकारी सारांश में फ़ोन नंबर और आधार अंक स्वचालित रूप से छिपाए जाते हैं।',
      'प्रशासनिक ऑडिट लॉग केवल संचालन मेटाडेटा सहेजते हैं—शिकायत का पाठ नहीं।',
    ],
    safetyTitle: 'ह्यूमन-इन-द-लूप AI सुरक्षा',
    safetyItems: [
      'AI वर्गीकरण, प्राथमिकता सुझाव और समान मामले केवल सलाहकारी अनुशंसाएँ हैं।',
      'संवेदनशील मामलों में स्वचालित समापन बंद रहता है और केवल मानव अधिकारी ही निर्णय लेते हैं।',
      'डुप्लिकेट क्लस्टर अन्य शिकायतकर्ताओं का विवरण साझा किए बिना संबंधित रिपोर्ट जोड़ते हैं।',
    ],
  },
  mr: {
    backBtn: 'नागरिक पोर्टलवर परत जा',
    eyebrow: 'लोक सहाय • सार्वजनिक तक्रार निवारण पोर्टल',
    heading: 'धोरण-आधारित, बहुभाषिक नागरी तक्रार निवारण',
    intro:
      'लोक सहाय नागरिकांना त्यांच्या पसंतीच्या भाषेत तक्रार नोंदवणे सोपे करण्यासाठी तयार केले आहे, ज्यामध्ये मानवी अधिकारी जबाबदारी, संवेदनशील तक्रारींसाठी ओळख संरक्षण आणि पारदर्शक SLA ट्रॅकिंग समाविष्ट आहे.',
    fileBtn: 'तक्रार नोंदवा',
    trackBtn: 'स्थिती पहा',
    pipelineTitle: 'लोक सहाय कसे कार्य करते',
    stepPrefix: 'टप्पा',
    steps: [
      {
        step: '01',
        title: 'बहुभाषिक नागरिक इनटेक',
        description:
          'चॅट असिस्टंट, व्हॉइस नोट आणि पर्यायी गोपनीय नोंदणीसह English, हिन्दी किंवा मराठीत तक्रार नोंदवा.',
        icon: DocumentTextIcon,
      },
      {
        step: '02',
        title: 'धोरण-आधारित वर्गवारी रूटिंग',
        description:
          '30-ओळींचा वर्गवारी मास्टर विभाग रूटिंग, SLA उद्दिष्टे, संवेदनशील फ्लॅग आणि ओळख संरक्षण नियमांचा मुख्य स्रोत आहे.',
        icon: ShieldCheckIcon,
      },
      {
        step: '03',
        title: 'अधिकारी देखरेख आणि क्लस्टरिंग',
        description:
          'AI सल्लागार सूचना देते आणि संबंधित तक्रारी एकत्र करते. संवेदनशील प्रकरणे नेहमी अनिवार्य मानवी पुनरावलोकनाकडे जातात.',
        icon: UserGroupIcon,
      },
      {
        step: '04',
        title: 'नागरिक बंद पुष्टी गेट',
        description:
          'निराकरण झालेली प्रकरणे नागरिकाने पुष्टी करेपर्यंत किंवा पुन्हा उघडेपर्यंत प्रतीक्षा करतात.',
        icon: CheckBadgeIcon,
      },
    ],
    privacyTitle: 'गोपनीयता आणि सुरक्षित नोंदणी',
    privacyItems: [
      'ओळख-संरक्षण श्रेणी वैयक्तिक ओळख उघड न करता ट्रॅकिंग कोड देतात.',
      'चॅट आणि अधिकारी सारांशात फोन नंबर व आधार अंक स्वयंचलितपणे लपवले जातात.',
      'प्रशासकीय ऑडिट लॉग केवळ मेटाडेटा जतन करतात—तक्रारीचा मजकूर नाही.',
    ],
    safetyTitle: 'ह्यूमन-इन-द-लूप AI सुरक्षितता',
    safetyItems: [
      'AI वर्गीकरण, प्राधान्य सूचना आणि समान प्रकरण शोध केवळ सल्लागार शिफारसी आहेत.',
      'संवेदनशील प्रकरणांमध्ये स्वयंचलित बंद करण्याची सुविधा बंद असते आणि केवळ अधिकारी निर्णय घेतात.',
      'डुप्लिकेट क्लस्टर इतर तक्रारदारांचे तपशील उघड न करता संबंधित अहवाल जोडतात.',
    ],
  },
} as const;

export default function AboutPage() {
  const { language, t } = useApp();
  const copy = ABOUT_COPY[language];
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    document.title = `${copy.pipelineTitle} | ${t.common.portalName}`;
  }, [copy.pipelineTitle, t.common.portalName]);

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-900">
      <TopGovBar />
      <MainNavbar />

      <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Breadcrumb */}
        <div>
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-bold text-[#0B2545] hover:text-[#C2410C] transition-colors"
          >
            <ArrowLeftGovIcon className="w-4 h-4" />
            <span>{copy.backBtn}</span>
          </Link>
        </div>

        {/* Hero Section */}
        <motion.section
          aria-labelledby="about-heading"
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: CIVIC_EASE }}
          className="relative overflow-hidden rounded-3xl bg-[#0B2545] text-white p-6 sm:p-10 shadow-sm space-y-4"
        >
          <motion.span
            aria-hidden="true"
            initial={prefersReduced ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.7, ease: CIVIC_EASE, delay: 0.15 }}
            className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#EA580C] via-[#FDBA74] to-[#047857] origin-left"
          />

          <p className="inline-flex items-center gap-2 border-l-2 border-[#EA580C] pl-3 text-xs font-bold tracking-wide uppercase text-orange-200">
            {copy.eyebrow}
          </p>
          <h1 id="about-heading" className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            {copy.heading}
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            {copy.intro}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to="/intake"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] active:scale-[0.98] text-white text-sm font-bold transition-[background-color,transform] duration-150"
            >
              <DocumentGovIcon className="w-4 h-4" />
              <span>{copy.fileBtn}</span>
            </Link>
            <Link
              to="/tracker"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#0B2545] hover:bg-slate-100 active:scale-[0.98] text-sm font-bold transition-[background-color,transform] duration-150"
            >
              <SearchGovIcon className="w-4 h-4" />
              <span>{copy.trackBtn}</span>
            </Link>
          </div>
        </motion.section>

        {/* Four-Column Civic Service Coverage Stats */}
        <CivicMetricsBand />

        {/* Key Features */}
        <KeyFeaturesSection embedded />

        {/* 4-Step Pipeline */}
        <section aria-labelledby="pipeline-heading" className="space-y-4">
          <h2 id="pipeline-heading" className="text-xl sm:text-2xl font-extrabold text-[#0B2545]">
            {copy.pipelineTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {copy.steps.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.article
                  key={item.step}
                  initial={prefersReduced ? false : { y: 12 }}
                  whileInView={{ y: 0 }}
                  viewport={CIVIC_VIEWPORT}
                  transition={{ duration: 0.45, ease: CIVIC_EASE, delay: idx * 0.07 }}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-2xs hover:border-[#0B2545]/40 transition-colors duration-200"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 inset-x-0 h-[2px] bg-[#C2410C] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300"
                  />
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-extrabold text-[#C2410C]">
                      {copy.stepPrefix} {item.step}
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-[#0B2545] transition-transform duration-200 group-hover:scale-105">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                  </div>
                  <h3 className="text-base font-extrabold text-[#0B2545]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {item.description}
                  </p>
                </motion.article>
              );
            })}
          </div>
        </section>

        {/* Privacy & AI Safety Commitments */}
        <section
          aria-labelledby="safety-heading"
          className="grid grid-cols-1 md:grid-cols-2 gap-5"
        >
          <motion.div
            initial={prefersReduced ? false : { y: 10 }}
            whileInView={{ y: 0 }}
            viewport={CIVIC_VIEWPORT}
            transition={{ duration: 0.45, ease: CIVIC_EASE }}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 shadow-2xs"
          >
            <div className="flex items-center gap-2.5">
              <LockClosedIcon className="w-5 h-5 text-[#C2410C]" aria-hidden="true" />
              <h2 id="safety-heading" className="text-lg font-extrabold text-[#0B2545]">
                {copy.privacyTitle}
              </h2>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 list-disc pl-5">
              {copy.privacyItems.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { y: 10 }}
            whileInView={{ y: 0 }}
            viewport={CIVIC_VIEWPORT}
            transition={{ duration: 0.45, ease: CIVIC_EASE, delay: 0.08 }}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 shadow-2xs"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheckIcon className="w-5 h-5 text-emerald-700" aria-hidden="true" />
              <h2 className="text-lg font-extrabold text-[#0B2545]">
                {copy.safetyTitle}
              </h2>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 list-disc pl-5">
              {copy.safetyItems.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </motion.div>
        </section>
      </main>

      <BottomFooterStrip />
    </div>
  );
}
