# VedaAI — AI Question-Paper Generator · Full-Stack Engineering Plan

> **Deliverable:** A full-stack web application that lets a teacher specify an
> assignment (subject, topic, question-type mix, marks, difficulty split, due
> date) and have an LLM asynchronously generate a complete, structured question
> paper — with answer keys — while the teacher watches real-time progress.
>
> **Status of inputs analyzed**
> - ✅ Repo scaffold (`turbo` + `pnpm` monorepo, `@vedaai/shared` contract package)
> - ✅ Live product (`myvedaai.com` — "AI Academic Assessment & Intelligence System")
> - ⛔ Figma file — permission-gated to the current account (screenshots to be supplied)
> - ⛔ Notion brief — JS/auth-gated; requirements **reverse-engineered from the `shared` package**, which is authoritative

---

## 1. What the repo already tells us (ground truth)

The `packages/shared` package is the source of truth for the assignment. It is
already compiled and defines the **entire data contract** between frontend,
backend, queue worker, and LLM. Everything below is built to satisfy it exactly.

### 1.1 Core domain model

```
Teacher fills a form  ─────────────►  Assignment (spec)
                                          │  status: pending
                                          ▼
                              Enqueue background Job (BullMQ + Redis)
                                          │  status: processing → generating → parsing
                                          ▼
                              Gemini generates + we validate (Zod)
                                          │
                                          ▼
                                    GeneratedPaper  ◄── status: complete
                              (sections → questions → answer keys)
```

### 1.2 Authoritative types (from `@vedaai/shared`)

| Entity | Key fields | Notes |
|---|---|---|
| `QuestionType` | `MCQ \| ShortAnswer \| LongAnswer \| TrueFalse \| FillInTheBlanks` | drives section grouping |
| `Difficulty` | `Easy \| Medium \| Hard` | per-question |
| `QuestionTypeConfig` | `type`, `count` (0–50), `marksEach` (1–20) | one row per type the teacher wants |
| `DifficultyDistribution` | `easy + medium + hard === 100` | percentages, Zod-refined |
| `Assignment` | `subject, topic, dueDate, questionTypes[], totalQuestions, totalMarks, difficultyDistribution, status, paperId?, jobId?, errorMessage?` | the spec + lifecycle |
| `AssignmentStatus` | `pending \| processing \| complete \| error` | |
| `GeneratedPaper` | `assignmentId, title, subject, totalMarks, duration, sections[]` | the output |
| `Section` | `title, instruction, questions[]` | usually one section per question type |
| `Question` | `text, type, difficulty, marks, options?, answer?, explanation?` | `options` for MCQ; `answer`/`explanation` = answer key |
| `JobUpdatePayload` | `jobId, status (pending\|processing\|generating\|parsing\|complete\|error), progress (0–100), assignmentId, message?` | Socket.io real-time event |

### 1.3 Validation already provided

- `CreateAssignmentSchema` — validates the inbound form (subject ≥2, topic ≥3, ≥1 question type, difficulty sums to 100, etc.)
- `GeneratedPaperSchema` — validates the **LLM output** before persisting. This is the contract the Gemini response must conform to.

### 1.4 Infra already declared

- `docker-compose.yml` → **MongoDB** (27017) + **Redis** (6379)
- `turbo.json` → `dev`, `build`, `lint`, `type-check` pipelines
- `pnpm-workspace.yaml` → `apps/*` + `packages/*` (apps are empty — we create them)

---

## 2. Target architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                         apps/web  (Next.js 14, App Router)           │
│  ─ Pages: Dashboard · Create Assignment · Assignment Detail (live)   │
│           Paper Viewer · Library                                     │
│  ─ State: TanStack Query (server cache) + Zustand (UI) + socket hook │
│  ─ UI: Tailwind + shadcn-style primitives + design tokens            │
└───────────────┬───────────────────────────────┬─────────────────────┘
                │ REST (axios)                    │ WebSocket (socket.io-client)
                ▼                                 ▼
