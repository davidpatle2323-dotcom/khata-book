import { z } from "zod";
import { emailSchema, phoneSchema, sanitizedTextSchema } from "./common";

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password must be at most 72 characters.")
  .regex(/[A-Za-z]/, "Password must include at least one letter.")
  .regex(/\d/, "Password must include at least one number.");

export const registerSchema = z
  .object({
    name: sanitizedTextSchema(2, 120, "Name"),
    email: emailSchema.optional().or(z.literal("").transform(() => undefined)),
    phone: phoneSchema.optional().or(z.literal("").transform(() => undefined)),
    password: passwordSchema,
    businessName: sanitizedTextSchema(2, 160, "Business name"),
    businessPhone: phoneSchema
      .optional()
      .or(z.literal("").transform(() => undefined)),
    preferredLanguage: z.enum(["EN", "HI"]).default("EN"),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: "Provide either an email address or a phone number.",
    path: ["email"],
  });

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your email or phone number.")
    .max(255),
  password: z.string().min(1, "Password is required.").max(72),
});

export const updateProfileSchema = z.object({
  name: sanitizedTextSchema(2, 120, "Name").optional(),
  preferredLanguage: z.enum(["EN", "HI"]).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
