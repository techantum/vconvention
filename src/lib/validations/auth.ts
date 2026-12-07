import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(128),
});

export const bootstrapAdminSchema = z.object({
  email: z.email(),
  password: z.string().min(12).max(128),
});
