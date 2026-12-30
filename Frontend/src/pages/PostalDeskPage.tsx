import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowPathIcon,
  ArrowRightOnRectangleIcon,
  CameraIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  InboxStackIcon,
  PhotoIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { useNavigate } from 'react-router-dom';
import { RequireRole } from '../components/shared';
import { api } from '../services/api';
import { API_BASE_URL } from '../config/siteConfig';
import { getSession, logout } from '../services/authSession';
import lokSahayIcon from '../assets/lok-sahay-icon.png';

type PostalStatus =
  | 'QUEUED_OCR'
  | 'OCR_RUNNING'
  | 'PARSING'
  | 'PAUSED_PRIVACY'
  | 'FILED'
  | 'NOT_A_COMPLAINT'
  | 'HANDLED_MANUALLY'
  | 'FAILED';

interface PostalPageRef {
  id: string;
  pageNumber: number;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

interface PostalItem {
  id: string;
  slipCode: string;
  status: PostalStatus;
  isComplaint: boolean | null;
  classificationReason: string | null;
  ocrProvider: string | null;
  ocrModel: string | null;
  ocrConfidence: number | null;
  extractedDraft: {
    categoryId?: string;
    departmentId?: string;
    departmentName?: string;
    subcategory?: string;
    taluka?: string;
    locality?: string;
    citizenLinked?: boolean;
    contactMasked?: string | null;
  } | null;
  grievanceId: string | null;
  grievance?: { id: string; status: string; departmentId: string; priority: string; categoryId: string } | null;
  errorCode: string | null;
  errorMessage: string | null;
  retryCount: number;
  handledAt: string | null;
  imagesPurgedAt: string | null;
  createdAt: string;
  pages: PostalPageRef[];
}

interface ListResponse {
  items: PostalItem[];
  counts: Record<string, number>;
}

type DeskTab = 'scan' | 'manual' | 'queue';

const STATUS_BADGE: Record<PostalStatus, { label: string; cls: string }> = {
  QUEUED_OCR: { label: 'Queued', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  OCR_RUNNING: { label: 'Scanning', cls: 'bg-blue-50 text-blue-900 border-blue-200' },
  PARSING: { label: 'Auto-Filing', cls: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  PAUSED_PRIVACY: { label: 'Privacy Wait', cls: 'bg-amber-50 text-amber-900 border-amber-300' },
  FILED: { label: 'Filed', cls: 'bg-emerald-50 text-emerald-900 border-emerald-300' },
  NOT_A_COMPLAINT: { label: 'Handle Manually', cls: 'bg-orange-50 text-orange-950 border-orange-300' },
  HANDLED_MANUALLY: { label: 'Handled', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  FAILED: { label: 'Scan Failed', cls: 'bg-red-50 text-red-900 border-red-300' },
};

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const el = new Image();
      el.onload = () => {
        URL.revokeObjectURL(url);
        resolve(el);
      };
      el.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Image load failed'));
      };
      el.src = url;
    });
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82),
    );
    if (!blob) return file;
    const cleanName = (file.name || 'scan').replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], cleanName, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export default function PostalDeskPage() {
  const navigate = useNavigate();
  const session = getSession();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<DeskTab>('scan');
  const [selectedPages, setSelectedPages] = useState<Array<{ file: File; previewUrl: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [lastSlip, setLastSlip] = useState<{ slipCode: string; pageCount: number } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [items, setItems] = useState<PostalItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    try {
      const data = await api<ListResponse>('postal/items');
      setItems(data.items);
      setCounts(data.counts);
      setAuthError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session|401|403|authorized/i.test(msg)) {
        setAuthError(
          'Your backend session is missing or expired. Sign out and sign in again with DAK-NANDED-01 or ADM-NANDED-01.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const hasActive = items.some((i) =>
    ['QUEUED_OCR', 'OCR_RUNNING', 'PARSING', 'PAUSED_PRIVACY'].includes(i.status),
  );

  useEffect(() => {
    if (!hasActive) return;
    const timer = window.setInterval(() => void fetchItems(), 4_000);
    return () => window.clearInterval(timer);
  }, [hasActive, fetchItems]);

  const previewUrlsRef = useRef<string[]>([]);
  useEffect(() => {
    previewUrlsRef.current = selectedPages.map((p) => p.previewUrl);
  }, [selectedPages]);
  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const uploadFilesDirect = async (files: File[]) => {
    if (!files.length || uploading) return;
    setUploading(true);
    setUploadError(null);
    setLastSlip(null);
    try {
      const form = new FormData();
      for (const f of files) {
        form.append('pages', f, f.name);
      }
      const res = await fetch(`${API_BASE_URL}/postal/items`, {
        method: 'POST',
        credentials: 'same-origin',
        body: form,
      });
      const json = (await res.json().catch(() => null)) as {
        data?: { slipCode: string; pageCount: number };
        error?: { message?: string };
      } | null;
      if (res.status === 401 || res.status === 403) {
        const msg = 'Your backend session is missing or expired. Sign out and sign in again with DAK-NANDED-01 or ADM-NANDED-01.';
        setAuthError(msg);
        throw new Error(msg);
      }
      if (!res.ok || !json?.data) {
        throw new Error(json?.error?.message || 'Upload failed. Please retry.');
      }
      selectedPages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setSelectedPages([]);
      const slip = { slipCode: json.data.slipCode, pageCount: json.data.pageCount };
      setLastSlip(slip);
      void fetchItems();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setUploadError(null);
    const next: Array<{ file: File; previewUrl: string }> = [];
    for (const raw of Array.from(fileList)) {
      if (selectedPages.length + next.length >= 10) break;
      const compressed = await compressImage(raw);
      next.push({ file: compressed, previewUrl: URL.createObjectURL(compressed) });
    }
    setSelectedPages((prev) => [...prev, ...next]);
  };

  const removePage = (idx: number) => {
    setSelectedPages((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleUpload = async () => {
    await uploadFilesDirect(selectedPages.map((p) => p.file));
  };

  const handleMarkHandled = async (item: PostalItem) => {
    setBusyId(item.id);
    setToast(null);
    try {
      await api(`postal/items/${item.id}/handled`, {}, 'POST');
      setToast({
        tone: 'ok',
        text: `${item.slipCode} marked handled — scan images removed.`,
      });
      await fetchItems();
    } catch (err) {
      setToast({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not mark handled.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRetry = async (item: PostalItem) => {
    setBusyId(item.id);
    setToast(null);
    try {
      await api(`postal/items/${item.id}/retry`, {}, 'POST');
      setToast({ tone: 'ok', text: `${item.slipCode} re-queued for scanning.` });
      await fetchItems();
    } catch (err) {
      setToast({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not retry item.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const manualItems = items.filter((i) => i.status === 'NOT_A_COMPLAINT');
  const queueItems = items.filter((i) => i.status !== 'NOT_A_COMPLAINT');
  const manualCount = counts.NOT_A_COMPLAINT ?? manualItems.length;
  const processingCount =
    (counts.QUEUED_OCR ?? 0) +
    (counts.OCR_RUNNING ?? 0) +
    (counts.PARSING ?? 0) +
    (counts.PAUSED_PRIVACY ?? 0);

  const handleSignOut = () => {
    logout();
    navigate('/');
  };

  return (
    <RequireRole allowedRoles={['postal_desk', 'admin']}>
      <div className="min-h-[100dvh] bg-[#F7F9FC] flex flex-col font-sans text-slate-900">
        {/* Compact mobile-first header */}
        <header className="sticky top-0 z-30 bg-[#0B2545] text-white border-b-4 border-[#C2410C] px-4 py-3">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0">
                <img src={lokSahayIcon} alt="" className="h-6 w-auto object-contain" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold leading-tight truncate">
                  Inward Mail Desk
                </h1>
                <p className="text-[11px] text-slate-300 truncate">
                  {session?.user_id ?? 'Nanded Municipal Corporation'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchItems()}
                aria-label="Refresh mail list"
                className="min-h-[40px] min-w-[40px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <ArrowPathIcon className={`w-4 h-4 ${hasActive ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[40px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRightOnRectangleIcon className="w-4 h-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-5 pt-4 pb-24 space-y-4">
          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-3 text-xs font-semibold text-red-900 flex flex-wrap items-center justify-between gap-2"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Sign Out &amp; Re-login
              </button>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
                toast.tone === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-red-300 bg-red-50 text-red-900'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss"
                className="p-1 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: SCAN */}
          {tab === 'scan' && (
            <section className="space-y-4">
              {lastSlip && (
                <div
                  role="status"
                  className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-emerald-950 space-y-1"
                >
                  <div className="flex items-center gap-2 text-sm font-extrabold">
                    <CheckCircleIcon className="w-5 h-5 text-emerald-700" />
                    <span>Queued for OCR &amp; Auto-Filing</span>
                  </div>
                  <p className="text-xs text-emerald-900">
                    Write this slip code on the letter for reference:
                  </p>
                  <p className="text-3xl font-black font-mono tracking-wider text-[#0B2545] pt-1">
                    {lastSlip.slipCode}
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    {lastSlip.pageCount} page{lastSlip.pageCount === 1 ? '' : 's'} saved securely.
                    Complaints are auto-routed to the nearest department. Non-complaints will appear in{' '}
                    <strong>Manual</strong>.
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#0B2545]">Scan Inward Letter</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Take clear photos of every page. Personal details are masked automatically;
                    phone numbers are kept only for citizen tracking and updates.
                  </p>
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[60px] rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm inline-flex items-center justify-center gap-2.5 shadow-sm cursor-pointer"
                  >
                    <CameraIcon className="w-5 h-5" />
                    <span>Capture with Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[60px] rounded-xl border-2 border-[#0B2545] bg-white hover:bg-slate-50 text-[#0B2545] font-bold text-sm inline-flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <PhotoIcon className="w-5 h-5" />
                    <span>Pick from Gallery / PDF</span>
                  </button>
                </div>

                {selectedPages.length > 0 && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                      {selectedPages.map((p, idx) => (
                        <div
                          key={p.previewUrl}
                          className="relative rounded-xl border border-slate-200 overflow-hidden bg-slate-100 aspect-[3/4]"
                        >
                          {p.file.type === 'application/pdf' ? (
                            <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center">
                              <DocumentTextIcon className="w-7 h-7 text-[#0B2545]" />
                              <span className="text-[10px] font-bold text-slate-700 mt-1 break-all line-clamp-2">
                                {p.file.name}
                              </span>
                            </div>
                          ) : (
                            <img
                              src={p.previewUrl}
                              alt={`Page ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#0B2545]/85 text-white text-[10px] font-bold">
                            P{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => removePage(idx)}
                            aria-label={`Remove page ${idx + 1}`}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleUpload()}
                      disabled={uploading}
                      className="w-full min-h-[52px] rounded-xl bg-[#0B2545] hover:bg-[#102E54] disabled:opacity-60 text-white font-extrabold text-sm cursor-pointer"
                    >
                      {uploading
                        ? 'Uploading & Queueing…'
                        : `Submit ${selectedPages.length} Page${selectedPages.length === 1 ? '' : 's'} for OCR`}
                    </button>
                  </div>
                )}

                {uploadError && (
                  <p role="alert" className="text-xs font-semibold text-red-700">
                    {uploadError}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* TAB 2: MANUAL (NON-COMPLAINTS ONLY) */}
          {tab === 'manual' && (
            <section className="space-y-3">
              <div className="px-1">
                <h2 className="text-base font-extrabold text-[#0B2545]">
                  Handle Traditionally ({manualItems.length})
                </h2>
                <p className="text-xs text-slate-600">
                  These letters are not civic complaints. Route them physically and mark handled to
                  delete their scan images.
                </p>
              </div>

              {loading && (
                <p className="text-xs text-slate-500 p-4 text-center">Loading…</p>
              )}

              {!loading && manualItems.length === 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-500">
                  No non-complaint letters waiting right now.
                </div>
              )}

              {manualItems.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-orange-300 bg-white p-4 shadow-2xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-black font-mono text-[#0B2545]">{item.slipCode}</p>
                      <p className="text-xs text-slate-700 mt-0.5">
                        {item.classificationReason || 'Not a civic complaint.'}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full border text-[11px] font-bold bg-orange-50 text-orange-950 border-orange-300 shrink-0">
                      Handle Manually
                    </span>
                  </div>

                  {item.pages.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {item.pages.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPreviewUrl(p.url)}
                          className="shrink-0 w-16 h-20 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 cursor-pointer"
                        >
                          <img src={p.url} alt={`Page ${p.pageNumber}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleMarkHandled(item)}
                    disabled={busyId === item.id}
                    className="w-full min-h-[44px] rounded-xl bg-[#0B2545] hover:bg-[#102E54] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                  >
                    {busyId === item.id ? 'Purging Scan…' : 'Mark Handled (Deletes Scan)'}
                  </button>
                </article>
              ))}
            </section>
          )}

          {/* TAB 3: QUEUE & FILED */}
          {tab === 'queue' && (
            <section className="space-y-3">
              <div className="px-1">
                <h2 className="text-base font-extrabold text-[#0B2545]">
                  Queue &amp; Auto-Filed ({queueItems.length})
                </h2>
                <p className="text-xs text-slate-600">
                  Complaints are automatically parsed, PII-masked, and routed to the nearest
                  department.
                </p>
              </div>

              {!loading && queueItems.length === 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-500">
                  No scanned letters yet.
                </div>
              )}

              {queueItems.map((item) => {
                const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.QUEUED_OCR;
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-black font-mono text-[#0B2545]">
                          {item.slipCode}
                        </p>
                        {item.grievanceId && (
                          <p className="text-xs font-bold text-emerald-800">
                            Ticket: <span className="font-mono">{item.grievanceId}</span>
                            {item.grievance?.status ? ` · ${item.grievance.status}` : ''}
                          </p>
                        )}
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>

                    {item.classificationReason && (
                      <p className="text-xs text-slate-700">{item.classificationReason}</p>
                    )}

                    {item.extractedDraft?.citizenLinked && (
                      <p className="text-[11px] font-semibold text-emerald-800">
                        Citizen tracking linked ({item.extractedDraft.contactMasked ?? 'mobile verified'}) — receipt update sent.
                      </p>
                    )}

                    {item.errorMessage && (
                      <p className="text-xs font-medium text-red-700 flex items-start gap-1.5">
                        <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{item.errorMessage}</span>
                      </p>
                    )}

                    {item.pages.length > 0 && (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {item.pages.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPreviewUrl(p.url)}
                            aria-label={`View page ${p.pageNumber} of ${item.slipCode}`}
                            className="shrink-0 w-16 h-20 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 cursor-pointer"
                          >
                            <img src={p.url} alt={`Page ${p.pageNumber}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}

                    {item.imagesPurgedAt && (
                      <p className="text-[11px] text-slate-500">
                        Scan images purged after closure/handling.
                      </p>
                    )}

                    {['FAILED', 'PAUSED_PRIVACY'].includes(item.status) && (
                      <button
                        type="button"
                        onClick={() => void handleRetry(item)}
                        disabled={busyId === item.id}
                        className="min-h-[40px] px-4 rounded-xl border border-[#0B2545] bg-white hover:bg-slate-50 text-[#0B2545] text-xs font-bold cursor-pointer"
                      >
                        {busyId === item.id ? 'Retrying…' : 'Retry'}
                      </button>
                    )}
                  </article>
                );
              })}
            </section>
          )}
        </main>

        {/* Bottom 3-tab navigation bar (NO Details tab) */}
        <nav
          aria-label="Inward mail navigation"
          className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-2 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="max-w-3xl mx-auto grid grid-cols-3 h-16">
            <button
              type="button"
              onClick={() => setTab('scan')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
                tab === 'scan' ? 'text-[#C2410C]' : 'text-slate-600'
              }`}
            >
              <CameraIcon className="w-5 h-5" />
              <span>Scan</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('manual')}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
                tab === 'manual' ? 'text-[#C2410C]' : 'text-slate-600'
              }`}
            >
              <ExclamationTriangleIcon className="w-5 h-5" />
              <span>Manual</span>
              {manualCount > 0 && (
                <span className="absolute top-2 right-[22%] min-w-[18px] h-[18px] px-1 rounded-full bg-[#C2410C] text-white text-[10px] font-black flex items-center justify-center">
                  {manualCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
                tab === 'queue' ? 'text-[#C2410C]' : 'text-slate-600'
              }`}
            >
              <InboxStackIcon className="w-5 h-5" />
              <span>Queue</span>
              {processingCount > 0 && (
                <span className="absolute top-2 right-[22%] min-w-[18px] h-[18px] px-1 rounded-full bg-[#0B2545] text-white text-[10px] font-black flex items-center justify-center">
                  {processingCount}
                </span>
              )}
            </button>
          </div>
        </nav>

        {/* Full-screen zoomable scan preview */}
        {previewUrl && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
            onClick={() => setPreviewUrl(null)}
          >
            <button
              type="button"
              aria-label="Close preview"
              onClick={() => setPreviewUrl(null)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white text-slate-900 flex items-center justify-center cursor-pointer"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
            <img
              src={previewUrl}
              alt="Scanned letter preview"
              className="max-w-full max-h-[88dvh] object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </div>
    </RequireRole>
  );
}
