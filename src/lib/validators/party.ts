import { z } from "zod";
import {
  isoDateSchema,
  optionalSanitizedTextSchema,
  paginationSchema,
  phoneSchema,
  sanitizedTextSchema,
  uuidSchema,
} from "./common";

export const partyTypeSchema = z.enum(["CUSTOMER", "SUPPLIER"]);
export const balanceFilterSchema = z.enum(["ALL", "GET", "GIVE", "SETTLED"]);
export const partySortSchema = z.enum(["RECENT", "HIGHEST", "NAME_ASC"]);

export const createPartySchema = z.object({
  businessId: uuidSchema,
  name: sanitizedTextSchema(2, 160, "Party name"),
  phone: phoneSchema
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  type: partyTypeSchema.default("CUSTOMER"),
  notes: optionalSanitizedTextSchema(500),
});

export const updatePartySchema = z.object({
  businessId: uuidSchema,
  name: sanitizedTextSchema(2, 160, "Party name").optional(),
  phone: phoneSchema
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  type: partyTypeSchema.optional(),
  notes: optionalSanitizedTextSchema(500),
  isArchived: z.boolean().optional(),
});

export const listPartiesQuerySchema = paginationSchema.extend({
  businessId: uuidSchema,
  search: z.string().trim().max(120).optional(),
  type: partyTypeSchema.optional(),
  filter: balanceFilterSchema.default("ALL"),
  sort: partySortSchema.default("RECENT"),
  includeArchived: z
    .enum(["true", "false"])
    .default("false")
    .transform((val) => val === "true"),
});

export const partyStatementQuerySchema = z.object({
  businessId: uuidSchema,
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
