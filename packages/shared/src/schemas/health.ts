import { z } from 'zod';

/** GET /health — there is no database (ADR 0008); what can be down is TMDB, and the score's daily reference. */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  tmdb: z.enum(['up', 'down']),
  /** null until the first daily reference has been computed. */
  reference: z
    .object({ computedAt: z.coerce.date(), movieCount: z.number().int() })
    .nullable(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
