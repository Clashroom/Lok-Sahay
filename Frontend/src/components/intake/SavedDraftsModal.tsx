import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../../context/AppContext';
import type { SavedIntakeDraft } from '../../hooks/useIntakeDraft';
import { getCategoryById } from '../../services/dataRepo';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';

interface SavedDraftsModalProps {
  open: boolean;
  drafts: SavedIntakeDraft[];
  language: Language;
  onClose: () => void;
  onLoad: (draft: SavedIntakeDraft) => void;
  onDelete: (draftId: string) => void;
}

const MODAL_COPY: Record<
  Language,
  {
    title: string;
    subtitle: string;
    closeLabel: string;
    emptyTitle: string;
    emptyDesc: string;
    cancelBtn: string;
    loadBtn: string;
    deleteLabel: string;
    selectedLabel: string;
    privacyNote: string;
    langTag: Record<Language, string>;
  }
> = {
  en: {
    title: 'Saved Grievance Drafts',
    subtitle: 'Choose a draft from your account to continue filing where you left off.',
    closeLabel: 'Close saved drafts dialog',
    emptyTitle: 'No saved drafts yet',
    emptyDesc:
      'Use "Save Draft" while filling out a grievance to keep a screened copy here for later.',
    cancelBtn: 'Cancel',
    loadBtn: 'Load Draft',
    deleteLabel: 'Delete draft',
    selectedLabel: 'Selected',
    privacyNote: 'Only non-sensitive, masked drafts are saved in this browser.',
    langTag: { en: 'EN', hi: 'हिन्दी', mr: 'मराठी' },
  },
  hi: {
    title: 'सहेजे गए शिकायत ड्राफ्ट',
    subtitle: 'जहाँ आपने छोड़ा था वहीं से आगे बढ़ने के लिए अपने खाते का कोई ड्राफ्ट चुनें।',
    closeLabel: 'सहेजे गए ड्राफ्ट विंडो बंद करें',
    emptyTitle: 'अभी कोई सहेजा गया ड्राफ्ट नहीं है',
    emptyDesc:
      'शिकायत भरते समय "ड्राफ्ट सहेजें" का उपयोग करें ताकि आप बाद में उसे यहाँ से लोड कर सकें।',
    cancelBtn: 'रद्द करें',
    loadBtn: 'ड्राफ्ट लोड करें',
    deleteLabel: 'ड्राफ्ट हटाएँ',
    selectedLabel: 'चयनित',
    privacyNote: 'इस ब्राउज़र में केवल सुरक्षित और मास्क्ड ड्राफ्ट सहेजे जाते हैं।',
    langTag: { en: 'EN', hi: 'हिन्दी', mr: 'मराठी' },
  },
  mr: {
    title: 'जतन केलेले तक्रार मसुदे',
    subtitle: 'तुम्ही जिथे थांबला होतात तिथून पुढे जाण्यासाठी तुमच्या खात्यातील मसुदा निवडा.',
    closeLabel: 'जतन केलेले मसुदे विंडो बंद करा',
    emptyTitle: 'अद्याप कोणताही जतन केलेला मसुदा नाही',
    emptyDesc:
      'तक्रार भरताना "मसुदा जतन करा" वापरा जेणेकरून तो नंतर येथून लोड करता येईल.',
    cancelBtn: 'रद्द करा',
    loadBtn: 'मसुदा लोड करा',
    deleteLabel: 'मसुदा हटवा',
    selectedLabel: 'निवडलेला',
    privacyNote: 'या ब्राउझरमध्ये फक्त सुरक्षित आणि मास्क्ड मसुदे जतन केले जातात.',
    langTag: { en: 'EN', hi: 'हिन्दी', mr: 'मराठी' },
  },
};

const PRIORITY_STYLE: Record<string, string> = {
  CRITICAL: 'bg-red-50 text-red-800 border-red-200',
  HIGH: 'bg-orange-50 text-[#9A3412] border-orange-200',
  MEDIUM: 'bg-amber-50 text-amber-900 border-amber-200',
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
};

