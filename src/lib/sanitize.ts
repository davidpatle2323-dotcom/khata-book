const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_TAG_RE = /<[^>]*>/g;

export function sanitizeText(input: string): string {
  return input
    .replace(CONTROL_CHARS_RE, "")
    .replace(HTML_TAG_RE, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

export function sanitizeOptionalText(
  input: string | null | undefined
): string | null {
  if (input === null || input === undefined) return null;
  const cleaned = sanitizeText(input);
  return cleaned.length > 0 ? cleaned : null;
}

export function normalizePhone(raw: string): string {
  const stripped = raw.replace(/[\s\-().]/g, "").trim();
  if (/^[6-9]\d{9}$/.test(stripped)) {
    return `+91${stripped}`;
  }
  if (/^91[6-9]\d{9}$/.test(stripped)) {
    return `+${stripped}`;
  }
  if (/^0[6-9]\d{9}$/.test(stripped)) {
    return `+91${stripped.slice(1)}`;
  }
  return stripped.startsWith("+") ? stripped : `+${stripped}`;
}

export function phoneToWhatsAppDigits(raw: string): string {
  return normalizePhone(raw).replace(/\D/g, "");
}

export function isSafeMediaUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    if (trimmed.includes("\\") || trimmed.includes("..") || /%2e%2e/i.test(trimmed)) {
      return false;
    }
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeGstin(
  value: string | null | undefined
): string | null {
  if (!value) return null;
  const cleaned = value.trim().toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}

export function csvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  // Neutralize CSV formula injection (Excel / Sheets)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
