import { z } from "zod";
import { normalizeGstin } from "../sanitize";
import {
  emailSchema,
  optionalSanitizedTextSchema,
  phoneSchema,
  sanitizedTextSchema,
  uuidSchema,
} from "./common";

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const UPI_ID_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

export const gstinSchema = z
  .string()
  .trim()
  .transform(normalizeGstin)
  .refine(
    (val) => val === null || GSTIN_RE.test(val),
    "Enter a valid 15-character GSTIN."
  )
  .nullable()
  .optional();

export const upiIdSchema = z
  .string()
  .trim()
  .transform((val) => (val.length > 0 ? val.toLowerCase() : null))
  .refine(
    (val) => val === null || UPI_ID_RE.test(val),
    "Enter a valid UPI ID (e.g. shopname@okicici)."
  )
  .nullable()
  .optional();

export const createBusinessSchema = z.object({
  name: sanitizedTextSchema(2, 160, "Business name"),
  phone: phoneSchema,
  gstin: gstinSchema,
  upiId: upiIdSchema,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .length(3, "Use a 3-letter ISO currency code.")
    .default("INR"),
  address: optionalSanitizedTextSchema(500),
});

export const updateBusinessSchema = z.object({
  name: sanitizedTextSchema(2, 160, "Business name").optional(),
  phone: phoneSchema.optional(),
  gstin: gstinSchema,
  upiId: upiIdSchema,
  currency: z.string().trim().toUpperCase().length(3).optional(),
  address: optionalSanitizedTextSchema(500),
  isArchived: z.boolean().optional(),
});

export const addMemberSchema = z
  .object({
    email: emailSchema.optional().or(z.literal("").transform(() => undefined)),
    phone: phoneSchema.optional().or(z.literal("").transform(() => undefined)),
    role: z.enum(["MANAGER", "VIEWER"]).default("MANAGER"),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: "Provide staff email or phone number.",
    path: ["email"],
  });

export const removeMemberSchema = z.object({
  memberId: uuidSchema,
});
