export type AuthTab = 'citizen' | 'authority';

export type CitizenAuthPhase =
  | 'aadhaar_entry'
  | 'otp_sending'
  | 'otp_sent'
  | 'otp_verifying'
  | 'digilocker_consent'
  | 'digilocker_verifying';

export type AuthorityAuthPhase = 'idle' | 'submitting';

export type AuthStatusTone = 'error' | 'success' | 'info';

export interface AuthStatusMessageData {
  tone: AuthStatusTone;
  text: string;
}

export const AADHAAR_ENROLMENT_URL =
  'https://uidai.gov.in/en/documents/pdf-preview?nid=652&pid=2047&fid=511&fileUrl=https%3A%2F%2Fbackend.uidai.gov.in%2Fget%2Ffiles%2Fmedia%2Fdocument%2F2026-05%2FAadhaarHandbook-Marathi.pdf&fileName=AadhaarHandbook+Marathi&pin=1';

export const OTP_RESEND_COOLDOWN_SECONDS = 30;

/** Format up to 12 numeric digits as "XXXX XXXX XXXX". */
export function formatAadhaarInput(raw: string): string {
  const digits = normalizeAadhaarDigits(raw);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Strip non-numeric characters and clamp to 12 digits. */
export function normalizeAadhaarDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 12);
}

/** Check whether the Aadhaar number contains exactly 12 numeric digits. */
export function isValidAadhaarInput(value: string): boolean {
  return /^\d{12}$/.test(normalizeAadhaarDigits(value));
}

/** Mask the first 8 digits of a 12-digit Aadhaar number for display. */
export function maskAadhaarForDisplay(value: string): string {
  const digits = normalizeAadhaarDigits(value);
  if (digits.length < 4) return 'XXXX XXXX XXXX';
  return `XXXX XXXX ${digits.slice(-4)}`;
}

/** Strip non-numeric characters and clamp to 6 digits for OTP. */
export function normalizeOtpDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

/** Check whether the OTP contains exactly 6 numeric digits. */
export function isValidOtp(value: string): boolean {
  return /^\d{6}$/.test(normalizeOtpDigits(value));
}

/** Clean, consistent transition timing (200-250ms, no bounce). */
export const AUTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
