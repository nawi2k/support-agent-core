import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  PORT: z.coerce.number().default(3000),
});

export const env = envSchema.parse(process.env);