export type FieldErrors<T extends string = string> = Partial<Record<T, string>>;

const PHONE_RE = /^\+?[0-9][0-9 -]{7,18}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function validateName(v: string): string | undefined {
  const t = v.trim();
  if (!t) return 'Name is required.';
  if (t.length < 2) return 'Name must be at least 2 characters.';
  if (t.length > 120) return 'Name must be 120 characters or fewer.';
  return undefined;
}

/** Accepts Indian 10-digit mobiles (optionally +91 / 0 prefixed) and international numbers. */
export function validatePhone(v: string, required = true): string | undefined {
  const t = v.trim();
  if (!t) return required ? 'Mobile number is required.' : undefined;
  const digits = t.replace(/\D/g, '');
  if (!PHONE_RE.test(t) || digits.length < 10 || digits.length > 15) {
    return 'Enter a valid mobile number (e.g. 98765 43210 or +91 98765 43210).';
  }
  if (digits.length === 10 && !/^[6-9]/.test(digits)) return 'Enter a valid 10-digit Indian mobile number.';
  return undefined;
}

export function validateEmail(v: string, required = false): string | undefined {
  const t = v.trim();
  if (!t) return required ? 'Email is required.' : undefined;
  if (t.length > 254 || !EMAIL_RE.test(t)) return 'Enter a valid email address.';
  return undefined;
}

export function validateOptionalNumber(
  v: string,
  { min, max, label }: { min: number; max: number; label: string },
): string | undefined {
  const t = v.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (n < min || n > max) return `${label} must be between ${min} and ${max}.`;
  return undefined;
}

export function validateMaxLength(v: string, max: number, label: string): string | undefined {
  return v.trim().length > max ? `${label} must be ${max} characters or fewer.` : undefined;
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}
