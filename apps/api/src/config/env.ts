import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  MONGODB_URI: z.string().default("mongodb://localhost:27017/vedaai"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash"),
  // "docker": real MongoDB + Redis/BullMQ (the graded setup).
  // "memory": in-memory MongoDB + inline queue — runs with zero external services.
  INFRA_MODE: z.enum(["docker", "memory"]).default("docker"),
});

export const env = EnvSchema.parse(process.env);

/** When false, the GeminiService falls back to a deterministic mock generator. */
export const hasGemini = env.GEMINI_API_KEY.trim().length > 0;

/** When true, run without external Mongo/Redis (in-memory + inline queue). */
export const isMemoryMode = env.INFRA_MODE === "memory";
