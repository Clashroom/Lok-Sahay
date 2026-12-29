import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  KeyRound,
  Mail,
  MapPin,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import OfficerLayout from '../../components/layout/OfficerLayout';
import AdminLayout from '../../components/layout/AdminLayout';
import { RequireRole } from '../../components/shared';
import { getSession } from '../../services/authSession';
import { getDepartmentById } from '../../services/dataRepo';

function parseOfficerName(raw?: string): string {
  if (!raw) return 'Duty Officer';
  return raw.replace(/\s*\([^)]*\)\s*$/, '').trim() || raw;
}

export default function ProfileDetailsPage() {
  const session = getSession();
  const department = session?.department_id ? getDepartmentById(session.department_id) : undefined;
  const displayName = parseOfficerName(session?.display_name);
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'LS';

  const detailRows = [
    { label: 'Full Name', value: displayName, icon: UserRound, mono: false },
    { label: 'Employee / Portal ID', value: session?.user_id ?? 'OFF-NANDED-01', icon: BadgeCheck, mono: true },
    { label: 'Account Role', value: (session?.role ?? 'officer').toUpperCase(), icon: ShieldCheck, mono: true },
    {
      label: 'Department',
      value: department
        ? `${department.department_name} (${department.department_id})`
        : session?.department_id ?? 'District Administration',
      icon: Building2,
      mono: false,
    },
    {
      label: 'Jurisdiction',
      value: department?.jurisdiction_type || 'Nanded District • All Talukas',
      icon: MapPin,
      mono: false,
    },
    {
      label: 'Official Desk Contact',
      value: department?.contact_email_demo || 'grievance.nanded@loksahay.gov.in',
      icon: Mail,
      mono: true,
    },
  ];

  const isAdmin = session?.role === 'admin';
  const Layout = isAdmin ? AdminLayout : OfficerLayout;

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <Layout
        title="Profile Details"
        subtitle="Account identity, department assignment, and role permissions"
        actions={
          <Link
            to={isAdmin ? '/admin' : '/officer'}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B2545] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        }
      >
        <div className="max-w-3xl space-y-5">
          {/* Identity Summary Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                aria-hidden="true"
                className="w-16 h-16 rounded-2xl bg-[#0B2545] text-white font-heading text-xl font-bold flex items-center justify-center shrink-0 shadow-sm"
              >
                {initials}
              </div>
              <div className="min-w-0 space-y-1">
                <h2 className="text-xl font-extrabold text-[#0B2545] truncate">
                  {displayName}
                </h2>
                <p className="text-sm text-slate-600 truncate">
                  {department?.department_name ?? 'All Departments • Civic Redressal'}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    Active Session
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0B2545] text-white font-mono text-[11px] font-semibold uppercase">
                    {session?.role ?? 'officer'}
                  </span>
                </div>
              </div>
            </div>

            <Link
              to="/officer/change-password"
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>Change Password</span>
            </Link>
          </section>

          {/* Structured Metadata Grid */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-[#0B2545]">
                Official Assignment &amp; Account Metadata
              </h3>
            </div>
            <dl className="divide-y divide-slate-100">
              {detailRows.map((row) => {
                const Icon = row.icon;
                return (
                  <div
                    key={row.label}
                    className="px-6 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-4 items-center"
                  >
                    <dt className="sm:col-span-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <Icon className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
                      <span>{row.label}</span>
                    </dt>
                    <dd
                      className={`sm:col-span-8 text-sm font-semibold text-[#0B2545] break-words ${
                        row.mono ? 'font-mono' : ''
                      }`}
                    >
                      {row.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>

          {/* Security Note */}
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed">
            <strong className="text-[#0B2545]">Read-only profile:</strong> Employee ID, role
            assignments, and department routing scope are managed by your District Nodal
            Administrator. To update your password, use the{' '}
            <Link
              to="/officer/change-password"
              className="font-semibold text-[#C2410C] hover:underline"
            >
              Change Password
            </Link>{' '}
            screen.
          </section>
        </div>
      </Layout>
    </RequireRole>
  );
}
