import { useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileImage,
  FileText,
  Loader2,
  Paperclip,
  Upload,
  X,
} from 'lucide-react';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { api } from '../../services/api';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 10;
const ALLOWED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'pdf',
  'doc',
  'docx',
  'txt',
]);

export interface CaseAttachmentItem {
  id: string;
  name: string;
}

interface CaseEvidencePanelProps {
  caseId: string;
  initialAttachments: CaseAttachmentItem[];
  embedded?: boolean;
  required?: boolean;
  onUploaded?: (added: CaseAttachmentItem[]) => void;
  onAttachmentsChange?: (all: CaseAttachmentItem[]) => void;
}

function isImageFile(name: string): boolean {
  return /\.(jpe?g|png|webp|gif)$/i.test(name);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function hasAllowedExtension(name: string): boolean {
  const parts = name.toLowerCase().split('.');
  if (parts.length < 2) return false;
  return ALLOWED_EXTENSIONS.has(parts[parts.length - 1]);
}

export default function CaseEvidencePanel({
  caseId,
  initialAttachments,
  embedded = false,
  required = false,
  onUploaded,
  onAttachmentsChange,
}: CaseEvidencePanelProps) {
  const [attachments, setAttachments] = useState<CaseAttachmentItem[]>(initialAttachments);
  const [prevCaseId, setPrevCaseId] = useState(caseId);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );
  const inputRef = useRef<HTMLInputElement>(null);

  if (prevCaseId !== caseId) {
    setPrevCaseId(caseId);
    setAttachments(initialAttachments);
    setPendingFiles([]);
    setFeedback(null);
  }

  const stageFiles = (incoming: FileList | File[]) => {
    setFeedback(null);
    const next: File[] = [...pendingFiles];
    const rejected: string[] = [];

    for (const file of Array.from(incoming)) {
      if (next.length >= MAX_FILES) {
        rejected.push(`Limit of ${MAX_FILES} files per upload reached`);
        break;
      }
      if (!hasAllowedExtension(file.name)) {
        rejected.push(`${file.name} (unsupported type)`);
        continue;
      }
      if (file.size === 0) {
        rejected.push(`${file.name} (empty file)`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        rejected.push(`${file.name} (exceeds 5 MB)`);
        continue;
      }
      const duplicate = next.some(
        (existing) => existing.name === file.name && existing.size === file.size
      );
      if (!duplicate) {
        next.push(file);
      }
    }

    setPendingFiles(next);
    if (rejected.length > 0) {
      setFeedback({
        type: 'error',
        text: `Skipped: ${rejected.join(', ')}. Allowed: JPG, PNG, WebP, GIF, PDF, DOC, DOCX, TXT (max 5 MB each).`,
      });
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (uploading) return;
    if (e.dataTransfer.files?.length) {
      stageFiles(e.dataTransfer.files);
    }
  };

  const removePendingFile = (idx: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
    if (feedback?.type === 'error') setFeedback(null);
  };

  const handleUpload = async () => {
    if (pendingFiles.length === 0 || uploading) return;
    setUploading(true);
    setFeedback(null);

    if (!ENABLE_BACKEND_API) {
      const added: CaseAttachmentItem[] = pendingFiles.map((file, idx) => ({
        id: `local-${Date.now()}-${idx}`,
        name: file.name,
      }));
      const nextList = [...attachments, ...added];
      setAttachments(nextList);
      setPendingFiles([]);
      setUploading(false);
      setFeedback({
        type: 'success',
        text: `Uploaded ${added.length} evidence file(s) in local preview mode.`,
      });
      onUploaded?.(added);
      onAttachmentsChange?.(nextList);
      return;
    }

    try {
      const formData = new FormData();
      formData.append('grievanceId', caseId);
      for (const file of pendingFiles) {
        formData.append('files', file);
      }
      const result = await api<{ attachments: CaseAttachmentItem[] }>(
        'officer/attachment',
        formData
      );
      const added = result.attachments ?? [];
      const nextList = [...attachments, ...added];
      setAttachments(nextList);
      setPendingFiles([]);
      setFeedback({
        type: 'success',
        text: `Uploaded ${added.length} evidence file(s) to ${caseId}.`,
      });
      onUploaded?.(added);
      onAttachmentsChange?.(nextList);
    } catch (error) {
      setFeedback({
        type: 'error',
        text:
          error instanceof Error && error.message
            ? error.message
            : 'Could not upload evidence files. Please retry.',
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <section
      aria-labelledby="case-evidence-heading"
      className={
        embedded
          ? 'rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3'
          : 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="w-4 h-4 text-[#0B2545]" aria-hidden="true" />
          <h2
            id="case-evidence-heading"
            className={
              embedded
                ? 'text-xs font-extrabold uppercase tracking-wider text-[#0B2545]'
                : 'text-base font-extrabold text-[#0B2545]'
            }
          >
            Evidence &amp; Attachments
            {required && <span className="ml-1 text-[#C2410C]">*</span>}
          </h2>
        </div>
        <span
          className={`text-xs font-semibold tabular-nums ${
            required && attachments.length === 0 ? 'text-[#C2410C]' : 'text-slate-600'
          }`}
        >
          {attachments.length} {attachments.length === 1 ? 'file' : 'files'} attached
        </span>
      </div>

      {/* Existing attachments list */}
      {attachments.length > 0 ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
          {attachments.map((file) => {
            const ImageIcon = isImageFile(file.name) ? FileImage : FileText;
            const downloadHref = ENABLE_BACKEND_API && !file.id.startsWith('local-')
              ? `/api/officer/attachment?id=${encodeURIComponent(file.id)}`
              : null;

            return (
              <li
                key={file.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 min-w-0"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ImageIcon
                    className={`w-4 h-4 shrink-0 ${
                      isImageFile(file.name) ? 'text-[#C2410C]' : 'text-[#0B2545]'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className="text-xs sm:text-sm font-medium text-slate-800 truncate"
                    title={file.name}
                  >
                    {file.name}
                  </span>
                </div>

                {downloadHref ? (
                  <a
                    href={downloadHref}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B2545] whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                ) : (
                  <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
                    Attached
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-slate-500">
          No attachments yet. Upload field inspection photos, reports, or verification documents below.
        </p>
      )}

      {/* Drag & drop / browse uploader */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
          dragActive
            ? 'border-[#C2410C] bg-orange-50/50'
            : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
        }`}
      >
        <input
          ref={inputRef}
          id="officer-evidence-upload"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.txt"
          disabled={uploading}
          onChange={(e) => {
            if (e.target.files?.length) stageFiles(e.target.files);
          }}
          className="sr-only"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-[#0B2545] flex items-center justify-center shrink-0">
              <Upload className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#0B2545]">
                Add evidence images or documents
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                JPG, PNG, WebP, GIF, PDF, DOC, DOCX, TXT • Max 5 MB per file
              </p>
            </div>
          </div>

          <label
            htmlFor="officer-evidence-upload"
            className={`min-h-[40px] px-3.5 py-2 rounded-lg border border-[#0B2545] bg-white hover:bg-slate-50 text-[#0B2545] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              uploading ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Browse Files</span>
          </label>
        </div>

        {/* Staged files preview */}
        {pendingFiles.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-200 space-y-2">
            <ul className="space-y-1.5">
              {pendingFiles.map((file, idx) => (
                <li
                  key={`${file.name}-${file.size}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-1.5 min-w-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isImageFile(file.name) ? (
                      <FileImage className="w-3.5 h-3.5 text-[#C2410C] shrink-0" aria-hidden="true" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[#0B2545] shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-xs font-medium text-slate-800 truncate" title={file.name}>
                      {file.name}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {formatBytes(file.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => removePendingFile(idx)}
                    aria-label={`Remove ${file.name}`}
                    className="p-1 rounded text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={uploading}
                onClick={handleUpload}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {uploading
                    ? 'Uploading...'
                    : `Upload ${pendingFiles.length} ${pendingFiles.length === 1 ? 'File' : 'Files'}`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline feedback */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
            feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </section>
  );
}
