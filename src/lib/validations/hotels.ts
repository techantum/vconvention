import { z } from "zod";

export const hotelQuerySchema = z.object({
  status: z.enum(["active", "inactive"]).optional(),
});