function formatDraftDate(iso: string): string {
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

export default function SavedDraftsModal({
  open,
  drafts,
  language,
  onClose,
  onLoad,
  onDelete,
}: SavedDraftsModalProps) {
  const prefersReduced = useReducedMotion();
  const copy = MODAL_COPY[language];
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const effectiveSelectedId =
    selectedId && drafts.some((d) => d.id === selectedId)
      ? selectedId
      : (drafts[0]?.id ?? null);

  const selectedDraft = drafts.find((d) => d.id === effectiveSelectedId) ?? null;

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      dialogRef.current?.focus();
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2, ease: CIVIC_EASE }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="saved-drafts-modal-title"
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
            className="relative w-full max-w-xl max-h-[88dvh] flex flex-col bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden focus:outline-none"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-[#102E54] text-white flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <FolderOpen className="w-5 h-5 text-orange-300" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="saved-drafts-modal-title"
                    className="font-heading text-lg font-bold leading-snug"
                  >
                    {copy.title}
                  </h2>
                  <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                    {copy.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={copy.closeLabel}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full text-slate-200 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Body: Draft List or Empty State */}
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-3">
              {drafts.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 space-y-2.5">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center">
                    <FileText className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3 className="text-sm font-bold text-[#0B2545]">{copy.emptyTitle}</h3>
                  <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                    {copy.emptyDesc}
                  </p>
                </div>
              ) : (
                <div role="radiogroup" aria-label={copy.title} className="space-y-2.5">
                  {drafts.map((draft) => {
                    const isSelected = draft.id === effectiveSelectedId;
                    const cat = draft.categoryId ? getCategoryById(draft.categoryId) : undefined;
                    const locText = [draft.locality, draft.taluka].filter(Boolean).join(', ');
                    return (
                      <div
                        key={draft.id}
                        role="radio"
                        tabIndex={0}
                        aria-checked={isSelected}
                        onClick={() => setSelectedId(draft.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId(draft.id);
                          }
                        }}
                        className={`group rounded-2xl border p-4 transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 ${
                          isSelected
                            ? 'border-[#C2410C] bg-orange-50/45 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'border-[#C2410C] bg-[#C2410C] text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                              aria-hidden="true"
                            >
                              {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                            </span>
                            <div className="min-w-0 space-y-1">
                              <p className="text-sm font-bold text-[#0B2545] truncate">
                                {draft.title}
                              </p>
                              {draft.description.trim() && (
                                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                                  {draft.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-label={`${copy.deleteLabel}: ${draft.title}`}
                            title={copy.deleteLabel}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(draft.id);
                            }}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-3 pl-7 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {cat && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-semibold text-[#0B2545]">
                              {cat.category_id}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md border font-semibold ${
                              PRIORITY_STYLE[draft.priority] ?? PRIORITY_STYLE.MEDIUM
                            }`}
                          >
                            {draft.priority}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-medium text-slate-600">
                            {copy.langTag[draft.detectedLanguage] ?? 'EN'}
                          </span>
                          {locText && (
                            <span className="inline-flex items-center gap-1 text-slate-600 ml-0.5">
                              <MapPin className="w-3 h-3 text-[#C2410C] shrink-0" aria-hidden="true" />
                              <span className="truncate max-w-[160px]">{locText}</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-slate-500 ml-auto font-mono">
                            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {formatDraftDate(draft.updatedAt)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-[11px] text-slate-500 pt-1">{copy.privacyNote}</p>
            </div>

            {/* Footer with Load Draft CTA */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                {copy.cancelBtn}
              </button>
              <button
                type="button"
                disabled={!selectedDraft}
                onClick={() => {
                  if (selectedDraft) onLoad(selectedDraft);
                }}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.loadBtn}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
