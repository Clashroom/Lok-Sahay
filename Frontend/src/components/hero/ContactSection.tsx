import { useState, type FormEvent } from 'react';
import {
  ArrowTopRightOnSquareIcon,
  ChatBubbleLeftEllipsisIcon,
  EnvelopeIcon,
  PhoneIcon,
} from '@heroicons/react/24/outline';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { CONTACT_CHANNELS } from '../../config/siteConfig';
import { CIVIC_EASE, CIVIC_VIEWPORT } from '../../lib/motion';
import { CheckCircleGovIcon, PhoneCallGovIcon } from '../icons/GovIcons';

export default function ContactSection() {
  const { t } = useApp();
  const cs = t.hero.contactSection;
  const contactModal = t.modals.contact;
  const prefersReduced = useReducedMotion();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: { name?: string; phone?: string } = {};
    const cleanName = name.trim();
    const digits = phone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      nextErrors.name = 'Please enter your full name (at least 2 characters).';
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      nextErrors.phone = 'Please enter a valid 10-digit mobile number.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setSubmitted(false);
      return;
    }

    setErrors({});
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
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header with Animated Divider Lines */}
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
              className="h-[1px] bg-slate-300 w-12 sm:w-24 rounded-full origin-right"
            />
            <div className="mx-3.5 sm:mx-5 flex items-center gap-2.5">
              <PhoneCallGovIcon className="w-6 h-6 text-[#C2410C] shrink-0" />
              <h2
                id="landing-contact-heading"
                className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2545]"
              >
                {cs.heading}
              </h2>
            </div>
            <motion.div
              initial={prefersReduced ? false : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={CIVIC_VIEWPORT}
              transition={{ duration: 0.6, ease: CIVIC_EASE }}
              className="h-[1px] bg-slate-300 w-12 sm:w-24 rounded-full origin-left"
            />
          </div>
          <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
            {cs.subtitle}
          </p>
        </motion.div>

        {/* Two-column Grid: Support Channels + Quick Callback Desk */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Verified Direct Citizen Channels */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="group rounded-3xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5 hover:border-[#0B2545] hover:bg-white transition-[border-color,background-color] duration-[260ms] ease-in-out flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#0B2545]">
                <span className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center group-hover:bg-[#0B2545] group-hover:text-white transition-colors duration-[260ms] ease-in-out">
                  <PhoneIcon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {contactModal.tollFreeLabel}
                </span>
              </div>
              <div className="space-y-2.5">
                <div>
                  <p className="text-lg font-extrabold font-mono tabular-nums text-[#0B2545]">
                    {contactModal.tollFreeNumber}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{contactModal.tollFreeHours}</p>
                </div>
                <a
                  href={CONTACT_CHANNELS.tollFreeHref}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white text-xs font-semibold shadow-xs transition-[background-color,transform] duration-[260ms] ease-in-out active:scale-[0.98]"
                >
                  <PhoneIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Call Helpline</span>
                </a>
              </div>
            </div>

            <div className="group rounded-3xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5 hover:border-emerald-700 hover:bg-white transition-[border-color,background-color] duration-[260ms] ease-in-out flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2.5 text-emerald-800">
                <span className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center group-hover:bg-emerald-700 group-hover:text-white transition-colors duration-[260ms] ease-in-out">
                  <ChatBubbleLeftEllipsisIcon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {contactModal.whatsappLabel}
                </span>
              </div>
              <div className="space-y-2.5">
                <div>
                  <p className="text-base font-extrabold font-mono tabular-nums text-[#0B2545]">
                    {contactModal.whatsappNumber}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{contactModal.whatsappHint}</p>
                </div>
                <span className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-50 border border-amber-300/80 text-amber-900 text-xs font-semibold">
                  Not Implemented Yet
                </span>
              </div>
            </div>

            <div className="group rounded-3xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5 hover:border-[#C2410C] hover:bg-white transition-[border-color,background-color] duration-[260ms] ease-in-out flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#C2410C]">
                <span className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center group-hover:bg-[#C2410C] group-hover:text-white transition-colors duration-[260ms] ease-in-out">
                  <EnvelopeIcon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {contactModal.emailLabel}
                </span>
              </div>
              <div className="space-y-2.5">
                <div>
                  <p className="text-sm font-extrabold font-mono text-[#0B2545] break-all">
                    {contactModal.emailAddress}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{contactModal.emailHint}</p>
                </div>
                <a
                  href={CONTACT_CHANNELS.emailHref}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white text-xs font-semibold shadow-xs transition-[background-color,transform] duration-[260ms] ease-in-out active:scale-[0.98]"
                >
                  <EnvelopeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Send Email</span>
                </a>
              </div>
            </div>

            <div className="group rounded-3xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5 hover:border-[#0B2545] hover:bg-white transition-[border-color,background-color] duration-[260ms] ease-in-out flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#0B2545]">
                <span className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center group-hover:bg-[#0B2545] group-hover:text-white transition-colors duration-[260ms] ease-in-out">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
                    />
                  </svg>
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {cs.githubLabel}
                </span>
              </div>
              <div className="space-y-2.5">
                <div>
                  <p className="text-sm font-bold text-[#0B2545] leading-snug">{cs.githubValue}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{cs.githubHint}</p>
                </div>
                <a
                  href={CONTACT_CHANNELS.githubRepoHref}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white text-xs font-semibold shadow-xs transition-[background-color,transform] duration-[260ms] ease-in-out active:scale-[0.98]"
                >
                  <span>{cs.githubBtn}</span>
                  <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          {/* Right: Interactive Helpdesk Callback Card */}
          <div className="lg:col-span-5 rounded-3xl border border-slate-200 bg-slate-50/80 p-5 sm:p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-[#0B2545]">{cs.callbackTitle}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{cs.callbackSubtitle}</p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-3">
              <div>
                <label htmlFor="landing-contact-name" className="sr-only">
                  {cs.namePlaceholder}
                </label>
                <input
                  id="landing-contact-name"
                  type="text"
                  required
                  value={name}
                  aria-invalid={Boolean(errors.name)}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (submitted) setSubmitted(false);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder={cs.namePlaceholder}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none ${
                    errors.name
                      ? 'border-rose-500 focus:border-rose-600'
                      : 'border-slate-300 focus:border-[#0B2545]'
                  }`}
                />
                {errors.name && (
                  <p role="alert" className="text-xs font-medium text-rose-700 mt-1 px-1">
                    {errors.name}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="landing-contact-phone" className="sr-only">
                  {cs.phonePlaceholder}
                </label>
                <input
                  id="landing-contact-phone"
                  type="tel"
                  required
                  value={phone}
                  aria-invalid={Boolean(errors.phone)}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (submitted) setSubmitted(false);
                    if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                  }}
                  placeholder={cs.phonePlaceholder}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border bg-white text-sm font-mono text-slate-900 placeholder:text-slate-500 placeholder:font-sans focus:outline-none ${
                    errors.phone
                      ? 'border-rose-500 focus:border-rose-600'
                      : 'border-slate-300 focus:border-[#0B2545]'
                  }`}
                />
                {errors.phone && (
                  <p role="alert" className="text-xs font-medium text-rose-700 mt-1 px-1">
                    {errors.phone}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="landing-contact-topic" className="sr-only">
                  {cs.topicPlaceholder}
                </label>
                <input
                  id="landing-contact-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    if (submitted) setSubmitted(false);
                  }}
                  placeholder={cs.topicPlaceholder}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0B2545] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#0B2545] hover:bg-[#C2410C] active:scale-[0.98] text-white font-bold text-sm shadow-xs transition-[background-color,transform] duration-[260ms] ease-in-out cursor-pointer"
              >
                {cs.submitBtn}
              </button>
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
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-900"
                >
                  <CheckCircleGovIcon className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{cs.successMessage}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
