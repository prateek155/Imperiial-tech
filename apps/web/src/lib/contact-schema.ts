import { z } from "zod";

export const contactFormSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  phone: z
    .string()
    .trim()
    .max(32, "Phone number is too long.")
    .refine(
      (value) => !value || /^[0-9+\-\s()]{6,32}$/.test(value),
      "Enter a valid phone number.",
    )
    .optional()
    .default(""),
  service: z.string().trim().max(160, "Service name is too long.").optional().default(""),
  subject: z.string().trim().min(3, "Add a subject.").max(160),
  message: z.string().trim().min(10, "Add a little more detail.").max(5000),
});

export type ContactFormValues = z.infer<typeof contactFormSchema>;
