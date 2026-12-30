import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Loader2, ShieldCheck } from 'lucide-react';
import {
  CITIZEN_PREVIEW_ACCOUNTS,
  loginAsCitizen,
  requestOtp,
  verifyOtp,
} from '../../services/authSession';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import AadhaarInput from './AadhaarInput';
import OTPVerificationForm from './OTPVerificationForm';
import DigiLockerButton from './DigiLockerButton';
import AuthStatusMessage from './AuthStatusMessage';
import {
  AUTH_EASE,
  OTP_RESEND_COOLDOWN_SECONDS,
  isValidAadhaarInput,
  isValidOtp,
  normalizeAadhaarDigits,
  type AuthStatusMessageData,
  type CitizenAuthPhase,
} from './authTypes';

export interface CitizenAuthCopy {
  aadhaarLabel: string;
  aadhaarPlaceholder: string;
  noAadhaarPrompt: string;
  enrolLinkLabel: string;
  changeLabel: string;
  backendTestNote: string;
  otpLabel: string;
  otpLabelBackend: string;
  otpPlaceholder: string;
  otpSentMessage: string;
  otpResentMessage: string;
  sendOtpBtn: string;
  sendingOtpBtn: string;
  continueBtn: string;
  verifyingBtn: string;
  resendOtpBtn: string;
  resendCooldownLabel: (seconds: number) => string;
  orLabel: string;
  digilockerBtn: string;
  digilockerBadge: string;
  digilockerTitle: string;
  digilockerBody: string;
  digilockerAllowBtn: string;
  digilockerCancelBtn: string;
  digilockerCancelledMsg: string;
  digilockerBackendNote: string;
  emptyAadhaarError: string;
  invalidAadhaarError: string;
  invalidOtpError: string;
  demoAccountsTitle: string;
  demoHintSuffix: string;
}

interface CitizenAuthFormProps {
  aadhaar: string;
  onAadhaarChange: (value: string) => void;
  copy: CitizenAuthCopy;
  onSuccess: () => void;
  onBusyChange: (busy: boolean) => void;
  onStatusChange: (msg: AuthStatusMessageData | null) => void;
  statusMessage: AuthStatusMessageData | null;
}

