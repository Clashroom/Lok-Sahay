import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import OfficerLayout from '../../components/layout/OfficerLayout';
import AdminLayout from '../../components/layout/AdminLayout';
import { RequireRole } from '../../components/shared';
import PasswordInput from '../../components/auth/PasswordInput';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { api } from '../../services/api';
import { getSession } from '../../services/authSession';

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  const lengthOk = newPassword.length >= 6;
  const differsOk = newPassword.length > 0 && newPassword !== currentPassword;
  const matchesOk = confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = currentPassword.length > 0 && lengthOk && differsOk && matchesOk && !submitting;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setFeedback(null);

    if (!ENABLE_BACKEND_API) {
      await new Promise((resolve) => window.setTimeout(resolve, 300));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSubmitting(false);
      setFeedback({
        type: 'success',
        text: 'Password updated in local preview mode. In live mode, your credentials are hashed in PostgreSQL.',
      });
      return;
    }

    try {
      await api<{ changed: boolean }>('auth/change-password', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({
        type: 'success',
        text: 'Your password has been updated successfully. Use your new password next time you sign in.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text:
          error instanceof Error && error.message
            ? error.message
            : 'Could not update password. Please verify your current password.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const rules = [
    { label: 'At least 6 characters', met: lengthOk },
    { label: 'Different from current password', met: differsOk },
    { label: 'Matches confirm password', met: matchesOk },
  ];

  const isAdmin = getSession()?.role === 'admin';
  const Layout = isAdmin ? AdminLayout : OfficerLayout;

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <Layout
        title="Change Password"
        subtitle="Update your portal sign-in password securely"
        actions={
          <Link
            to={isAdmin ? '/admin/profile' : '/officer/profile'}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B2545] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Profile</span>
          </Link>
        }
      >
        <div className="max-w-xl space-y-5">
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
            noValidate
          >
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 text-[#C2410C] flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-[#0B2545]">Portal Credentials</h2>
                <p className="text-xs text-slate-600">
                  Changes apply immediately and are logged in the security audit trail.
                </p>
              </div>
            </div>

            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-medium ${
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

            <PasswordInput
              id="current-password"
              label="Current Password"
              value={currentPassword}
              onChange={(v) => {
                setCurrentPassword(v);
                if (feedback?.type === 'error') setFeedback(null);
              }}
              placeholder="Enter current password"
              disabled={submitting}
              showLabel="Show current password"
              hideLabel="Hide current password"
            />

            <PasswordInput
              id="new-password"
              label="New Password"
              value={newPassword}
              onChange={(v) => {
                setNewPassword(v);
                if (feedback?.type === 'error') setFeedback(null);
              }}
              placeholder="Enter new password"
              disabled={submitting}
              showLabel="Show new password"
              hideLabel="Hide new password"
            />

            <PasswordInput
              id="confirm-password"
              label="Confirm New Password"
              value={confirmPassword}
              onChange={(v) => {
                setConfirmPassword(v);
                if (feedback?.type === 'error') setFeedback(null);
              }}
              placeholder="Re-enter new password"
              disabled={submitting}
              error={
                confirmPassword.length > 0 && newPassword !== confirmPassword
                  ? 'Passwords do not match.'
                  : null
              }
              showLabel="Show confirm password"
              hideLabel="Hide confirm password"
            />

            {/* Compact live checklist */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0B2545]" aria-hidden="true" />
                Password Requirements
              </p>
              <ul className="space-y-1">
                {rules.map((rule) => (
                  <li
                    key={rule.label}
                    className={`flex items-center gap-2 text-xs font-medium ${
                      rule.met ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        rule.met ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{rule.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <Link
                to="/officer/profile"
                className="min-h-[44px] inline-flex items-center px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition-colors"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={!canSubmit}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Updating...' : 'Update Password'}</span>
              </button>
            </div>
          </form>
        </div>
      </Layout>
    </RequireRole>
  );
}
