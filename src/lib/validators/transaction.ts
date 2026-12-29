import { z } from "zod";
import {
  amountSchema,
  isoDateSchema,
  optionalSafeUrlSchema,
  optionalSanitizedTextSchema,
  paginationSchema,
  uuidSchema,
} from "./common";

export const transactionTypeSchema = z.enum(["GAVE", "GOT"]);
export const paymentModeSchema = z.enum(["CASH", "UPI", "BANK", "OTHER"]);

export const createTransactionSchema = z.object({
  businessId: uuidSchema,
  partyId: uuidSchema,
  type: transactionTypeSchema,
  amount: amountSchema,
  paymentMode: paymentModeSchema.default("CASH"),
  note: optionalSanitizedTextSchema(500),
  billNumber: optionalSanitizedTextSchema(60),
  receiptUrl: optionalSafeUrlSchema,
  transactionDate: isoDateSchema.optional(),
});

export const updateTransactionSchema = z
  .object({
    businessId: uuidSchema,
    type: transactionTypeSchema.optional(),
    amount: amountSchema.optional(),
    paymentMode: paymentModeSchema.optional(),
    note: optionalSanitizedTextSchema(500),
    billNumber: optionalSanitizedTextSchema(60),
    receiptUrl: optionalSafeUrlSchema,
    transactionDate: isoDateSchema.optional(),
  })
  .refine(
    (data) =>
      data.type !== undefined ||
      data.amount !== undefined ||
      data.paymentMode !== undefined ||
      data.note !== undefined ||
      data.billNumber !== undefined ||
      data.receiptUrl !== undefined ||
      data.transactionDate !== undefined,
    { message: "Provide at least one field to update." }
  );

export const listTransactionsQuerySchema = paginationSchema.extend({
  businessId: uuidSchema,
  partyId: uuidSchema.optional(),
  type: transactionTypeSchema.optional(),
  paymentMode: paymentModeSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  includeDeleted: z
    .enum(["true", "false"])
    .default("false")
    .transform((val) => val === "true"),
});
