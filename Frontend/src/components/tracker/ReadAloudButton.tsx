import { useCallback, useEffect, useRef, useState } from 'react';
import { SpeakerWaveIcon, StopIcon } from '@heroicons/react/24/outline';
import { API_BASE_URL, ENABLE_BACKEND_API } from '../../config/siteConfig';
import { subscribeSession } from '../../services/authSession';
import type { CaseStatus } from '../../types/domain';

export type TtsTemplateId =
  | 'STATUS_RECEIVED'
  | 'STATUS_ASSIGNED'
  | 'STATUS_IN_PROGRESS'
  | 'STATUS_RESOLVED'
  | 'STATUS_CONFIRMED'
  | 'STATUS_REOPENED';

const TEMPLATE_BY_STATUS: Record<CaseStatus, TtsTemplateId> = {
  Submitted: 'STATUS_RECEIVED',
  Received: 'STATUS_RECEIVED',
  Assigned: 'STATUS_ASSIGNED',
  'In Progress': 'STATUS_IN_PROGRESS',
  Resolved: 'STATUS_RESOLVED',
  Closed: 'STATUS_CONFIRMED',
  Reopened: 'STATUS_REOPENED',
};

const LOCAL_TEMPLATES: Record<'en' | 'hi' | 'mr', Record<TtsTemplateId, string>> = {
  en: {
    STATUS_RECEIVED: 'Your grievance has been received and logged for departmental review.',
    STATUS_ASSIGNED: 'Your grievance has been assigned to the responsible municipal department.',
    STATUS_IN_PROGRESS: 'Your grievance is currently being worked on by the field team.',
    STATUS_RESOLVED:
      'Your grievance has been marked resolved. Please confirm closure or reopen it on this page.',
    STATUS_CONFIRMED: 'Thank you. You confirmed closure of this grievance.',
    STATUS_REOPENED: 'Your grievance has been reopened and escalated for further review.',
  },
  hi: {
    STATUS_RECEIVED: 'आपकी शिकायत प्राप्त हो गई है और विभागीय समीक्षा के लिए दर्ज कर ली गई है।',
    STATUS_ASSIGNED: 'आपकी शिकायत संबंधित नगर विभाग को सौंप दी गई है।',
    STATUS_IN_PROGRESS: 'आपकी शिकायत पर फ़ील्ड टीम द्वारा कार्य किया जा रहा है।',
    STATUS_RESOLVED:
      'आपकी शिकायत को समाधान के रूप में चिह्नित किया गया है। कृपया इस पेज पर पुष्टि करें या पुनः खोलें।',
    STATUS_CONFIRMED: 'धन्यवाद। आपने इस शिकायत के समाधान की पुष्टि कर दी है।',
    STATUS_REOPENED: 'आपकी शिकायत पुनः खोली गई है और आगे की समीक्षा के लिए भेजी गई है।',
  },
  mr: {
    STATUS_RECEIVED: 'तुमची तक्रार प्राप्त झाली असून विभागीय तपासणीसाठी नोंदवली गेली आहे.',
    STATUS_ASSIGNED: 'तुमची तक्रार संबंधित महानगरपालिका विभागाकडे वर्ग करण्यात आली आहे.',
    STATUS_IN_PROGRESS: 'तुमच्या तक्रारीवर क्षेत्र पथकाकडून काम सुरू आहे.',
    STATUS_RESOLVED:
      'तुमची तक्रार निराकरण झालेली म्हणून नोंदवली आहे. कृपया या पृष्ठावर पुष्टी करा किंवा पुन्हा उघडा.',
    STATUS_CONFIRMED: 'धन्यवाद. तुम्ही या तक्रारीच्या निराकरणाची पुष्टी केली आहे.',
    STATUS_REOPENED: 'तुमची तक्रार पुन्हा उघडण्यात आली असून पुढील तपासणीसाठी पाठवली आहे.',
  },
};

const LANG_LOCALE: Record<'en' | 'hi' | 'mr', string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

