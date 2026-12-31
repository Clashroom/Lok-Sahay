import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import type { Language } from '../../context/AppContext';
import type { PublicCivicAlert } from '../../types/civicPulse';
import type { CivicPulseStrings } from '../../config/civicPulseI18n';

export interface CivicAlertDetailsProps {
  alert: PublicCivicAlert;
  language: Language;
  copy: CivicPulseStrings;
  onBack: () => void;
}

function formatDateTime(iso: string, language: Language): string {
  try {
    const locale = language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-IN';
    return new Date(iso).toLocaleString(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export default function CivicAlertDetails({
  alert,
  language,
  copy,
  onBack,
}: CivicAlertDetailsProps) {
  return (
    <div className="flex flex-col h-full min-h-0 pl-4 sm:pl-6">
      <button
        type="button"
        onClick={onBack}
        className="self-start inline-flex items-center gap-1.5 min-h-[36px] text-xs font-semibold text-[#C2410C] hover:text-[#9A3412] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/30 rounded cursor-pointer mb-2"
      >
        <ArrowLeftIcon className="w-3.5 h-3.5" strokeWidth={2.4} aria-hidden="true" />
        <span>{copy.backToAlerts}</span>
      </button>

      <div className="civic-pulse-scroll overflow-y-auto flex-1 min-h-0 pr-2 -mr-1 space-y-3">
        <div className="space-y-1">
          <h2 className="font-heading text-[20px] sm:text-[22px] font-bold text-[#0B2545] leading-snug">
            {alert.title}
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            {alert.description}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-3 border-t border-[#CBD5E1] text-xs">
          <div>
            <dt className="text-[#475569] font-medium">{copy.detailLocality}</dt>
            <dd className="text-[#0B2545] font-semibold mt-0.5">{alert.locality}</dd>
          </div>
          <div>
            <dt className="text-[#475569] font-medium">{copy.detailDepartment}</dt>
            <dd className="text-[#0B2545] font-semibold mt-0.5">{alert.department}</dd>
          </div>
          <div>
            <dt className="text-[#475569] font-medium">{copy.detailStatus}</dt>
            <dd className="text-[#0B2545] font-semibold mt-0.5">
              {alert.status === 'ACTIVE' ? copy.detailStatusActive : copy.detailStatusResolved}
            </dd>
          </div>
          <div>
            <dt className="text-[#475569] font-medium">{copy.detailSeverity}</dt>
            <dd className="text-[#9A3412] font-semibold mt-0.5">
              {copy.severityLabels[alert.severity]}
            </dd>
          </div>
          <div>
            <dt className="text-[#475569] font-medium">{copy.detailPublished}</dt>
            <dd className="text-[#0B2545] font-medium mt-0.5">
              {formatDateTime(alert.publishedAt, language)}
            </dd>
          </div>
          <div>
            <dt className="text-[#475569] font-medium">{copy.detailLastVerified}</dt>
            <dd className="text-[#0B2545] font-medium mt-0.5">
              {formatDateTime(alert.updatedAt, language)}
            </dd>
          </div>
          {alert.expectedRestorationAt && (
            <div className="col-span-2">
              <dt className="text-[#475569] font-medium">{copy.detailExpectedRestoration}</dt>
              <dd className="text-[#0B2545] font-semibold mt-0.5">
                {formatDateTime(alert.expectedRestorationAt, language)}
              </dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}
