import { useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import TopGovBar from '../components/common/TopGovBar';
import lokSahayIcon from '../assets/lok-sahay-icon.png';
import lokSahayWordmark from '../assets/lok-sahay-wordmark.png';
import {
  SearchGovIcon,
  CheckCircleGovIcon,
  ClockGovIcon,
  ArrowLeftGovIcon,
  MapPinGovIcon,
} from '../components/icons/GovIcons';

export default function TrackerPage() {
  const [searchParams] = useSearchParams();
  const ticketQuery = searchParams.get('id') || 'LOK-2026-98124';

  useEffect(() => {
    document.title = 'Track Grievance Status | Lok Sahay';
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800">
      <TopGovBar />

      <header className="bg-white border-y-4 border-[#EA580C] sticky top-0 z-30 shadow-xs">
        <div className="w-full px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3 sm:space-x-4">
            <Link to="/" className="flex items-center space-x-2 text-slate-500 hover:text-[#16284F] transition-colors">
              <ArrowLeftGovIcon className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-semibold uppercase tracking-wider">Home</span>
            </Link>
            <div className="h-6 w-[1px] bg-slate-300" />
            <img src={lokSahayIcon} alt="Lok Sahay Icon" className="h-9 sm:h-10 w-auto object-contain" />
            <div className="h-6 w-[1px] bg-slate-300 hidden sm:block" />
            <img src={lokSahayWordmark} alt="Lok Sahay" className="h-7 sm:h-8 w-auto object-contain" />
            <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              Live Tracker
            </span>
          </div>

          <Link
            to="/intake"
            className="px-4 py-2 rounded-full bg-[#102E54] hover:bg-[#1b3d6b] text-white text-xs font-bold transition-all shadow-xs"
          >
            + File New Grievance
          </Link>
        </div>
      </header>

      <main className="w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 flex-1">
        
        {/* Ticket Search Bar */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <SearchGovIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              defaultValue={ticketQuery}
              placeholder="Enter Ticket ID (e.g. LOK-2026-98124)"
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#102E54]"
            />
          </div>
          <button
            type="button"
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#102E54] text-white text-sm font-bold hover:bg-[#16355C] transition-all shadow-xs"
          >
            Track Status
          </button>
        </div>

        {/* Live Timeline Card (Slide 6 Preview) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Tracking Reference</span>
              <h2 className="text-xl sm:text-2xl font-mono font-black text-[#102E54]">{ticketQuery}</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Category: <strong>पाणी पुरवठा (Water Supply & Main Pipeline Leaks)</strong>
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center space-x-1.5">
                <ClockGovIcon className="w-3.5 h-3.5 text-amber-600" />
                <span>In Progress (कार्यवाही सुरू)</span>
              </span>
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 text-xs font-mono font-bold border border-emerald-200">
                SLA: 18h remaining
              </span>
            </div>
          </div>

          {/* Location & Jurisdiction */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
            <span className="flex items-center space-x-1.5 text-slate-700 font-medium">
              <MapPinGovIcon className="w-4 h-4 text-[#EA580C]" />
              <span>Ward 12, Prabhat Road, Lane 4 (हॉटेल वैशाली समोर)</span>
            </span>
            <span className="text-slate-500 font-mono text-[11px]">Field Unit: PMC Water Dept Team 3</span>
          </div>

          {/* Milestone Timeline */}
          <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
            
            {/* Step 1: Grievance Received */}
            <div className="relative flex items-start space-x-3">
              <div className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center -ml-6 ring-4 ring-white shrink-0 mt-0.5">
                <CheckCircleGovIcon className="w-3 h-3 text-white" />
              </div>
              <div className="text-xs">
                <span className="font-bold text-slate-800">1. Grievance Filed & Verified (तक्रार प्राप्त)</span>
                <p className="text-slate-500 text-[11px]">Today at 10:14 AM via Multilingual Voice Intake (मराठी)</p>
              </div>
            </div>

            {/* Step 2: Auto-Triaged & Classified */}
            <div className="relative flex items-start space-x-3">
              <div className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center -ml-6 ring-4 ring-white shrink-0 mt-0.5">
                <CheckCircleGovIcon className="w-3 h-3 text-white" />
              </div>
              <div className="text-xs">
                <span className="font-bold text-slate-800">2. Auto-Triaged under Category WTR-01 (वर्गीकरण पूर्ण)</span>
                <p className="text-slate-500 text-[11px]">96% confidence score • Linked to Ward 12 cluster #INC-892</p>
              </div>
            </div>

            {/* Step 3: Assigned to Junior Engineer */}
            <div className="relative flex items-start space-x-3">
              <div className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center -ml-6 ring-4 ring-white shrink-0 mt-0.5 animate-pulse">
                <ClockGovIcon className="w-3 h-3 text-white" />
              </div>
              <div className="text-xs">
                <span className="font-bold text-amber-900">3. Repair Crew Dispatched on Site (कार्यवाही सुरू)</span>
                <p className="text-slate-500 text-[11px]">Assigned to: Er. S. Deshmukh (Junior Engineer, PMC Water Board)</p>
              </div>
            </div>

            {/* Step 4: Resolution & Closure Confirmation */}
            <div className="relative flex items-start space-x-3 opacity-60">
              <div className="w-5 h-5 rounded-full bg-slate-300 text-white flex items-center justify-center -ml-6 ring-4 ring-white shrink-0 mt-0.5">
                <CheckCircleGovIcon className="w-3 h-3 text-white" />
              </div>
              <div className="text-xs">
                <span className="font-bold text-slate-700">4. Closure & Citizen Confirmation (निवारण पडताळणी)</span>
                <p className="text-slate-500 text-[11px]">Pending field work completion • "Was this resolved?" verification will prompt</p>
              </div>
            </div>

          </div>

          {/* Closure Confirmation Prompt Simulation (Slide 6 Feature) */}
          <div className="mt-6 p-4 rounded-2xl bg-orange-50/80 border border-orange-200/90 space-y-2">
            <span className="text-[11px] font-bold text-orange-900 uppercase tracking-wider block">
              Slide 6 Feature • Citizen Closure Confirmation Gate
            </span>
            <p className="text-xs text-orange-950 font-medium">
              Upon crew completion, the citizen receives an automated prompt: <em>"Was your water pipeline issue resolved?"</em>
              Selecting <strong>"No"</strong> automatically reopens the ticket and escalates to Executive Engineer.
            </p>
          </div>

        </div>

      </main>
    </div>
  );
}
