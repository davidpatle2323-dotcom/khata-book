import { z } from "zod";
import { MAX_DECIMAL_14_2, MoneyDecimal } from "../money";
import { isSafeMediaUrl, normalizePhone, sanitizeText } from "../sanitize";

export const uuidSchema = z.string().uuid("Invalid identifier.");

export const phoneSchema = z
  .string()
  .trim()
  .min(8, "Phone number is too short.")
  .max(20, "Phone number is too long.")
  .regex(/^[+\d\s\-().]+$/, "Phone number contains invalid characters.")
  .transform(normalizePhone)
  .refine(
    (val) => /^\+[1-9]\d{7,14}$/.test(val),
    "Enter a valid phone number (e.g. 9876543210 or +919876543210)."
  );

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(255);

export const sanitizedTextSchema = (
  minLen: number,
  maxLen: number,
  label = "Field"
) =>
  z
    .string()
    .transform(sanitizeText)
    .refine(
      (val) => val.length >= minLen,
      `${label} must be at least ${minLen} characters.`
    )
    .refine(
      (val) => val.length <= maxLen,
      `${label} must be at most ${maxLen} characters.`
    );

export const optionalSanitizedTextSchema = (maxLen: number) =>
  z
    .string()
    .max(maxLen * 2)
    .transform(sanitizeText)
    .refine((val) => val.length <= maxLen, `Must be at most ${maxLen} characters.`)
    .transform((val) => (val.length > 0 ? val : null))
    .nullable()
    .optional();

const STRICT_DECIMAL_RE = /^\d+(?:\.\d{1,2})?$/;

export const amountSchema = z
  .union([z.string(), z.number()])
  .transform((raw) => (typeof raw === "number" ? String(raw) : raw.trim()))
  .refine(
    (val) => STRICT_DECIMAL_RE.test(val),
    "Amount must be a positive number with at most 2 decimal places."
  )
  .transform((val) => new MoneyDecimal(val))
  .refine((dec) => dec.isFinite() && dec.gt(0), "Amount must be greater than zero.")
  .refine(
    (dec) => dec.lte(MAX_DECIMAL_14_2),
    "Amount exceeds maximum allowed limit (999,999,999,999.99)."
  )
  .transform((dec) => dec.toFixed(2));

export const optionalSafeUrlSchema = z
  .string()
  .trim()
  .max(1024, "URL is too long.")
  .refine(isSafeMediaUrl, "URL must use HTTPS or a valid relative path.")
  .nullable()
  .optional()
  .or(z.literal("").transform(() => null));

const MIN_ALLOWED_DATE_MS = Date.UTC(2000, 0, 1);
const MAX_ALLOWED_DATE_MS = Date.UTC(2100, 11, 31, 23, 59, 59);

export const isoDateSchema = z
  .string()
  .trim()
  .refine((val) => {
    const ms = Date.parse(val);
    return !Number.isNaN(ms) && ms >= MIN_ALLOWED_DATE_MS && ms <= MAX_ALLOWED_DATE_MS;
  }, "Enter a valid date between 2000 and 2100.")
  .transform((val) => new Date(val));

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