const LABELS = {
  en: {
    play: 'Listen',
    stop: 'Stop',
    deviceVoice: 'Device voice',
    textOnly: 'Text update only (local audio voices not installed)',
  },
  hi: {
    play: 'सुनें',
    stop: 'रोकें',
    deviceVoice: 'डिवाइस आवाज़',
    textOnly: 'केवल लिखित अपडेट (स्थानीय ऑडियो उपलब्ध नहीं)',
  },
  mr: {
    play: 'ऐका',
    stop: 'थांबवा',
    deviceVoice: 'डिव्हाइस आवाज',
    textOnly: 'फक्त लिखित अपडेट (स्थानिक ऑडिओ उपलब्ध नाही)',
  },
};

interface ReadAloudButtonProps {
  status: CaseStatus;
  language: 'en' | 'hi' | 'mr';
}

export default function ReadAloudButton({ status, language }: ReadAloudButtonProps) {
  const templateId = TEMPLATE_BY_STATUS[status] ?? 'STATUS_RECEIVED';
  const ui = LABELS[language];
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const activeRef = useRef(false);

  const stopSpeech = useCallback(() => {
    activeRef.current = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser synthesis cancel errors
      }
    }
    setSpeaking(false);
  }, []);

  // Cancel speech immediately on unmount, language/status change, or sign-out
  useEffect(() => {
    return () => stopSpeech();
  }, [templateId, language, stopSpeech]);

  useEffect(() => subscribeSession(() => stopSpeech()), [stopSpeech]);

  const handleToggle = async () => {
    if (speaking) {
      stopSpeech();
      return;
    }

    setLoading(true);
    setStatusNote(null);
    let templateText = LOCAL_TEMPLATES[language][templateId];
    let audioAvailable = false;

    if (ENABLE_BACKEND_API) {
      try {
        const res = await fetch(`${API_BASE_URL}/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ templateId, language }),
          signal: AbortSignal.timeout(5000),
        });
        const payload = (await res.json().catch(() => null)) as {
          data?: { text?: string; audioAvailable?: boolean; reason?: string };
        } | null;
        if (res.ok && payload?.data?.text) {
          templateText = payload.data.text;
          audioAvailable = Boolean(payload.data.audioAvailable);
        }
      } catch {
        // Fall back safely to reviewed static status template
      }
    }

    setLoading(false);

    // Strictly use allowlisted status template text — never read private receipts, OTPs, names, or narratives.
    if (!audioAvailable && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(templateText);
        utterance.lang = LANG_LOCALE[language];
        const voices = window.speechSynthesis.getVoices();
        const matchedVoice = voices.find((v) =>
          v.lang.toLowerCase().startsWith(language),
        );
        if (matchedVoice) utterance.voice = matchedVoice;
        utterance.onend = () => {
          if (activeRef.current) setSpeaking(false);
        };
        utterance.onerror = () => {
          if (activeRef.current) {
            setSpeaking(false);
            setStatusNote(ui.textOnly);
          }
        };
        activeRef.current = true;
        setSpeaking(true);
        setStatusNote(`${ui.deviceVoice}: "${templateText}"`);
        window.speechSynthesis.speak(utterance);
        return;
      } catch {
        // Fall through to text-only notice
      }
    }

    setStatusNote(`${ui.textOnly}: "${templateText}"`);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={loading}
        aria-pressed={speaking}
        aria-label={speaking ? ui.stop : `${ui.play} (${ui.deviceVoice})`}
        className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
          speaking
            ? 'bg-[#C2410C] border-[#C2410C] text-white'
            : 'bg-white border-slate-300 text-[#0B2545] hover:bg-slate-50'
        }`}
      >
        {speaking ? (
          <StopIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <SpeakerWaveIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{loading ? '…' : speaking ? ui.stop : ui.play}</span>
        {!speaking && (
          <span className="text-[10px] font-medium text-slate-600">({ui.deviceVoice})</span>
        )}
      </button>
      {statusNote && (
        <p role="status" aria-live="polite" className="text-xs text-slate-700 leading-snug max-w-xl">
          {statusNote}
        </p>
      )}
    </div>
  );
}
