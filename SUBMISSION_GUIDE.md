# VedaAI Submission & Deployment Guide

Welcome to the submission guide for VedaAI, the AI-driven Academic Assessment & Intelligence system. This monorepo includes a Next.js web application, a Node.js + Express backend API, a background job queue worker, and WebSocket synchronization.

---

## 1. Quick Start (How to Run)

Ensure you have **Node.js (v18+)** and **pnpm** installed.

```bash
# Install monorepo dependencies
pnpm install

# Build the shared contract schema first
pnpm --filter @vedaai/shared build
```

Choose **one** of the two modes below to run the application:

### Option A — Zero-Services In-Memory Mode (Recommended for quick testing)
This mode runs the entire stack with **zero external dependencies** or services. It starts an in-memory MongoDB server and handles generation tasks synchronously in a mock worker.

1. **Configure Environment:**
   Create `apps/api/.env`:
   ```env
   INFRA_MODE=memory
   GEMINI_API_KEY=your_gemini_api_key_here  # Optional: leave empty for valid mock paper generation
   ```
   Create `apps/web/.env.local`:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:4000
   NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
   ```

2. **Run:**
   ```bash
   pnpm dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

### Option B — Monorepo Docker Mode (Graded Production Setup)
This runs the full infrastructure utilizing MongoDB, Redis, and BullMQ background queue workers.

1. **Start Services:**
   Make sure Docker is running, then start MongoDB and Redis:
   ```bash
   pnpm infra:up
   ```

2. **Configure Environment:**
   Set `INFRA_MODE=docker` in `apps/api/.env` (default settings in `apps/api/.env.example`).
   Copy `apps/web/.env.local.example` to `apps/web/.env.local`.

3. **Run:**
   ```bash
   pnpm dev
   ```

---

## 2. Git Submission Plan

To push this monorepo to your GitHub repository:

1. **Initialize Git:**
   ```bash
   git init
   git branch -M main
   ```

2. **Add Remote:**
   ```bash
   git remote add origin https://github.com/your-username/veda-ai.git
   ```

3. **Ignore Build Artifacts:**
   The monorepo contains a root `.gitignore` that ignores all `node_modules`, `.next`, `.turbo`, and `.env` files. Ensure you do not force-commit them.

4. **Commit & Push:**
   ```bash
   git add .
   git commit -m "feat: complete vedaai full-stack assessment creator"
   git push -u origin main
   ```

---

## 3. Live Demo Deployment Plan

Deploying a monorepo with background workers, Redis, and WebSockets (Socket.io) requires separate targets for the frontend and the stateful backend API.

```
                  ┌───────────────────────────────┐
                  │      Vercel / Netlify         │
                  │   (Frontend Next.js App)      │
                  └──────────────┬────────────────┘
                                 │ HTTP / WebSockets
                                 ▼
                  ┌───────────────────────────────┐
                  │    Railway / Render / Render  │
                  │    (Backend Node.js API)      │
                  └──────┬───────────────┬────────┘
                         │               │
                         ▼               ▼
                  ┌────────────┐   ┌────────────┐
                  │  MongoDB   │   │  Upstash   │
                  │   Atlas    │   │   Redis    │
                  └────────────┘   └────────────┘
```

### 3.1 Backend API & Queue Worker (Render / Railway)
Since the backend uses Socket.io (WebSocket connections) and runs background workers, serverless environments (like Vercel) are not suitable. Deploy to a persistent runtime like **Railway** or **Render**:

1. **Database (MongoDB):**
   - Create a free cluster on **MongoDB Atlas**.
   - Get the connection string (e.g. `mongodb+srv://...`).

2. **Cache & Queue (Redis):**
   - Create a free managed Redis instance on **Upstash Redis** or **Redis Labs**.
   - Get the Redis connection URI (e.g. `rediss://...`).

3. **API Deploy (Railway / Render):**
   - Connect your GitHub repository.
   - Set the Root Directory to `apps/api` (or deploy from the monorepo root using `pnpm --filter @vedaai/api start`).
   - Configure Environment Variables:
     - `PORT` = `4000`
     - `INFRA_MODE` = `docker`
     - `MONGODB_URI` = `mongodb+srv://...`
     - `REDIS_URL` = `rediss://...`
     - `GEMINI_API_KEY` = `your_gemini_api_key`
     - `CORS_ORIGIN` = `https://your-frontend-domain.vercel.app`

### 3.2 Frontend (Vercel)
The web application is built on Next.js 14 and deploys seamlessly to **Vercel**:

1. **Deploy:**
   - Link the GitHub repo in Vercel.
   - Choose the Root Directory as `apps/web`.
   - Vercel automatically detects Next.js.

2. **Configure Environment Variables:**
   - `NEXT_PUBLIC_API_URL` = `https://your-backend-domain.railway.app`
   - `NEXT_PUBLIC_SOCKET_URL` = `https://your-backend-domain.railway.app` (essential for real-time WebSocket progress updates)
