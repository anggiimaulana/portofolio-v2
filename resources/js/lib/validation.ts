export interface FieldRule {
    required?: boolean;
    labelEn?: string;
    labelId?: string;
    minLength?: number;
    maxLength?: number;
    email?: boolean;
    url?: boolean;
    slug?: boolean;
    minNumber?: number;
    maxNumber?: number;
    custom?: (value: unknown, allValues: Record<string, unknown>, isId: boolean) => string | null;
}

export type ValidationSchema = Record<string, FieldRule>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidUrlOrPath(raw: string): boolean {
    const v = raw.trim();
    if (v === '') return true;
    if (v.startsWith('/') || v.startsWith('mailto:') || v.startsWith('tel:')) return true;
    try {
        const parsed = new URL(v);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

export function validateSchema(
    values: Record<string, unknown>,
    schema: ValidationSchema,
    isId = false,
): Record<string, string> {
    const errors: Record<string, string> = {};

    for (const [field, rule] of Object.entries(schema)) {
        const raw = values[field];
        const str = raw === null || raw === undefined ? '' : String(raw).trim();
        const label = (isId ? rule.labelId : rule.labelEn) || field;

        if (rule.required) {
            if (Array.isArray(raw)) {
                if (raw.length === 0) {
                    errors[field] = isId ? `${label} wajib dipilih minimal 1.` : `${label} requires at least 1 item.`;
                    continue;
                }
            } else if (str === '') {
                errors[field] = isId ? `${label} wajib diisi.` : `${label} is required.`;
                continue;
            }
        }

        if (str === '') {
            if (rule.custom) {
                const msg = rule.custom(raw, values, isId);
                if (msg) errors[field] = msg;
            }
            continue;
        }

        if (rule.minLength !== undefined && str.length < rule.minLength) {
            errors[field] = isId
                ? `${label} minimal ${rule.minLength} karakter.`
                : `${label} must be at least ${rule.minLength} characters.`;
            continue;
        }

        if (rule.maxLength !== undefined && str.length > rule.maxLength) {
            errors[field] = isId
                ? `${label} maksimal ${rule.maxLength} karakter.`
                : `${label} must not exceed ${rule.maxLength} characters.`;
            continue;
        }

        if (rule.email && !EMAIL_RE.test(str)) {
            errors[field] = isId
                ? `Format email pada ${label} tidak valid.`
                : `Please enter a valid email address for ${label}.`;
            continue;
        }

        if (rule.url && !isValidUrlOrPath(str)) {
            errors[field] = isId
                ? `Format URL pada ${label} tidak valid (gunakan https://...).`
                : `Please enter a valid URL for ${label} (e.g. https://...).`;
            continue;
        }

        if (rule.slug && !SLUG_RE.test(str)) {
            errors[field] = isId
                ? `${label} hanya boleh huruf kecil, angka, dan tanda hubung (-).`
                : `${label} may only contain lowercase letters, numbers, and hyphens (-).`;
            continue;
        }

        if (rule.minNumber !== undefined || rule.maxNumber !== undefined) {
            const num = Number(str);
            if (Number.isNaN(num)) {
                errors[field] = isId ? `${label} harus berupa angka valid.` : `${label} must be a valid number.`;
                continue;
            }
            if (rule.minNumber !== undefined && num < rule.minNumber) {
                errors[field] = isId
                    ? `${label} minimal bernilai ${rule.minNumber}.`
                    : `${label} must be at least ${rule.minNumber}.`;
                continue;
            }
            if (rule.maxNumber !== undefined && num > rule.maxNumber) {
                errors[field] = isId
                    ? `${label} maksimal bernilai ${rule.maxNumber}.`
                    : `${label} must not exceed ${rule.maxNumber}.`;
                continue;
            }
        }

        if (rule.custom) {
            const msg = rule.custom(raw, values, isId);
            if (msg) {
                errors[field] = msg;
            }
        }
    }

    return errors;
}

export function focusFirstError(errors: Record<string, string>): void {
    const firstKey = Object.keys(errors)[0];
    if (!firstKey || typeof document === 'undefined') return;
    const el = document.querySelector<HTMLElement>(`[name="${firstKey}"], [data-field="${firstKey}"]`);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus?.();
    }
}
