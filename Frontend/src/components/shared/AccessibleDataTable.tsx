import type { ReactNode } from 'react';
import { SkeletonTable } from './Skeleton';

export interface ColumnDef<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'center' | 'right';
  mobileLabel?: string;
  hideOnMobile?: boolean;
  headerClassName?: string;
  cellClassName?: string;
}

export interface AccessibleDataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  rowKey: (row: T) => string;
  caption: string;
  onRowClick?: (row: T) => void;
  mobileTitle?: (row: T) => ReactNode;
  emptyState?: ReactNode;
  isLoading?: boolean;
  className?: string;
}

export default function AccessibleDataTable<T>({
  columns,
  data,
  rowKey,
  caption,
  onRowClick,
  mobileTitle,
  emptyState,
  isLoading = false,
  className = '',
}: AccessibleDataTableProps<T>) {
  if (isLoading) {
    return <SkeletonTable rows={5} />;
  }

  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  const alignClass = (align?: 'left' | 'center' | 'right') => {
    if (align === 'right') return 'text-right';
    if (align === 'center') return 'text-center';
    return 'text-left';
  };

  return (
    <div className={className}>
      {/* Desktop Table */}
      <div className="hidden md:block rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={`px-4 py-3 text-xs font-bold text-slate-700 uppercase tracking-wide ${alignClass(
                      col.align,
                    )} ${col.headerClassName ?? ''}`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.map((row) => {
                const key = rowKey(row);
                const interactive = Boolean(onRowClick);
                return (
                  <tr
                    key={key}
                    onClick={interactive ? () => onRowClick?.(row) : undefined}
                    onKeyDown={
                      interactive
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onRowClick?.(row);
                            }
                          }
                        : undefined
                    }
                    tabIndex={interactive ? 0 : undefined}
                    role={interactive ? 'button' : undefined}
                    className={`transition-colors ${
                      interactive
                        ? 'hover:bg-blue-50/60 focus-visible:outline-2 focus-visible:outline-[#0B2545] focus-visible:-outline-offset-2 focus-visible:bg-blue-50 cursor-pointer'
                        : ''
                    }`}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3.5 text-slate-800 align-middle ${alignClass(
                          col.align,
                        )} ${col.cellClassName ?? ''}`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Stacked Card Mode */}
      <div className="md:hidden space-y-3" role="list" aria-label={caption}>
        {data.map((row) => {
          const key = rowKey(row);
          const interactive = Boolean(onRowClick);
          const visibleColumns = columns.filter((col) => !col.hideOnMobile);

          return (
            <div
              key={key}
              role="listitem"
              onClick={interactive ? () => onRowClick?.(row) : undefined}
              onKeyDown={
                interactive
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onRowClick?.(row);
                      }
                    }
                  : undefined
              }
              tabIndex={interactive ? 0 : undefined}
              className={`rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5 shadow-xs ${
                interactive
                  ? 'active:bg-blue-50/70 hover:border-blue-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]'
                  : ''
              }`}
            >
              {mobileTitle && (
                <div className="pb-2.5 border-b border-slate-200/80 font-bold text-sm text-[#0B2545]">
                  {mobileTitle(row)}
                </div>
              )}
              <dl className="divide-y divide-slate-200/70">
                {visibleColumns.map((col) => (
                  <div
                    key={col.key}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-2 last:pb-0.5 text-xs"
                  >
                    <dt className="font-semibold text-slate-500 shrink-0">
                      {col.mobileLabel ?? col.header}
                    </dt>
                    <dd className="text-right text-slate-900 min-w-0 break-words">
                      {col.render(row)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>
    </div>
  );
}
