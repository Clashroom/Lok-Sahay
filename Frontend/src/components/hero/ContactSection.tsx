import { api } from '../../services/api';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  MailIcon,
  PhoneIcon,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ContactCard } from '@/components/ui/contact-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PhoneCallGovIcon } from '@/components/icons/GovIcons';
import { CONTACT_CHANNELS } from '@/config/siteConfig';
import { useApp } from '@/context/AppContext';
import { CIVIC_EASE, CIVIC_VIEWPORT } from '@/lib/motion';

export default function ContactSection() {
  const { language, t } = useApp();
  const cs = t.hero.contactSection;
  const contactModal = t.modals.contact;
  const prefersReduced = useReducedMotion();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});

  const handleCopyEmail = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(contactModal.emailAddress);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Do not show false "Copied" feedback if clipboard permission is denied.
    }
  };

  const [reference, setReference] = useState('');
  const [pending, setPending] = useState(false);
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: { name?: string; phone?: string } = {};
    const cleanName = name.trim();
    const digits = phone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      nextErrors.name =
        language === 'hi'
          ? 'कृपया अपना पूरा नाम लिखें (कम से कम 2 अक्षर)।'
          : language === 'mr'
            ? 'कृपया तुमचे पूर्ण नाव लिहा (किमान 2 अक्षरे).'
            : 'Please enter your full name (at least 2 characters).';
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      nextErrors.phone =
        language === 'hi'
          ? 'कृपया 10 अंकों का मान्य मोबाइल नंबर दर्ज करें।'
          : language === 'mr'
            ? 'कृपया वैध 10-अंकी मोबाईल क्रमांक प्रविष्ट करा.'
            : 'Please enter a valid 10-digit mobile number.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setSubmitted(false);
      return;
    }

    setErrors({});
    if (ENABLE_BACKEND_API) {
      setPending(true);
      try {
        const result = await api<{ id: string }>('callbacks', { name: cleanName, phone: digits, topic });
        setReference(result.id);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Request failed');
        return;
      } finally {
        setPending(false);
      }
    }
    setSubmitted(true);
    setName('');
    setPhone('');
    setTopic('');
  };

  return (
    <section
      id="contact"
      aria-labelledby="landing-contact-heading"
      className="scroll-mt-24 w-full bg-white border-t border-slate-200/90 px-4 sm:px-6 lg:px-10 xl:px-12 py-10 sm:py-12 shrink-0"
    >
      <div className="max-w-6xl mx-auto space-y-7 sm:space-y-8">
        {/* Centered Lok Sahay Section Header with Animated Divider Lines */}
        <motion.div
          initial={prefersReduced ? false : { y: 10 }}
          whileInView={{ y: 0 }}
          viewport={CIVIC_VIEWPORT}
          transition={{ duration: 0.5, ease: CIVIC_EASE }}
          className="text-center max-w-2xl mx-auto"
        >
          <div className="flex items-center justify-center">
            <motion.div
              initial={prefersReduced ? false : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={CIVIC_VIEWPORT}
              transition={{ duration: 0.6, ease: CIVIC_EASE }}
              className="hidden sm:block h-[1px] bg-slate-300 w-24 rounded-full origin-right shrink-0"
            />
            <div className="sm:mx-5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 text-center">
              <PhoneCallGovIcon className="w-6 h-6 text-[#C2410C] shrink-0" />
              <h2
                id="landing-contact-heading"
                className="text-xl sm:text-3xl font-bold tracking-tight text-[#0B2545] text-balance"
              >
                {cs.heading}
              </h2>
            </div>
            <motion.div
              initial={prefersReduced ? false : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={CIVIC_VIEWPORT}
              transition={{ duration: 0.6, ease: CIVIC_EASE }}
              className="hidden sm:block h-[1px] bg-slate-300 w-24 rounded-full origin-left shrink-0"
            />
          </div>
          <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
            {cs.subtitle}
          </p>
        </motion.div>

        {/* Clean, Interactive ContactCard (WhatsApp removed) */}
        <ContactCard
          title={
            language === 'hi'
              ? 'हमसे संपर्क करें'
              : language === 'mr'
                ? 'आमच्याशी संपर्क साधा'
                : 'Reach out to us'
          }
          description={
            language === 'hi'
              ? 'सीधी सहायता के लिए नीचे दिए गए किसी भी माध्यम से जुड़ें।'
              : language === 'mr'
                ? 'त्वरित मदतीसाठी खालीलपैकी कोणत्याही माध्यमातून संपर्क साधा.'
                : 'Connect directly with our citizen support desk via phone, email, or GitHub.'
          }
          contactInfo={[
            {
              icon: PhoneIcon,
              label: contactModal.tollFreeLabel,
              value: contactModal.tollFreeNumber,
              hint: contactModal.tollFreeHours,
              href: CONTACT_CHANNELS.tollFreeHref,
              actionText: language === 'hi' ? 'कॉल' : language === 'mr' ? 'कॉल' : 'Call',
            },
            {
              icon: MailIcon,
              label: contactModal.emailLabel,
              value: contactModal.emailAddress,
              hint: contactModal.emailHint,
              href: CONTACT_CHANNELS.emailHref,
              actionText: language === 'hi' ? 'ईमेल' : language === 'mr' ? 'ईमेल' : 'Email',
              trailingAction: (
                <motion.button
                  type="button"
                  onClick={handleCopyEmail}
                  whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                  aria-label={copiedEmail ? 'Email copied' : 'Copy support email address'}
                  title={copiedEmail ? 'Copied' : 'Copy email'}
                  className={`min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full border p-2 transition-colors duration-200 cursor-pointer ${
                    copiedEmail
                      ? 'border-emerald-300 bg-emerald-50 text-[#047857]'
                      : 'border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-[#C2410C]/40 text-slate-700 hover:text-[#C2410C]'
                  }`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {copiedEmail ? (
                      <motion.span
                        key="copied"
                        initial={prefersReduced ? false : { opacity: 0, scale: 0.5, rotate: -25 }}
                        animate={{ opacity: 1, scale: 1, rotate: 0 }}
                        exit={prefersReduced ? undefined : { opacity: 0, scale: 0.5, rotate: 20 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                        className="inline-flex"
                      >
                        <Check className="size-3.5 text-[#047857]" aria-hidden="true" />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="copy"
                        initial={prefersReduced ? false : { opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={prefersReduced ? undefined : { opacity: 0, scale: 0.6 }}
                        transition={{ duration: 0.14, ease: CIVIC_EASE }}
                        className="inline-flex"
                      >
                        <Copy className="size-3.5" aria-hidden="true" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              ),
            },
            {
              icon: Code2,
              label: cs.githubLabel,
              value: cs.githubValue,
              hint: cs.githubHint,
              href: CONTACT_CHANNELS.githubRepoHref,
              external: true,
              actionText: cs.githubBtn,
            },
          ]}
        >
          <div className="w-full space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#0B2545]">
                {cs.callbackTitle}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {cs.callbackSubtitle}
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="w-full space-y-3.5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="landing-contact-name" className="text-[#0B2545] text-xs font-semibold">
                  {language === 'hi' ? 'नाम' : language === 'mr' ? 'नाव' : 'Name'}
                </Label>
                <Input
                  id="landing-contact-name"
                  type="text"
                  required
                  value={name}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'landing-contact-name-error' : undefined}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (submitted) setSubmitted(false);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder={cs.namePlaceholder}
                  className={
                    errors.name
                      ? 'rounded-xl border-rose-500 focus-visible:ring-rose-500 placeholder:font-normal placeholder:text-slate-400/75'
                      : 'rounded-xl border-slate-300 bg-white placeholder:font-normal placeholder:text-slate-400/75'
                  }
                />
                {errors.name && (
                  <p id="landing-contact-name-error" role="alert" className="text-xs font-medium text-rose-700">
                    {errors.name}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="landing-contact-phone" className="text-[#0B2545] text-xs font-semibold">
                  {language === 'hi' ? 'फ़ोन' : language === 'mr' ? 'फोन' : 'Phone'}
                </Label>
                <Input
                  id="landing-contact-phone"
                  type="tel"
                  required
                  value={phone}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'landing-contact-phone-error' : undefined}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (submitted) setSubmitted(false);
                    if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                  }}
                  placeholder={cs.phonePlaceholder}
                  className={
                    errors.phone
                      ? 'rounded-xl border-rose-500 focus-visible:ring-rose-500 font-mono placeholder:font-sans placeholder:font-normal placeholder:text-slate-400/75'
                      : 'rounded-xl border-slate-300 bg-white font-mono placeholder:font-sans placeholder:font-normal placeholder:text-slate-400/75'
                  }
                />
                {errors.phone && (
                  <p id="landing-contact-phone-error" role="alert" className="text-xs font-medium text-rose-700">
                    {errors.phone}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="landing-contact-topic" className="text-[#0B2545] text-xs font-semibold">
                  {language === 'hi' ? 'संदेश / विषय' : language === 'mr' ? 'संदेश / विषय' : 'Message / Topic'}
                </Label>
                <Textarea
                  id="landing-contact-topic"
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    if (submitted) setSubmitted(false);
                  }}
                  placeholder={cs.topicPlaceholder}
                  className="rounded-xl border-slate-300 bg-white min-h-[76px] placeholder:font-normal placeholder:text-slate-400/75"
                />
              </div>

              <Button
                type="submit" disabled={pending}
                className="w-full h-11 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white font-semibold shadow-xs transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
              >
                {cs.submitBtn}
              </Button>
            </form>

            <AnimatePresence>
              {submitted && (
                <motion.div
                  role="status"
                  aria-live="polite"
                  initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.25, ease: CIVIC_EASE }}
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-900"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{reference ? cs.successMessage.replace('LOKSAHAY-HD', reference) : cs.successMessage}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </ContactCard>
      </div>
    </section>
  );
}