export default function CitizenAuthForm({
  aadhaar,
  onAadhaarChange,
  copy,
  onSuccess,
  onBusyChange,
  onStatusChange,
  statusMessage,
}: CitizenAuthFormProps) {
  const prefersReduced = useReducedMotion();
  const [phase, setPhase] = useState<CitizenAuthPhase>('aadhaar_entry');
  const [otp, setOtp] = useState('');
  const [delivery, setDelivery] = useState('');
  const [aadhaarError, setAadhaarError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  const aadhaarRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  const isBusy =
    phase === 'otp_sending' ||
    phase === 'otp_verifying' ||
    phase === 'digilocker_verifying' ||
    isResending;

  useEffect(() => {
    onBusyChange(isBusy);
  }, [isBusy, onBusyChange]);

  // Resend cooldown countdown
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const aadhaarDigits = normalizeAadhaarDigits(aadhaar);
  const aadhaarValid = isValidAadhaarInput(aadhaarDigits);
  const otpValid = isValidOtp(otp);
  const isOtpStep = phase === 'otp_sent' || phase === 'otp_verifying';
  const isDigiLockerConsent =
    phase === 'digilocker_consent' || phase === 'digilocker_verifying';

  const handleSendOtp = async (isResendAction = false) => {
    if (!aadhaarValid) {
      setAadhaarError(aadhaarDigits ? copy.invalidAadhaarError : copy.emptyAadhaarError);
      aadhaarRef.current?.focus();
      return;
    }

    const reqId = ++requestIdRef.current;
    setAadhaarError(null);
    setOtpError(null);
    onStatusChange(null);

    if (isResendAction) {
      setIsResending(true);
    } else {
      setPhase('otp_sending');
    }

    if (!ENABLE_BACKEND_API) {
      await new Promise((resolve) => window.setTimeout(resolve, 260));
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setIsResending(false);
      setOtp('');
      setPhase('otp_sent');
      setCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      if (isResendAction) {
        onStatusChange({ tone: 'success', text: copy.otpResentMessage });
      }
      return;
    }

    try {
      const hint = await requestOtp(aadhaarDigits);
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      setDelivery(hint);
      setOtp('');
      setPhase('otp_sent');
      setCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      if (isResendAction) {
        onStatusChange({ tone: 'success', text: copy.otpResentMessage });
      }
    } catch (error) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const text =
        error instanceof Error && error.message
          ? error.message
          : 'Could not send OTP right now. Please try again.';
      onStatusChange({ tone: 'error', text });
      if (!isResendAction) setPhase('aadhaar_entry');
    } finally {
      if (mountedRef.current && reqId === requestIdRef.current) {
        setIsResending(false);
      }
    }
  };

  const handleEditAadhaar = () => {
    requestIdRef.current += 1;
    setOtp('');
    setOtpError(null);
    setCooldown(0);
    setIsResending(false);
    onStatusChange(null);
    setPhase('aadhaar_entry');
    window.setTimeout(() => {
      aadhaarRef.current?.focus();
    }, 80);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOtpStep) return;

    if (!aadhaarValid) {
      setAadhaarError(copy.invalidAadhaarError);
      setPhase('aadhaar_entry');
      return;
    }

    if (!otpValid) {
      setOtpError(copy.invalidOtpError);
      return;
    }

    const reqId = ++requestIdRef.current;
    setOtpError(null);
    onStatusChange(null);
    setPhase('otp_verifying');

    if (!ENABLE_BACKEND_API) {
      await new Promise((resolve) => window.setTimeout(resolve, 260));
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const matched = CITIZEN_PREVIEW_ACCOUNTS.find((acct) => acct.aadhaar === aadhaarDigits);
      const maskedAadhaar = `XXXX-XXXX-${aadhaarDigits.slice(-4)}`;
      if (matched && otp !== matched.otpHint) {
        setOtpError('Invalid OTP. Use demo OTP 123456.');
        setPhase('otp_sent');
        return;
      }
      if (!matched && otp !== '123456') {
        setOtpError('Invalid OTP. Use demo OTP 123456.');
        setPhase('otp_sent');
        return;
      }
      loginAsCitizen(
        matched?.ticketRef,
        matched?.display_name ?? maskedAadhaar,
        {
          mobile_masked: matched?.mobileMasked ?? 'XXXXXX0000',
          aadhaar_masked: matched?.aadhaarMasked ?? maskedAadhaar,
          address_line: matched
            ? `${matched.area}, ${matched.taluka}, ${matched.district}`
            : undefined,
        }
      );
      onSuccess();
      return;
    }

    try {
      await verifyOtp(aadhaarDigits, otp);
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      onSuccess();
    } catch (error) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const text =
        error instanceof Error && error.message
          ? error.message
          : 'OTP verification failed. Please check the code and retry.';
      setOtpError(text);
      setPhase('otp_sent');
    }
  };

  const handleOpenDigiLocker = () => {
    onStatusChange(null);
    setAadhaarError(null);
    setOtpError(null);
    setPhase('digilocker_consent');
  };

  const handleDigiLockerCancel = () => {
    requestIdRef.current += 1;
    setPhase(otp.length > 0 ? 'otp_sent' : 'aadhaar_entry');
    onStatusChange({ tone: 'info', text: copy.digilockerCancelledMsg });
  };

  const handleDigiLockerAllow = async () => {
    const reqId = ++requestIdRef.current;
    onStatusChange(null);

    if (ENABLE_BACKEND_API) {
      onStatusChange({ tone: 'info', text: copy.digilockerBackendNote });
      setPhase('aadhaar_entry');
      return;
    }

    setPhase('digilocker_verifying');
    await new Promise((resolve) => window.setTimeout(resolve, 420));
    if (!mountedRef.current || reqId !== requestIdRef.current) return;

    const demoCitizen = CITIZEN_PREVIEW_ACCOUNTS[0];
    loginAsCitizen(
      demoCitizen?.ticketRef,
      demoCitizen?.display_name ?? 'Verified Citizen (Demo)',
      {
        mobile_masked: demoCitizen?.mobileMasked ?? 'XXXXXX3210',
        aadhaar_masked: demoCitizen?.aadhaarMasked ?? 'XXXX-XXXX-4812',
        address_line: demoCitizen
          ? `${demoCitizen.area}, ${demoCitizen.taluka}, ${demoCitizen.district}`
          : undefined,
      }
    );
    onSuccess();
  };

  if (isDigiLockerConsent) {
    const demoCitizen = CITIZEN_PREVIEW_ACCOUNTS[0];
    return (
      <div
        id="auth-panel-citizen"
        role="tabpanel"
        aria-labelledby="auth-tab-citizen"
        className="space-y-4"
      >
        <div className="rounded-2xl border border-[#0B2545]/15 bg-slate-50/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              {copy.digilockerBadge}
            </span>
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[#0B2545]">{copy.digilockerTitle}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{copy.digilockerBody}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs space-y-0.5">
            <p className="font-semibold text-[#0B2545]">
              {demoCitizen?.display_name ?? 'Demo Citizen'}
            </p>
            <p className="text-slate-500 font-mono">
              {demoCitizen?.aadhaarMasked ?? 'XXXX-XXXX-4812'} •{' '}
              {demoCitizen?.area ?? 'Vazirabad'}, {demoCitizen?.district ?? 'Nanded'}
            </p>
          </div>
        </div>

        <AuthStatusMessage message={statusMessage} />

        <div className="flex flex-col-reverse sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={phase === 'digilocker_verifying'}
            onClick={handleDigiLockerCancel}
            className="sm:w-32 min-h-[46px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.985] text-slate-700 text-sm font-semibold transition-[background-color,transform] duration-150 disabled:opacity-60 cursor-pointer"
          >
            {copy.digilockerCancelBtn}
          </button>
          <button
            type="button"
            disabled={phase === 'digilocker_verifying'}
            onClick={handleDigiLockerAllow}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] active:scale-[0.985] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-[background-color,transform] duration-150 disabled:opacity-60 cursor-pointer"
          >
            {phase === 'digilocker_verifying' && (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            )}
            <span>{copy.digilockerAllowBtn}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      id="auth-panel-citizen"
      role="tabpanel"
      aria-labelledby="auth-tab-citizen"
      onSubmit={handleSubmit}
      className="space-y-4"
      noValidate
    >
      <AuthStatusMessage message={statusMessage} />

      <AadhaarInput
        ref={aadhaarRef}
        value={aadhaar}
        onChange={(formatted) => {
          onAadhaarChange(formatted);
          if (aadhaarError) setAadhaarError(null);
          if (statusMessage?.tone === 'error') onStatusChange(null);
        }}
        locked={isOtpStep}
        onEdit={handleEditAadhaar}
        disabled={phase === 'otp_sending' || phase === 'otp_verifying'}
        error={aadhaarError}
        label={copy.aadhaarLabel}
        placeholder={copy.aadhaarPlaceholder}
        noAadhaarPrompt={copy.noAadhaarPrompt}
        enrolLinkLabel={copy.enrolLinkLabel}
        changeLabel={copy.changeLabel}
      />

      <AnimatePresence initial={false}>
        {isOtpStep && (
          <motion.div
            key="citizen-otp-step"
            initial={prefersReduced ? false : { opacity: 0, height: 0, y: 6 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0, y: 4 }}
            transition={{ duration: 0.24, ease: AUTH_EASE }}
            className="overflow-hidden"
          >
            <div className="pt-0.5">
              <OTPVerificationForm
                otp={otp}
                onChange={(digits) => {
                  setOtp(digits);
                  if (otpError) setOtpError(null);
                }}
                cooldownSeconds={cooldown}
                isResending={isResending}
                disabled={phase === 'otp_verifying'}
                error={otpError}
                onResend={() => handleSendOtp(true)}
                label={ENABLE_BACKEND_API ? copy.otpLabelBackend : copy.otpLabel}
                placeholder={copy.otpPlaceholder}
                deliveryMessage={delivery || copy.otpSentMessage}
                resendLabel={copy.resendOtpBtn}
                resendCooldownLabel={copy.resendCooldownLabel}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action row: Send OTP + Continue (entry) OR full-width Continue (OTP step) */}
      <div className="flex flex-col sm:flex-row items-stretch gap-2.5 pt-1">
        <AnimatePresence initial={false}>
          {!isOtpStep && (
            <motion.button
              key="send-otp-action"
              type="button"
              initial={prefersReduced ? false : { opacity: 0, width: 0 }}
              animate={{ opacity: !aadhaarValid || phase === 'otp_sending' ? 0.45 : 1, width: 'auto' }}
              exit={prefersReduced ? undefined : { opacity: 0, width: 0 }}
              transition={{ duration: 0.2, ease: AUTH_EASE }}
              disabled={!aadhaarValid || phase === 'otp_sending'}
              onClick={() => handleSendOtp(false)}
              className="min-h-[46px] px-5 py-2.5 rounded-lg border border-[#0B2545] bg-white hover:bg-slate-50 active:scale-[0.985] text-[#0B2545] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-[background-color,transform,opacity] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/30 disabled:cursor-not-allowed cursor-pointer"
            >
              {phase === 'otp_sending' && (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              )}
              <span>{phase === 'otp_sending' ? copy.sendingOtpBtn : copy.sendOtpBtn}</span>
            </motion.button>
          )}
        </AnimatePresence>

        <button
          type="submit"
          disabled={!isOtpStep || !otpValid || phase === 'otp_verifying'}
          className="flex-1 min-h-[46px] px-5 py-2.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] active:scale-[0.985] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-[0_2px_6px_rgba(194,65,12,0.25)] transition-[background-color,transform,opacity,width] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/45 focus-visible:ring-offset-1 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
        >
          {phase === 'otp_verifying' && (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          )}
          <span>{phase === 'otp_verifying' ? copy.verifyingBtn : copy.continueBtn}</span>
        </button>
      </div>

      {/* OR divider + DigiLocker (entry state only) */}
      <AnimatePresence initial={false}>
        {!isOtpStep && (
          <motion.div
            key="citizen-digilocker-section"
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: AUTH_EASE }}
            className="overflow-hidden space-y-4"
          >
            <div className="flex items-center gap-3 py-0.5" aria-hidden="true">
              <span className="h-px flex-1 bg-slate-200" />
              <span className="font-heading text-xs font-bold tracking-[0.14em] text-[#0B2545]">
                {copy.orLabel}
              </span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <DigiLockerButton
              label={copy.digilockerBtn}
              disabled={isBusy}
              onClick={handleOpenDigiLocker}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
