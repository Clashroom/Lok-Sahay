import { Link } from 'react-router-dom';
import {
  ShieldCheckIcon,
  LockClosedIcon,
  UserGroupIcon,
  CheckBadgeIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import {
  ArrowLeftGovIcon,
  DocumentGovIcon,
  SearchGovIcon,
} from '../components/icons/GovIcons';

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Multilingual Citizen Intake',
    description:
      'File in English, हिन्दी, or मराठी via guided Chat or 3-Step Form, with voice recording and optional Protected Filing.',
    icon: DocumentTextIcon,
  },
  {
    step: '02',
    title: 'Policy-First Category Routing',
    description:
      'The 30-row Category Master acts as the source of truth for department routing, Demo SLA targets, Sensitive flags, and Identity-Hiding rules.',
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
];

export default function AboutPage() {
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
            <span>Back to Citizen Portal</span>
          </Link>
        </div>

        {/* Hero Section */}
        <section
          aria-labelledby="about-heading"
          className="rounded-3xl bg-[#0B2545] text-white p-6 sm:p-10 shadow-sm space-y-4"
        >
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-bold tracking-wide uppercase text-orange-200">
            Lok Sahay • Public Grievance Redressal Prototype
          </span>
          <h1 id="about-heading" className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            Policy-First, Multilingual Civic Grievance Resolution
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Lok Sahay is designed to make municipal grievance filing accessible in citizens&apos;
            preferred languages while enforcing strict human-in-the-loop accountability, identity
            protection for sensitive complaints, and transparent SLA tracking.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to="/intake"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold transition-colors"
            >
              <DocumentGovIcon className="w-4 h-4" />
              <span>File a Grievance</span>
            </Link>
            <Link
              to="/tracker"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#0B2545] hover:bg-slate-100 text-sm font-bold transition-colors"
            >
              <SearchGovIcon className="w-4 h-4" />
              <span>Track Ticket Status</span>
            </Link>
          </div>
        </section>

        {/* 4-Step Pipeline */}
        <section aria-labelledby="pipeline-heading" className="space-y-4">
          <h2 id="pipeline-heading" className="text-xl sm:text-2xl font-extrabold text-[#0B2545]">
            How Lok Sahay Works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {PIPELINE_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.step}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-extrabold text-[#C2410C]">
                      STEP {item.step}
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-[#0B2545]">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                  </div>
                  <h3 className="text-base font-extrabold text-[#0B2545]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {item.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Privacy & AI Safety Commitments */}
        <section
          aria-labelledby="safety-heading"
          className="grid grid-cols-1 md:grid-cols-2 gap-5"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <LockClosedIcon className="w-5 h-5 text-[#C2410C]" aria-hidden="true" />
              <h2 id="safety-heading" className="text-lg font-extrabold text-[#0B2545]">
                Privacy & Protected Filing
              </h2>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 list-disc pl-5">
              <li>
                Categories marked <code className="font-mono text-xs">identity_hiding</code> offer
                Protected Filing, issuing a tracking code with zero personal identity exposure.
              </li>
              <li>
                Phone numbers and Aadhaar digits are masked in chat echoes and officer summaries.
              </li>
              <li>
                Administrative audit logs store operational metadata only—never complaint text.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <ShieldCheckIcon className="w-5 h-5 text-emerald-700" aria-hidden="true" />
              <h2 className="text-lg font-extrabold text-[#0B2545]">
                Human-in-the-Loop AI Safety
              </h2>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 list-disc pl-5">
              <li>
                AI classifications, priority suggestions, and similar-case lookups are strictly
                advisory recommendations.
              </li>
              <li>
                Sensitive cases have <code className="font-mono text-xs">auto_resolution_allowed = false</code>{' '}
                and can only be resolved by a human officer.
              </li>
              <li>
                Duplicate clusters link related reports without exposing other complainants&apos;
                details.
              </li>
            </ul>
          </div>
        </section>

        {/* Synthetic Demo Disclaimer */}
        <section
          aria-label="Synthetic Demo Dataset Disclaimer"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-5 flex items-start gap-3"
        >
          <ExclamationTriangleIcon className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs sm:text-sm text-amber-950 space-y-1">
            <p className="font-bold">Synthetic HackFusion 4.0 Demo Environment (Nanded District)</p>
            <p className="text-amber-900 leading-relaxed">
              All 30 grievance categories, 20 department routing entries, 800 historical cases, Demo
              SLA targets, placeholder emails, and mock webhook IDs are synthetic data created for
              hackathon prototyping. They are not official government records or live municipal
              helpline endpoints.
            </p>
          </div>
        </section>
      </main>

      <BottomFooterStrip />
    </div>
  );
}
