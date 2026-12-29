import { z } from "zod";
import { isoDateSchema, paginationSchema, uuidSchema } from "./common";
import { paymentModeSchema, transactionTypeSchema } from "./transaction";

const dateRangeRefine = (data: { from?: Date; to?: Date }) =>
  !(data.from && data.to && data.from > data.to);

export const reportSummaryQuerySchema = z
  .object({
    businessId: uuidSchema,
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .refine(dateRangeRefine, {
    message: "'from' date cannot be after 'to' date.",
    path: ["from"],
  });

export const cashbookQuerySchema = z
  .object({
    businessId: uuidSchema,
    period: z.enum(["daily", "monthly"]).default("daily"),
    date: isoDateSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    paymentMode: paymentModeSchema.optional(),
  })
  .refine(dateRangeRefine, {
    message: "'from' date cannot be after 'to' date.",
    path: ["from"],
  });

export const exportReportQuerySchema = z
  .object({
    businessId: uuidSchema,
    partyId: uuidSchema.optional(),
    type: transactionTypeSchema.optional(),
    paymentMode: paymentModeSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    format: z.enum(["json", "csv"]).default("json"),
  })
  .refine(dateRangeRefine, {
    message: "'from' date cannot be after 'to' date.",
    path: ["from"],
  });

export const auditLogQuerySchema = paginationSchema.extend({
  businessId: uuidSchema,
  entityType: z
    .enum(["BUSINESS", "BUSINESS_MEMBER", "PARTY", "TRANSACTION"])
    .optional(),
  entityId: uuidSchema.optional(),
  action: z
    .enum(["CREATE", "UPDATE", "DELETE", "RESTORE", "ARCHIVE"])
    .optional(),
});