┌────────────────────────────────────────────────────────────────────┐
│                     apps/api  (Express + TypeScript)                 │
│  ─ REST controllers (assignments, papers)                            │
│  ─ Zod validation via @vedaai/shared                                 │
│  ─ Socket.io server (room per jobId/assignmentId)                    │
│  ─ BullMQ producer (enqueue generation jobs)                         │
│  ─ BullMQ worker (Gemini call → validate → persist → emit progress)  │
│  ─ Mongoose models (Assignment, Paper)                               │
│  ─ GeminiService (structured JSON output + mock fallback)            │
└───────┬───────────────────────┬───────────────────────┬─────────────┘
        ▼                       ▼                       ▼
   ┌─────────┐            ┌──────────┐            ┌─────────────┐
   │ MongoDB │            │  Redis   │            │  Gemini API │
   │ (data)  │            │ (queue + │            │ (generation)│
   └─────────┘            │  pub/sub)│            └─────────────┘
                          └──────────┘
```

**Why a queue?** LLM generation takes 10–60s. Doing it inside the HTTP request
would time out and block. The queue decouples request from work and is the
natural place to emit `JobUpdatePayload` progress — which is exactly what the
`socket.ts` type exists for. This is the single most important architectural
signal in the repo.

### 2.1 Final monorepo layout

```
veda ai/
├─ apps/
│  ├─ api/                      # Express + BullMQ + Socket.io
│  │  ├─ src/
│  │  │  ├─ index.ts            # http + socket bootstrap
│  │  │  ├─ config/env.ts       # zod-validated env
│  │  │  ├─ db/mongoose.ts
│  │  │  ├─ models/
│  │  │  │  ├─ assignment.model.ts
│  │  │  │  └─ paper.model.ts
│  │  │  ├─ routes/             # /assignments, /papers, /health
│  │  │  ├─ controllers/
│  │  │  ├─ services/
│  │  │  │  ├─ gemini.service.ts   # prompt + structured output + mock
│  │  │  │  └─ paper.service.ts
│  │  │  ├─ queue/
│  │  │  │  ├─ queue.ts            # BullMQ Queue + connection
│  │  │  │  └─ generation.worker.ts
│  │  │  ├─ socket/socket.ts       # io instance + emit helper
│  │  │  └─ middleware/            # error handler, validate(zod)
│  │  └─ package.json
│  └─ web/                      # Next.js 14 App Router
│     ├─ src/
│     │  ├─ app/
│     │  │  ├─ layout.tsx · page.tsx (Dashboard)
│     │  │  ├─ create/page.tsx
│     │  │  ├─ assignments/[id]/page.tsx   # live progress
│     │  │  └─ papers/[id]/page.tsx        # viewer + print/export
│     │  ├─ components/         # ui/ + feature components
│     │  ├─ lib/                # api client, socket, query keys
│     │  ├─ hooks/              # useJobProgress, useAssignment
│     │  └─ styles/tokens.css
│     └─ package.json
├─ packages/shared/            # ✅ already exists (contract)
├─ docker-compose.yml          # ✅ Mongo + Redis
├─ turbo.json · pnpm-workspace.yaml
└─ PLAN.md
```

---

## 3. Backend design (`apps/api`)

### 3.1 REST API surface

| Method | Path | Body / Params | Returns |
|---|---|---|---|
| `GET` | `/api/health` | — | `{ ok, mongo, redis }` |
| `POST` | `/api/assignments` | `CreateAssignmentInput` (Zod) | `Assignment` (status `pending`) + **enqueues job** |
| `GET` | `/api/assignments` | `?status&page&limit` | `Assignment[]` (paginated) |
| `GET` | `/api/assignments/:id` | — | `Assignment` (incl. `jobId`, `paperId`) |
| `POST` | `/api/assignments/:id/retry` | — | re-enqueues a failed assignment |
| `GET` | `/api/papers/:id` | — | `GeneratedPaper` |
| `GET` | `/api/papers/by-assignment/:assignmentId` | — | `GeneratedPaper` |

All inputs validated with the shared Zod schemas; one central error-handling
middleware returns `{ error: { message, details } }`.

### 3.2 Queue + worker lifecycle

1. `POST /assignments` → save `Assignment{status:'pending'}` → `queue.add('generate', {assignmentId})` → store returned `jobId` on the assignment → respond `201`.
2. Worker picks up job:
   - emit `processing` (10%) → set assignment `processing`
   - build prompt from spec → emit `generating` (40%)
   - call Gemini (structured JSON) → emit `parsing` (75%)
   - validate against `GeneratedPaperSchema`; on fail, one repair retry
   - persist `Paper`, link `paperId` on assignment, set `complete` → emit `complete` (100%)
   - on any throw → assignment `error` + `errorMessage`, emit `error`
3. Every emit is a `JobUpdatePayload` to the Socket.io room `assignment:{id}`.

### 3.3 Gemini integration (`gemini.service.ts`)

- SDK: `@google/generative-ai`, model `gemini-2.0-flash` (fast) configurable via env.
- **Structured output:** use `responseMimeType: "application/json"` + a `responseSchema` mirroring `GeneratedPaperSchema` so the model returns parseable JSON.
- **Prompt** encodes: subject, topic, description, per-type counts & marks, difficulty distribution (translate % → exact counts), instructions, and a strict "return only JSON matching this schema, include `answer` + `explanation` for every question" directive.
- **Mock fallback:** if `GEMINI_API_KEY` is unset, a deterministic generator produces a realistic, schema-valid paper so the whole app runs end-to-end with zero keys/cost (great for review).
- **Resilience:** timeout, one schema-repair retry, and graceful `error` status.

### 3.4 Data models (Mongoose)

`Assignment` and `Paper` collections mirror the shared interfaces 1:1, with
timestamps and indexes on `status`, `createdAt`, and `assignmentId`.

---

## 4. Frontend design (`apps/web`)

> Visual styling is a **placeholder design system** until Figma screenshots
> arrive; the component architecture below is final and screenshot-agnostic.

### 4.1 Pages / routes

| Route | Purpose | Key behavior |
|---|---|---|
| `/` Dashboard | List assignments with status chips, quick stats | TanStack Query; click → detail |
| `/create` | Multi-section assignment form | Live validation, difficulty slider summing to 100, dynamic question-type rows, live "total marks/questions" calc |
| `/assignments/[id]` | Live generation tracking | Socket subscription → animated progress bar + stage labels; auto-redirect to paper on `complete` |
| `/papers/[id]` | Paper viewer | Sectioned questions, toggle answer key, print-to-PDF, copy/export |
| `/library` | All generated papers | Search/filter by subject |

### 4.2 Component inventory (the "senior designer" breakdown)

**UI primitives (`components/ui/`)** — Button, Input, Textarea, Select, Slider,
Card, Badge/StatusChip, Dialog, Tabs, Tooltip, Skeleton, Toast, ProgressBar,
EmptyState, Spinner.

**Layout** — `AppShell` (sidebar nav: Dashboard · Create · Library + topbar),
`PageHeader`, `Container`.

**Feature components**

- `AssignmentForm`
  - `MetaFields` (subject, topic, description, dueDate)
  - `QuestionTypeBuilder` — repeatable rows (type select · count stepper · marks stepper · remove); running totals
  - `DifficultyDistribution` — three linked sliders/inputs constrained to sum 100, with a stacked bar preview
  - `AdditionalInstructions`
  - `FormSummary` (sticky) — totalQuestions, totalMarks, est. duration; submit
- `AssignmentCard` / `AssignmentList` — status chip, subject·topic, due date, marks
- `JobProgress` — stage stepper (pending→processing→generating→parsing→complete), animated bar, live message, error state with **Retry**
- `PaperView`
  - `PaperHeader` (title, subject, total marks, duration)
  - `PaperSection` (title + instruction)
  - `QuestionItem` (number, marks badge, difficulty tag; MCQ options; answer-key reveal w/ explanation)
  - `AnswerKeyToggle`, `PrintButton`
- `StatsBar` — counts by status (dashboard)

### 4.3 State & data

- **TanStack Query** for all REST reads/writes (cache, retries, invalidation).
- **Socket hook** `useJobProgress(assignmentId)` — joins room, streams `JobUpdatePayload`, invalidates the assignment/paper queries on `complete`.
- **Zustand** only for ephemeral UI (form draft, answer-key visibility).
- Shared types imported directly from `@vedaai/shared` → zero drift.

### 4.4 Design tokens (placeholder, easy to retheme from screenshots)

- Education-SaaS aesthetic from `myvedaai.com`: calm, trustworthy, generous spacing.
- Tokens in CSS variables: primary (indigo/blue), success/processing/error semantic colors for status, neutral grays, `radius`, `shadow`, Inter/Geist typography scale. Swapping these to match Figma is a one-file change.

---

## 5. Real-time contract (frontend ↔ backend)

```
client: socket.emit('join', { assignmentId })
server: socket.join(`assignment:${assignmentId}`)
server (worker): io.to(`assignment:${id}`).emit('job:update', JobUpdatePayload)
client: useJobProgress consumes 'job:update' → UI + query invalidation
```

`JobUpdatePayload.status` and `.progress` map directly to the `JobProgress`
component's stepper and bar.

---

## 6. Environment & running

`apps/api/.env`
```
PORT=4000
MONGODB_URI=mongodb://localhost:27017/vedaai
REDIS_URL=redis://localhost:6379
GEMINI_API_KEY=          # optional — omit to use mock generator
GEMINI_MODEL=gemini-2.0-flash
CORS_ORIGIN=http://localhost:3000
```
`apps/web/.env.local`
```
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
```

Run:
```bash
pnpm install
pnpm infra:up          # Mongo + Redis via docker-compose
pnpm --filter @vedaai/shared build
pnpm dev               # turbo runs web (3000) + api (4000) + worker
```

---

## 7. Quality, edge cases, and stretch

- **Validation everywhere:** shared Zod on input *and* on LLM output.
- **Failure paths:** Gemini timeout/invalid JSON → `error` status + retry endpoint + UI retry.
- **Difficulty math:** percentages → integer counts that sum to `totalQuestions` (largest-remainder rounding).
- **Idempotency:** retry reuses the assignment, replaces any partial paper.
- **A11y:** labeled inputs, focus states, keyboard-navigable steppers, ARIA on progress.
- **Stretch (time-permitting):** PDF export, paper regeneration with tweaks, auth, multi-paper library search, dark mode.

---

## 8. Build milestones

1. **M1 — Backend foundation:** env, Mongo connect, models, REST CRUD, health. ✔ runnable with Postman.
2. **M2 — Queue + Gemini + sockets:** BullMQ producer/worker, GeminiService (+mock), progress emits. ✔ end-to-end generation via API.
3. **M3 — Frontend shell + create flow:** AppShell, AssignmentForm, submit → dashboard.
4. **M4 — Live tracking + paper viewer:** socket hook, JobProgress, PaperView, retry.
5. **M5 — Polish + retheme to Figma screenshots:** tokens, empty/loading states, print/export, README.

---

## 9. Open items needing your input

- **Figma screenshots** of: Dashboard, Create form, Generation/progress, Paper viewer — to retheme M5 precisely.
- **Gemini API key** (optional) — without it the mock generator runs the full flow.
- Confirm any Notion requirements not captured by the `shared` contract (e.g. auth, specific export formats, grading — the live site implies grading exists but the repo contract is scoped to *generation*).
