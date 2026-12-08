import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import {
  MagnifyingGlassIcon,
  ShieldCheckIcon,
  BuildingOffice2Icon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import OfficerLayout from '../../components/layout/OfficerLayout';
import {
  AccessibleDataTable,
  EmptyState,
  PolicyBadge,
  RequireRole,
  type ColumnDef,
} from '../../components/shared';
import { getCategories, getDepartments, getSeedMeta } from '../../services/dataRepo';
import type { CategoryMasterRow, DepartmentDirectoryRow } from '../../types/domain';

type PolicyTab = 'categories' | 'departments';
type CategoryFilter = 'all' | 'sensitive' | 'identity_hiding' | 'no_auto';
const CATEGORY_PAGE_SIZE = 10;

export default function AdminPolicyPage() {
  const [activeTab, setActiveTab] = useState<PolicyTab>('categories');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [catPage, setCatPage] = useState(1);
  const prefersReduced = useReducedMotion();

  const categories = useMemo(() => getCategories(), []);
  const departments = useMemo(() => getDepartments(), []);
  const seedMeta = useMemo(() => getSeedMeta(), []);

  const stats = useMemo(() => {
    const sensitiveCount = categories.filter((c) => c.sensitive).length;
    const identityCount = categories.filter((c) => c.identity_hiding).length;
    const noAutoCount = categories.filter((c) => !c.auto_resolution_allowed).length;
    return {
      totalCategories: categories.length,
      sensitiveCount,
      identityCount,
      noAutoCount,
      totalDepartments: departments.length,
    };
  }, [categories, departments]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((row) => {
      if (catFilter === 'sensitive' && !row.sensitive) return false;
      if (catFilter === 'identity_hiding' && !row.identity_hiding) return false;
      if (catFilter === 'no_auto' && row.auto_resolution_allowed) return false;
      if (!q) return true;
      return (
        row.category_id.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.subcategory.toLowerCase().includes(q) ||
        row.responsible_department.toLowerCase().includes(q) ||
        row.responsible_department_id.toLowerCase().includes(q) ||
        row.default_assignee.toLowerCase().includes(q)
      );
    });
  }, [categories, search, catFilter]);

  const totalCatPages = Math.max(1, Math.ceil(filteredCategories.length / CATEGORY_PAGE_SIZE));
  const safeCatPage = Math.min(catPage, totalCatPages);
  const paginatedCategories = useMemo(() => {
    const start = (safeCatPage - 1) * CATEGORY_PAGE_SIZE;
    return filteredCategories.slice(start, start + CATEGORY_PAGE_SIZE);
  }, [filteredCategories, safeCatPage]);

  const filteredDepartments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter(
      (dept) =>
        dept.department_id.toLowerCase().includes(q) ||
        dept.department_name.toLowerCase().includes(q) ||
        dept.service_scope.toLowerCase().includes(q) ||
        dept.jurisdiction_mapping.toLowerCase().includes(q),
    );
  }, [departments, search]);

  const categoryColumns: ColumnDef<CategoryMasterRow>[] = [
    {
      key: 'id',
      header: 'ID',
      render: (row) => (
        <span className="font-mono text-xs font-bold text-[#0B2545] tabular-nums">
          {row.category_id}
        </span>
      ),
    },
    {
      key: 'category',
      header: 'Category & Subcategory',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-bold text-slate-900">{row.subcategory}</p>
          <p className="text-xs text-slate-600">{row.category}</p>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Responsible Dept',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#0B2545]">
            <span className="font-mono">{row.responsible_department_id}</span> •{' '}
            {row.responsible_department}
          </p>
          <p className="text-xs text-slate-600">Assignee: {row.default_assignee}</p>
        </div>
      ),
    },
    {
      key: 'sla',
      header: 'Demo SLA & Priority',
      render: (row) => (
        <div className="space-y-1">
          <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-300 tabular-nums">
            {row.sla_days}d (Demo SLA)
          </span>
          <p className="text-xs font-bold text-slate-700">{row.default_priority}</p>
        </div>
      ),
    },
    {
      key: 'policy',
      header: 'Policy Flags',
      render: (row) => (
        <div className="space-y-1.5">
          <PolicyBadge
            sensitive={row.sensitive}
            identityHiding={row.identity_hiding}
            needsReview={!row.auto_resolution_allowed}
            compact
          />
          <p className="text-xs text-slate-600">
            {row.auto_resolution_allowed ? 'Auto-eligible (non-sensitive)' : 'Human review mandatory'}
          </p>
        </div>
      ),
    },
    {
      key: 'note',
      header: 'Policy Note',
      hideOnMobile: true,
      render: (row) => <p className="text-xs text-slate-700 max-w-xs">{row.policy_note}</p>,
    },
  ];

  const departmentColumns: ColumnDef<DepartmentDirectoryRow>[] = [
    {
      key: 'id',
      header: 'Dept ID',
      render: (row) => (
        <span className="font-mono text-xs font-bold text-[#0B2545] tabular-nums">
          {row.department_id}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Department & Service Scope',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-bold text-slate-900">{row.department_name}</p>
          <p className="text-xs text-slate-600">{row.service_scope}</p>
        </div>
      ),
    },
    {
      key: 'jurisdiction',
      header: 'Sample Jurisdiction',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-slate-800">{row.jurisdiction_type}</p>
          <p className="text-xs text-slate-600">{row.jurisdiction_mapping}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Placeholder Contact',
      render: (row) => (
        <div className="space-y-1">
          {/* NEVER render contact_email_demo as a mailto link */}
          <span className="block font-mono text-xs text-slate-800 break-all">
            {row.contact_email_demo}
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-semibold">
            {row.contact_channel} • Synthetic placeholder
          </span>
        </div>
      ),
    },
    {
      key: 'webhook',
      header: 'Webhook (Mock)',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs text-slate-800">{row.mock_webhook_id}</span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-mono text-xs font-bold uppercase tracking-wide">
            mock
          </span>
        </div>
      ),
    },
  ];

  return (
    <RequireRole allowedRoles={['admin', 'officer']}>
      <OfficerLayout
        title="Policy & Department Directory"
        subtitle="Read-only Category Master source of truth (30 rules) and Synthetic Department Directory (20 routing entries)"
      >
        {/* Synthetic Data & Policy Source-of-Truth Banner */}
        <section
          aria-label="Synthetic Policy Notice"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3"
        >
          <ExclamationTriangleIcon className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs sm:text-sm text-amber-950 space-y-1">
            <p className="font-bold">
              Synthetic HackFusion 4.0 Policy Pack • Category Master Source of Truth
            </p>
            <p className="text-amber-900">
              All {seedMeta.counts.categories} category rules, {seedMeta.counts.departments}{' '}
              departments, Demo SLAs, placeholder emails, and mock webhook IDs are synthetic demo
              records for Nanded district prototyping. Policy anomalies detected:{' '}
              <strong className="tabular-nums">{seedMeta.policyAnomalyCount}</strong>.
            </p>
          </div>
        </section>

        {/* Summary KPI Strip */}
        <section aria-label="Policy Summary Metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold text-slate-600">Category Rules</p>
            <p className="text-2xl font-extrabold text-[#0B2545] mt-1 tabular-nums">
              {stats.totalCategories}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">Source-of-truth rows</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold text-slate-600">Sensitive Categories</p>
            <p className="text-2xl font-extrabold text-red-700 mt-1 tabular-nums">
              {stats.sensitiveCount}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">Auto-closure disabled</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold text-slate-600">Identity-Hiding</p>
            <p className="text-2xl font-extrabold text-[#C2410C] mt-1 tabular-nums">
              {stats.identityCount}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">Protected filing enabled</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold text-slate-600">Departments</p>
            <p className="text-2xl font-extrabold text-[#0B2545] mt-1 tabular-nums">
              {stats.totalDepartments}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">Synthetic routing directory</p>
          </div>
        </section>

        {/* Tabs + Search Controls */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div role="tablist" aria-label="Policy Datasets" className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'categories'}
                onClick={() => setActiveTab('categories')}
                className={`relative min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                  activeTab === 'categories'
                    ? 'text-white'
                    : 'text-slate-700 hover:text-[#0B2545]'
                }`}
              >
                {activeTab === 'categories' && (
                  <motion.span
                    layoutId="policy-tab-pill"
                    transition={CIVIC_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-[#0B2545] shadow-xs"
                  />
                )}
                <ShieldCheckIcon className="relative z-10 w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="relative z-10">Category Master ({categories.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'departments'}
                onClick={() => setActiveTab('departments')}
                className={`relative min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                  activeTab === 'departments'
                    ? 'text-white'
                    : 'text-slate-700 hover:text-[#0B2545]'
                }`}
              >
                {activeTab === 'departments' && (
                  <motion.span
                    layoutId="policy-tab-pill"
                    transition={CIVIC_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-[#0B2545] shadow-xs"
                  />
                )}
                <BuildingOffice2Icon className="relative z-10 w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="relative z-10">Department Directory ({departments.length})</span>
              </button>
            </div>

            <div className="relative w-full sm:w-80">
              <MagnifyingGlassIcon
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCatPage(1);
                }}
                placeholder={
                  activeTab === 'categories'
                    ? 'Filter by ID, category, dept, assignee...'
                    : 'Filter by dept ID, name, scope...'
                }
                aria-label="Filter policy records"
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0B2545]"
              />
            </div>
          </div>

          {activeTab === 'categories' && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Category Policy Filters">
              {(
                [
                  { id: 'all', label: `All (${categories.length})` },
                  { id: 'sensitive', label: `Sensitive (${stats.sensitiveCount})` },
                  { id: 'identity_hiding', label: `Identity-Hiding (${stats.identityCount})` },
                  { id: 'no_auto', label: `Human Review Only (${stats.noAutoCount})` },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setCatFilter(chip.id);
                    setCatPage(1);
                  }}
                  aria-pressed={catFilter === chip.id}
                  className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    catFilter === chip.id
                      ? 'bg-[#C2410C] text-white border-[#C2410C]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Table */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: CIVIC_EASE }}
          >
            {activeTab === 'categories' ? (
              <div className="space-y-4">
                <AccessibleDataTable<CategoryMasterRow>
                  columns={categoryColumns}
                  data={paginatedCategories}
                  rowKey={(row) => row.category_id}
                  caption="Category Master Policy Table"
                  mobileTitle={(row) => `${row.category_id} — ${row.subcategory}`}
                  emptyState={
                    <EmptyState
                      title="No matching category rules"
                      description="Try clearing your search term or switching the policy filter."
                      actionLabel="Reset Filters"
                      onAction={() => {
                        setSearch('');
                        setCatFilter('all');
                        setCatPage(1);
                      }}
                    />
                  }
                />

                {filteredCategories.length > CATEGORY_PAGE_SIZE && (
                  <nav
                    aria-label="Category Master pagination"
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <p className="text-xs font-semibold text-slate-700 tabular-nums">
                      Showing {(safeCatPage - 1) * CATEGORY_PAGE_SIZE + 1}–
                      {Math.min(safeCatPage * CATEGORY_PAGE_SIZE, filteredCategories.length)} of{' '}
                      {filteredCategories.length} categories
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeCatPage <= 1}
                        onClick={() => setCatPage((p) => Math.max(1, p - 1))}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B2545] hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Previous
                      </button>
                      <span className="px-2 text-xs font-bold text-slate-700 tabular-nums">
                        Page {safeCatPage} of {totalCatPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeCatPage >= totalCatPages}
                        onClick={() => setCatPage((p) => Math.min(totalCatPages, p + 1))}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B2545] hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </nav>
                )}
              </div>
            ) : (
              <AccessibleDataTable<DepartmentDirectoryRow>
                columns={departmentColumns}
                data={filteredDepartments}
                rowKey={(row) => row.department_id}
                caption="Synthetic Department Directory Table"
                mobileTitle={(row) => `${row.department_id} — ${row.department_name}`}
                emptyState={
                  <EmptyState
                    title="No matching departments"
                    description="Try searching with a different department ID, name, or scope."
                    actionLabel="Clear Search"
                    onAction={() => setSearch('')}
                  />
                }
              />
            )}
          </motion.div>
        </AnimatePresence>
      </OfficerLayout>
    </RequireRole>
  );
}
