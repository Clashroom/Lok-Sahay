import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '../../services/api';
import {
  LOCAL_PREVIEW_ACCOUNTS,
  loginAsOfficer,
  syncBackendSession,
} from '../../services/authSession';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import PasswordInput from './PasswordInput';
import AuthStatusMessage from './AuthStatusMessage';
import type { AuthStatusMessageData, AuthorityAuthPhase } from './authTypes';

export interface AuthorityAuthCopy {
  portalIdLabel: string;
  portalIdPlaceholder: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  showPasswordLabel: string;
  hidePasswordLabel: string;
  signInBtn: string;
  signingInBtn: string;
  emptyFieldsError: string;
  invalidCredentialsError: string;
  demoAccountsTitle: string;
}

interface AuthorityAuthFormProps {
  portalId: string;
  onPortalIdChange: (value: string) => void;
  copy: AuthorityAuthCopy;
  onSuccess: (role: 'officer' | 'admin' | 'postal_desk') => void;
  onBusyChange: (busy: boolean) => void;
  onStatusChange: (msg: AuthStatusMessageData | null) => void;
  statusMessage: AuthStatusMessageData | null;
}

export default function AuthorityAuthForm({
  portalId,
  onPortalIdChange,
  copy,
  onSuccess,
  onBusyChange,
  onStatusChange,
  statusMessage,
}: AuthorityAuthFormProps) {
  const [password, setPassword] = useState('');
  const [phase, setPhase] = useState<AuthorityAuthPhase>('idle');
  const [idError, setIdError] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  const isBusy = phase === 'submitting';
  useEffect(() => {
    onBusyChange(isBusy);
  }, [isBusy, onBusyChange]);

  const trimmedId = portalId.trim();
  const canSubmit = trimmedId.length > 0 && password.length > 0 && !isBusy;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmedId || !password) {
      setIdError(!trimmedId ? copy.emptyFieldsError : null);
      setPwError(!password ? copy.emptyFieldsError : null);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIdError(null);
    setPwError(null);
    onStatusChange(null);
    setPhase('submitting');

    if (!ENABLE_BACKEND_API) {
      await new Promise((resolve) => window.setTimeout(resolve, 260));
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const matched = LOCAL_PREVIEW_ACCOUNTS.find(
        (acc) =>
          acc.id.toUpperCase() === trimmedId.toUpperCase() &&
          acc.passwordHint === password.trim()
      );
      if (!matched) {
        onStatusChange({ tone: 'error', text: copy.invalidCredentialsError });
        setPhase('idle');
        return;
      }
      const session = loginAsOfficer(matched.id, matched.role, matched.department_id);
      onSuccess(session.role === 'admin' ? 'admin' : session.role === 'postal_desk' ? 'postal_desk' : 'officer');
      return;
    }

    try {
      await api('auth/login', { officerId: trimmedId, password });
      const session = await syncBackendSession();
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      if (!session || session.role === 'citizen') {
        throw new Error('Could not verify staff session. Please try again.');
      }
      onSuccess(session.role === 'admin' ? 'admin' : session.role === 'postal_desk' ? 'postal_desk' : 'officer');
    } catch (error) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      const text =
        error instanceof Error && error.message
          ? error.message
          : copy.invalidCredentialsError;
      onStatusChange({ tone: 'error', text });
      setPhase('idle');
    }
  };

  return (
    <form
      id="auth-panel-authority"
      role="tabpanel"
      aria-labelledby="auth-tab-authority"
      onSubmit={handleSubmit}
      className="space-y-4"
      noValidate
    >
      <AuthStatusMessage message={statusMessage} />

      <div className="space-y-1.5">
        <label htmlFor="auth-authority-id" className="block text-sm font-semibold text-[#0B2545]">
          {copy.portalIdLabel}
        </label>
        <input
          id="auth-authority-id"
          type="text"
          autoComplete="username"
          disabled={isBusy}
          aria-invalid={Boolean(idError)}
          value={portalId}
          onChange={(e) => {
            onPortalIdChange(e.target.value);
            if (idError) setIdError(null);
            if (statusMessage?.tone === 'error') onStatusChange(null);
          }}
          placeholder={copy.portalIdPlaceholder}
          className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border text-sm sm:text-[15px] text-[#0B2545] placeholder:text-slate-500 transition-[border-color,box-shadow] duration-150 focus:outline-none ${
            idError
              ? 'bg-white border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-200'
              : 'bg-white border-slate-300 shadow-[0_1px_2px_rgba(11,37,69,0.04)] focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15'
          } disabled:opacity-60 disabled:cursor-not-allowed`}
        />
        {idError && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {idError}
          </p>
        )}
      </div>

      <PasswordInput
        id="auth-authority-password"
        label={copy.passwordLabel}
        value={password}
        onChange={(value) => {
          setPassword(value);
          if (pwError) setPwError(null);
          if (statusMessage?.tone === 'error') onStatusChange(null);
        }}
        placeholder={copy.passwordPlaceholder}
        disabled={isBusy}
        error={pwError}
        showLabel={copy.showPasswordLabel}
        hideLabel={copy.hidePasswordLabel}
      />

      <div className="pt-1">
        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full min-h-[46px] px-5 py-2.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] active:scale-[0.985] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-[0_2px_6px_rgba(194,65,12,0.25)] transition-[background-color,transform,opacity] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/45 focus-visible:ring-offset-1 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
        >
          {isBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          <span>{isBusy ? copy.signingInBtn : copy.signInBtn}</span>
        </button>
      </div>
    </form>
  );
}
