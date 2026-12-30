import { CheckCircle2, GitBranch, GitMerge, Trash2 } from 'lucide-react';
import type { ParallelDepartmentBranch } from '../../services/caseWorkflowExtras';

const BRANCH_COLORS = ['#C2410C', '#0F766E', '#7C3AED', '#0369A1', '#BE123C'];
const TRUNK_COLOR = '#2563EB';

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export interface ParallelBranchTimelineProps {
  primaryDepartment: string;
  branches: ParallelDepartmentBranch[];
  editable?: boolean;
  onToggleMerged?: (branchId: string) => void;
  onRemove?: (branchId: string) => void;
}

/**
 * Git-inspired parallel department branch graph:
 * - Main vertical trunk line represents the primary department case flow.
 * - Each assigned extra department forks off via a curved Bézier connector.
 * - Active branches render a filled node; completed branches render a double-ring
 *   merge node with a curved line rejoining the main trunk.
 */
export default function ParallelBranchTimeline({
  primaryDepartment,
  branches,
  editable = false,
  onToggleMerged,
  onRemove,
}: ParallelBranchTimelineProps) {
  if (branches.length === 0) return null;

  const activeCount = branches.filter((b) => b.status === 'active').length;
  const mergedCount = branches.length - activeCount;

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-[#0B2545]" aria-hidden="true" />
          <h3 className="text-xs sm:text-sm font-extrabold text-[#0B2545]">
            Parallel Department Branches
          </h3>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <span className="px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[#9A3412] font-mono tabular-nums">
            {activeCount} active
          </span>
          {mergedCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono tabular-nums">
              {mergedCount} merged
            </span>
          )}
        </div>
      </div>

      {/* Fork origin row (main trunk) */}
      <div className="relative pl-12 space-y-0">
        {/* Continuous main trunk line */}
        <svg
          aria-hidden="true"
          className="absolute left-0 top-0 bottom-0 w-12 h-full pointer-events-none"
          viewBox="0 0 48 100"
          preserveAspectRatio="none"
        >
          <line x1="12" y1="0" x2="12" y2="100" stroke={TRUNK_COLOR} strokeWidth="2.5" />
        </svg>

        <div className="relative py-2 flex items-center gap-2">
          <span
            aria-hidden="true"
            className="absolute -left-[41px] top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-[2.5px]"
            style={{ borderColor: TRUNK_COLOR }}
          />
          <p className="text-xs font-bold text-[#0B2545]">
            Main Track — {primaryDepartment}
          </p>
        </div>

        {/* Parallel department branch rows */}
        {branches.map((branch, idx) => {
          const color = BRANCH_COLORS[idx % BRANCH_COLORS.length];
          const isMerged = branch.status === 'merged';

          return (
            <div key={branch.id} className="relative py-2.5">
              {/* Branch fork & optional merge-back SVG curve */}
              <svg
                aria-hidden="true"
                className="absolute -left-12 top-0 w-12 h-full pointer-events-none overflow-visible"
                viewBox="0 0 48 80"
                preserveAspectRatio="none"
              >
                {/* Fork curve from trunk (x=12) out to branch lane (x=34) */}
                <path
                  d="M 12 0 C 12 20, 34 14, 34 40"
                  fill="none"
                  stroke={color}
                  strokeWidth="2.25"
                />
                {/* Vertical branch segment or merge curve back to trunk */}
                {isMerged ? (
                  <path
                    d="M 34 40 C 34 66, 12 60, 12 80"
                    fill="none"
                    stroke={color}
                    strokeWidth="2.25"
                  />
                ) : (
                  <path
                    d="M 34 40 L 34 80"
                    fill="none"
                    stroke={color}
                    strokeWidth="2.25"
                    strokeDasharray="4 3"
                  />
                )}
              </svg>

              {/* Branch node dot (filled for active, double-ring for merged) */}
              {isMerged ? (
                <span
                  aria-hidden="true"
                  className="absolute -left-[22px] top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-[2.5px] flex items-center justify-center shadow-2xs"
                  style={{ borderColor: color }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="absolute -left-[20px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full ring-4 ring-slate-50"
                  style={{ backgroundColor: color }}
                />
              )}

              {/* Branch details card */}
              <div
                className="rounded-xl border bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs"
                style={{ borderColor: isMerged ? '#CBD5E1' : `${color}55` }}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-block w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-bold text-[#0B2545] truncate">
                      {branch.departmentName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        isMerged
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-orange-50 text-[#9A3412] border-orange-200'
                      }`}
                    >
                      {isMerged ? 'Merged • Complete' : 'In Progress'}
                    </span>
                  </div>
                  {branch.note && (
                    <p className="text-xs text-slate-700 leading-snug [overflow-wrap:anywhere]">{branch.note}</p>
                  )}
                  {branch.completionNote && (
                    <p className="text-xs text-emerald-800 [overflow-wrap:anywhere]">
                      {branch.completedBy ? `${branch.completedBy}: ` : ''}{branch.completionNote}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 font-mono">
                    {branch.departmentId} • Assigned {formatShortTime(branch.assignedAt)}
                    {isMerged && branch.completedAt
                      ? ` • Merged ${formatShortTime(branch.completedAt)}`
                      : ''}
                  </p>
                </div>

                {editable && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleMerged?.(branch.id)}
                      className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        isMerged
                          ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                          : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {isMerged ? (
                        <>
                          <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reopen</span>
                        </>
                      ) : (
                        <>
                          <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Merge</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${branch.departmentName} branch`}
                      onClick={() => onRemove?.(branch.id)}
                      className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Main trunk merge destination */}
        <div className="relative py-2 flex items-center gap-2">
          <span
            aria-hidden="true"
            className="absolute -left-[41px] top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full flex items-center justify-center bg-white border-[2.5px]"
            style={{ borderColor: TRUNK_COLOR }}
          >
            {activeCount === 0 && (
              <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
            )}
          </span>
          <p className="text-[11px] font-semibold text-slate-600">
            {activeCount === 0
              ? 'All parallel department tracks merged into main case timeline'
              : `${activeCount} parallel department track${activeCount === 1 ? '' : 's'} running concurrently`}
          </p>
        </div>
      </div>
    </div>
  );
}
