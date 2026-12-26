import { Loader2 } from 'lucide-react';
import digiLockerIcon from '../../assets/document_icon.3y218fl_b07x7-extractpics.webp';

interface DigiLockerButtonProps {
  label: string;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function renderStyledLabel(label: string) {
  const token = 'DigiLocker';
  const idx = label.indexOf(token);
  if (idx === -1) return label;
  return (
    <>
      {label.slice(0, idx)}
      <span className="font-bold text-[#6433FA]">{token}</span>
      {label.slice(idx + token.length)}
    </>
  );
}

export default function DigiLockerButton({
  label,
  loading = false,
  disabled = false,
  onClick,
}: DigiLockerButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className="w-full min-h-[46px] px-4 py-2.5 rounded-full border border-[#0B2545] bg-white hover:bg-slate-50 active:scale-[0.985] text-[#0B2545] text-sm font-semibold inline-flex items-center justify-center gap-3 shadow-[0_1px_2px_rgba(11,37,69,0.05)] transition-[background-color,transform,box-shadow] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/30 focus-visible:ring-offset-1 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#0B2545]" aria-hidden="true" />
      ) : (
        <img
          src={digiLockerIcon}
          alt=""
          aria-hidden="true"
          className="h-6 w-auto object-contain shrink-0 select-none"
          draggable={false}
        />
      )}
      <span>{renderStyledLabel(label)}</span>
    </button>
  );
}
