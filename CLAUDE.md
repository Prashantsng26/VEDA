# VedaAI – Claude Project Memory

This file serves as the definitive reference for the VedaAI monorepo structure, commands, design rules, and code patterns. Drop it into the project root to guide future code modifications and verification.

---

## Project Overview

**VedaAI** is a B2B SaaS academic assessment platform enabling teachers to generate highly customized, curriculum-appropriate exam question papers (with answer keys and explanations) via generative AI.

The application is structured as a Turborepo monorepo with three workspace layers:
1. **Frontend (`apps/web`)**: Interactive Next.js 14 Web UI.
2. **Backend (`apps/api`)**: Node.js/Express API + Queue Worker + WebSockets.
3. **Shared Contract (`packages/shared`)**: Shared Zod validation schemas and TypeScript types.

---

## Tech Stack

| Component | Technology |
|---|---|
| **Build System** | Turborepo + pnpm workspaces |
| **Frontend** | Next.js 14 (App Router), TypeScript, Tailwind CSS, TanStack Query v5, Zustand, Lucide-react |
| **Backend** | Express, Mongoose (MongoDB), BullMQ + ioredis, Socket.io |
| **LLM Provider** | Google Gemini SDK (`@google/generative-ai`), structured JSON outputs |
| **Validation** | Zod (shared schema validation on client, API endpoints, and LLM JSON outputs) |

---

## Directory Structure

```
veda ai/
├─ apps/
│  ├─ api/                      # Express backend + worker
│  │  ├─ src/
│  │  │  ├─ config/env.ts       # Environment variable validation via Zod
│  │  │  ├─ controllers/        # Express handlers (assignments, papers)
│  │  │  ├─ db/mongoose.ts      # MongoDB client connection
│  │  │  ├─ jobs/               # core async jobs (runGeneration.ts)
│  │  │  ├─ middleware/         # error handler, Zod body validator
│  │  │  ├─ models/             # Mongoose schemas (Assignment, Paper)
│  │  │  ├─ queue/              # BullMQ queue client + worker
│  │  │  ├─ routes/             # REST endpoints (assignments, papers, health)
│  │  │  ├─ services/           # Gemini API integrations + mock fallback
│  │  │  ├─ socket/socket.ts    # Socket.io initialization & emitter helpers
│  │  │  └─ index.ts            # Entrypoint (HTTP & Sockets bootstrap)
│  │  └─ package.json
│  └─ web/                      # Next.js App Router client
│     ├─ src/
│     │  ├─ app/                # Pages (Home Dashboard, /create, /assignments/[id], /papers/[id])
│     │  ├─ components/         # React UI elements, layout shells, form builders
│     │  ├─ hooks/              # custom React hooks (useAssignments, useJobProgress)
│     │  ├─ lib/                # axios client, Socket.io provider
│     │  ├─ providers.tsx       # QueryClientProvider wrapper
│     │  └─ styles/globals.css  # Global Tailwind directives & theme tokens
│     └─ package.json
├─ packages/
│  └─ shared/                   # Shared schema & type module
│     ├─ src/
│     │  ├─ types/              # TypeScript types (assignment, paper, socket)
│     │  ├─ validators/         # Zod validator definitions
│     │  └─ index.ts            # Main bundle exports
│     └─ package.json
├─ docker-compose.yml          # Local Mongo (27017) and Redis (6379)
├─ pnpm-workspace.yaml
└─ turbo.json
```

---

## Command Reference

Use `npx pnpm` to execute workspace operations since standard global `pnpm` might not be in the execution path.

### Development Commands
```bash
npx pnpm install            # Install monorepo dependencies
npx pnpm dev                # Start frontend (3000) and backend (4000) concurrently via Turbo
npx pnpm build              # Build all workspace packages
npx pnpm type-check         # Verify type safety across the workspace
npx pnpm lint               # Validate lint rules
```

### Infrastructure Commands
```bash
npx pnpm infra:up          # Start MongoDB and Redis containers via Docker Compose
npx pnpm infra:down        # Stop local MongoDB and Redis containers
```

---

## Design System & Theme CSS

VedaAI implements a modern, premium academic aesthetics theme modeled off the Figma specifications:
- **Primary Elements**: Soft rounded white cards over a clean, high-contrast, light-gray canvas (`#F3F4F6`).
- **Brand Accents**: Vibrant linear gradient (Orange `#F97316` $\to$ Red `#EF4444`).
- **Pills / Primary Buttons**: Sleek, near-black backgrounds (`#1A1A1A`) with generous rounding (`border-radius: 9999px` / `rounded-full`).

