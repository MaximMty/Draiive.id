import { z } from "zod";
import { MOTORCYCLE_CATEGORIES, TRANSMISSIONS } from "@/types/db";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{8,18}$/, "Enter a valid phone / WhatsApp number"),
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .regex(/[A-Za-z]/, "Include a letter")
    .regex(/[0-9]/, "Include a number"),
});
export type RegisterInput = z.infer<typeof registerSchema>;

/** Optional numeric text field: "" -> undefined, otherwise a positive number. */
const optionalPrice = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d+(\.\d+)?$/.test(v) && Number(v) > 0), "Enter a positive amount")
  .transform((v) => (v === "" ? null : Number(v)));

const requiredPrice = z
  .string()
  .trim()
  .refine((v) => /^\d+(\.\d+)?$/.test(v) && Number(v) > 0, "Enter a positive amount")
  .transform(Number);

const wholeNumber = (label: string, min = 0, max = 1_000_000) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max, `${label} must be a whole number${min ? ` ≥ ${min}` : ""}`)
    .transform(Number);

export const motorcycleSchema = z
  .object({
    ownership_type: z.enum(["company", "external"]),
    owner_id: z.string().trim(),
    brand: z.string().trim().min(2, "Enter the brand").max(60),
    model: z.string().trim().min(1, "Enter the model").max(80),
    year: wholeNumber("Year", 1990, new Date().getFullYear() + 1),
    plate_number: z.string().trim().min(3, "Enter the plate number").max(20),
    category: z.enum(MOTORCYCLE_CATEGORIES as [string, ...string[]]),
    engine_capacity: wholeNumber("Engine capacity", 1, 3000),
    transmission: z.enum(TRANSMISSIONS as [string, ...string[]]),
    color: z.string().trim().max(40),
    mileage: wholeNumber("Mileage", 0, 1_000_000),
    description: z.string().trim().max(2000),
    features: z.string().trim().max(500),
    daily_price: requiredPrice,
    weekly_price: optionalPrice,
    monthly_price: optionalPrice,
    deposit_amount: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+(\.\d+)?$/.test(v) && Number(v) >= 0), "Enter a valid amount")
      .transform((v) => (v === "" ? 0 : Number(v))),
    is_published: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.ownership_type === "external" && !v.owner_id) {
      ctx.addIssue({ code: "custom", path: ["owner_id"], message: "Select the owner for an externally owned motorcycle" });
    }
    if (v.weekly_price && v.weekly_price > v.daily_price * 7) {
      ctx.addIssue({ code: "custom", path: ["weekly_price"], message: "Weekly price should not exceed 7× the daily price" });
    }
    if (v.monthly_price && v.monthly_price > v.daily_price * 30) {
      ctx.addIssue({ code: "custom", path: ["monthly_price"], message: "Monthly price should not exceed 30× the daily price" });
    }
  });
export type MotorcycleFormInput = z.input<typeof motorcycleSchema>;
export type MotorcycleFormOutput = z.output<typeof motorcycleSchema>;

export const bookingRequestSchema = z.object({
  motorcycle_id: z.string().uuid(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a pickup date"),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a return date"),
  pickup_location: z.string().trim().min(2, "Enter a pickup location").max(200),
  return_location: z.string().trim().min(2, "Enter a return location").max(200),
  full_name: z.string().trim().min(2, "Enter your full name").max(100),
  phone: z.string().trim().regex(/^\+?[0-9\s-]{8,18}$/, "Enter a valid phone / WhatsApp number"),
  notes: z.string().trim().max(1000).optional(),
});
export type BookingRequestInput = z.infer<typeof bookingRequestSchema>;

export const rejectSchema = z.object({
  booking_id: z.string().uuid(),
  reason: z.string().trim().min(3, "Please give a reason").max(500),
});
