import { useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { api, ApiError } from '../../services/api';

const copy = {
  en: {
    title: 'Private receipt', ticket: 'Ticket ID', unlock: 'Verify receipt',
    save: 'Save both your ticket ID and this secret now. It is shown only once. Enter both on Track Status to view, confirm or reopen. A lost receipt cannot be recovered.',
    saved: 'I saved my ticket ID and receipt', leave: 'End filer access',
    hint: 'Only use this on a trusted device. Access expires in 15 minutes.',
    error: 'Check the ticket ID and receipt, then try again.', limit: 'Too many attempts. Wait one minute.',
  },
  hi: {
    title: 'निजी रसीद', ticket: 'टिकट आईडी', unlock: 'गोपनीय टिकट खोलें',
    save: 'टिकट आईडी और यह गुप्त कोड अभी सहेजें। कोड सिर्फ एक बार दिखेगा। स्थिति देखने, पुष्टि या शिकायत फिर खोलने के लिए दोनों दर्ज करें। खोई रसीद वापस नहीं मिलेगी।',
    saved: 'मैंने टिकट आईडी और रसीद सहेज ली है', leave: 'निजी सत्र समाप्त करें',
    hint: 'विश्वसनीय डिवाइस पर ही खोलें। सत्र 15 मिनट में समाप्त होगा।',
    error: 'टिकट आईडी और रसीद जाँचकर फिर कोशिश करें।', limit: 'कई प्रयास हुए। एक मिनट रुकें।',
  },
  mr: {
    title: 'खाजगी पावती', ticket: 'तिकीट क्रमांक', unlock: 'गोपनीय तिकीट उघडा',
    save: 'तिकीट क्रमांक आणि हा गुप्त कोड आत्ताच जतन करा. कोड फक्त एकदाच दिसेल. स्थिती पाहण्यासाठी, पुष्टीसाठी किंवा तक्रार पुन्हा उघडण्यासाठी दोन्ही द्या. हरवलेली पावती पुन्हा मिळणार नाही.',
    saved: 'मी तिकीट क्रमांक व पावती जतन केली आहे', leave: 'खाजगी सत्र संपवा',
    hint: 'फक्त विश्वासू उपकरणावर उघडा. सत्र 15 मिनिटांत संपेल.',
    error: 'तिकीट क्रमांक आणि पावती तपासून पुन्हा प्रयत्न करा.', limit: 'अनेक प्रयत्न झाले. एक मिनिट थांबा.',
  },
};

export function ReceiptNotice({ secret, saved, onSaved }: {
  secret: string; saved: boolean; onSaved: (saved: boolean) => void;
}) {
  const labels = copy[useApp().language];
  return <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-left text-sm text-amber-950 space-y-2">
    <strong>{labels.title}</strong>
    <code className="block break-all rounded-lg bg-white p-2 font-bold select-all">{secret}</code>
    <p>{labels.save}</p>
    <label className="flex items-center gap-2 font-semibold">
      <input type="checkbox" checked={saved} onChange={event => onSaved(event.target.checked)} />
      {labels.saved}
    </label>
  </section>;
}

export function PrivateAccess({ ticketId, unlocked, onChange }: {
  ticketId: string; unlocked: boolean; onChange: () => void;
}) {
  const { language } = useApp();
  const labels = copy[language];
  const [expanded, setExpanded] = useState(false);
  const action = {
    en: 'Did you file this? Take action',
    hi: 'क्या आपने यह शिकायत दर्ज की थी? कार्रवाई करें',
    mr: 'ही तक्रार तुम्ही नोंदवली होती का? कृती करा',
  }[language];
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      if (unlocked) {
        await api('track/receipt', undefined, 'DELETE');
      } else {
        await api('track/receipt', {
          id: ticketId, receipt: new FormData(form).get('receipt'),
        });
      }
      setExpanded(false);
      onChange();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? labels.limit : labels.error);
    } finally {
      form.reset();
      setBusy(false);
    }
  }
  return <div className="text-sm text-[#0B2545]">
    {!unlocked && <button type="button" aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}
      className="w-full rounded-xl bg-[#C2410C] px-4 py-3 font-bold text-white cursor-pointer">
      {action}
    </button>}
    {(expanded || unlocked) && <form autoComplete="off" onSubmit={submit} className="mt-3 grid gap-3">
      {!unlocked && <>
        <p>{labels.hint}</p>
        <label>{labels.title}<input name="receipt" type="password" autoComplete="off" required maxLength={128}
          className="mt-1 block w-full rounded-lg border border-slate-300 p-2" /></label>
      </>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button disabled={busy} className="rounded-lg bg-[#0B2545] p-3 text-white font-bold">
        {unlocked ? labels.leave : labels.unlock}
      </button>
    </form>}
  </div>;
}