### Key CSS Tokens (`apps/web/src/styles/globals.css`)
```css
:root {
  --background: 240 6% 95%;          /* Light gray canvas */
  --foreground: 240 6% 10%;          /* Dark gray text */
  --card: 0 0% 100%;                 /* Clean white cards */
  --primary: 240 6% 10%;             /* Near-black */
  --brand-from: 25 95% 53%;          /* Orange #F97316 */
  --brand-to: 0 84% 60%;             /* Red    #EF4444 */
  --radius: 1rem;                    /* 16px soft rounding for card elements */
}
```

### Tailwind Custom Styles
- `.bg-brand-gradient`: Applies the Orange-to-Red background gradient.
- `.text-brand-gradient`: Applies the brand gradient clipping to text.
- `.pill-gradient-ring`: The dark action pills wrapped in a glowing, gradient-colored outline.

---

## Critical Development Rules

1. **Shared Contract Consistency**:
   All changes to domain properties (such as fields in `Assignment` or structure of `GeneratedPaper`) **must** be declared first in `packages/shared/src/types/` and `packages/shared/src/validators/`. Then, run `npx pnpm build` to compile the shared types before importing them into client and backend files.

2. **Decoupled Job Queue Engine**:
   Never execute Gemini calls directly inside the HTTP request loop. Enqueue a job into `GENERATION_QUEUE` (BullMQ) or delegate to the inline handler (`runGeneration`) depending on the active infrastructure configuration.

3. **Validation at both boundaries**:
   Always validate inputs on both sides:
   - Frontend: Zod schemas linked to `react-hook-form` inputs.
   - REST endpoints: Body payloads validated by the `validateBody(schema)` express middleware.
   - LLM Output: Parsed JSON run against `GeneratedPaperSchema.parse()` before save.

4. **Print Formatting Rules (`@media print`)**:
   Ensure layout wrappers hide headers, sidebars, buttons, toggles, and dashboards during print dialog rendering. Use page-break layouts to structure multi-section sheets nicely.

---

## API Surface & WebSocket Contracts

### REST API Mappings
- `GET /api/health` - Health status check (`{ ok, mongo, redis }`).
- `POST /api/assignments` - Initiates a specs document, enqueues the generation worker.
- `GET /api/assignments` - Lists assignments using pagination query args.
- `GET /api/assignments/:id` - Fetches metadata and error payloads for a single specs entry.
- `POST /api/assignments/:id/retry` - Re-runs a failed generation task.
- `GET /api/papers/:id` - Returns the full, structured paper (sections, questions, answers).
- `GET /api/papers/by-assignment/:assignmentId` - Fetches paper matched to the parent assignment.

### WebSocket Communication (`Socket.io`)
- **Join**: Client sends `join` event with `{ assignmentId }` to hook into updates.
- **Leave**: Client sends `leave` event with `{ assignmentId }` on page cleanup.
- **Events**: Server worker broadcasts progress payloads on `job:update`:
  ```typescript
  export interface JobUpdatePayload {
    jobId: string;
    status: "pending" | "processing" | "generating" | "parsing" | "complete" | "error";
    progress: number;
    assignmentId: string;
    message?: string;
  }
  ```

---

## Workspace Configuration Modes

VedaAI supports two deployment setup configurations defined in `apps/api/.env`:

1. **memory (Default / Zero Dependencies)**:
   - Set `INFRA_MODE=memory`.
   - Runs an in-memory MongoDB client via `mongodb-memory-server` and triggers jobs synchronously/inline. No Docker dependencies required.
   
2. **docker (Production / Queue Setup)**:
   - Set `INFRA_MODE=docker`.
   - Requires running local databases (`npx pnpm infra:up`). Utilizes BullMQ queues and worker threads via Redis.

### Gemini Configuration
- Set `GEMINI_API_KEY` to run live generations.
- If left empty, the application falls back to a deterministic mock generator, which creates a structured exam schema following the validation structure.

---

## What's Production-Incomplete (Gaps)
- **User Authentication**: Currently configured as single-user teacher environments. The footer is hardcoded to "Delhi Public School" as a demo branding placeholder.
- **PDF File Parser**: Text extractor handles basic PDF stream parsing. Encrypted or scan-only documents may fail or need OCR layers.
- **Advanced Export Formats**: Formatted papers are exported directly via `window.print()` styles; native DOCX/XML downloads are stubs.
- **Gemini Model Parameter Customizations**: Temperature is hardcoded at `0.7`, and system instructions are static prompts.
