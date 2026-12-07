# MLCode — Machine Learning Coding Platform

MLCode is a microservices-based coding platform built for solving machine learning challenges in live Kubernetes-orchestrated Jupyter notebook environments. It pairs a modern Next.js frontend with Node.js/TypeScript backend microservices, Clerk authentication and membership tiers, PostgreSQL (Drizzle ORM), Redis caching, Apache Kafka, MinIO object storage, and an automated Python notebook worker.

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                             Frontend                               │
│        (Next.js 16, React 19, TypeScript, Tailwind CSS v4)         │
└───────────────────────────────┬────────────────────────────────────┘
                                │
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│                       API Gateway Service                          │
│  Clerk Auth & Roles · HTTP/WS Jupyter Proxy · Admin & User APIs    │
└──────────┬────────────────────┬────────────────────┬───────────────┘
           │                    │                    │
  ┌────────▼────────┐  ┌────────▼────────┐  ┌────────▼────────┐
  │ Problem Service │  │   Submission    │  │   Container     │
  │ (Catalog + LFU) │  │ Service & Kafka │  │ Service (K8s)   │
  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘
           │                    │                    │
  ┌────────▼────────────────────▼────────────────────▼───────────────┐
  │                      Shared Infrastructure                       │
  │   PostgreSQL (Drizzle) · Redis · MinIO (S3) · Apache Kafka       │
  └──────────────────────────────────────────────────────────────────┘
                                │
                                ▼
                 Kubernetes Notebook Worker Pods
            (paraspunjabi2002/mlcode_notebook:1.2.0)
```

---

## Key Features

- **Interactive ML Problem Solving**
  - Browse problems by difficulty (`EASY`, `MEDIUM`, `HARD`), search by title/number/tag, and inspect Markdown problem statements (`remark-gfm`).
  - Spin up isolated JupyterLab environments per problem via Kubernetes Deployments & Services with live Server-Sent Events (SSE) pod status updates.
  - Real-time notebook file synchronization (`watchdog`) between the worker pod and MinIO (`notebooks` / `datasets`).
- **Automated Submission Grading**
  - Asynchronous submission processing through Apache Kafka (`submissions` topic).
  - Zod schema validation and numeric/string tolerance checks against ground-truth answers stored in MinIO (`answers`).
- **Role-Based Notebook Concurrency**
  - Resolves Clerk organization memberships (`org:member`, `org:pro_member`, `org:admin`) cleanly at the API Gateway (`x-user-role`).
  - **Members**: up to `1` concurrent active notebook session (configurable via `MEMBER_MAX_NOTEBOOK_SESSIONS`).
  - **Pro Members & Admins**: multiple concurrent notebook sessions across different problems (`PRO_MEMBER_MAX_NOTEBOOK_SESSIONS`, default `5`).
  - Membership tier badges are displayed across the Navbar, Account Settings, Active Notebooks, Public Profiles, and Admin Console.
- **Public & Private User Profiles**
  - Manage profile details, avatar, password, and active notebook sessions under `/profile`.
  - Public profiles (`/user/[username]`) showcase user rank/plan badge, completion KPIs, a Recharts **Progress by Difficulty** donut chart, and recent activity.
- **Admin Console (`/admin`)**
  - **Analytics**: Live Kubernetes pod & cluster node CPU/memory telemetry, submission activity trends, problem breakdown charts, and pod log/event inspection & termination.
  - **Problems**: Create and edit problems with dataset/answer uploads, Markdown preview, difficulty category cards, topic filters, and `List` / `By Difficulty` / `By Topic` views.
  - **Users**: Registered user KPIs, plan/activity filters, and a User Details inspect modal with active notebook management and recent submissions.

---

## Tech Stack

### Backend & Worker
- **Runtime & Language**: Node.js (v21+), TypeScript, Express.js v5
- **Database**: PostgreSQL with Drizzle ORM (`drizzle-kit`)
- **Caching**: Redis (`ioredis`)
- **Message Queue**: Apache Kafka (`kafkajs`)
- **Object Storage**: MinIO (`minio`)
- **Orchestration**: Kubernetes (`@kubernetes/client-node`)
- **Authentication**: Clerk (`@clerk/express`)
- **Logging**: Winston with async `request-context` correlation
- **Notebook Worker**: Python (`jupyterlab`, `notebook`, `watchdog`, `minio`, `numpy`, `pandas`, `scikit-learn`, `matplotlib`, `seaborn`)

### Frontend
- **Framework**: Next.js 16 (App Router), React 19, TypeScript
- **Styling & UI**: Tailwind CSS v4, shadcn/ui, Radix UI, Framer Motion, Lucide React
- **Data & Charts**: Axios, `axios-hooks`, React Hook Form, Recharts, `react-markdown`, `remark-gfm`, Sonner

---

## Project Structure

```
MLCode/
├── backend/
│   ├── apps/
│   │   ├── api-gateway/                    # Clerk auth, HTTP/WS notebook proxy, admin & user APIs
│   │   ├── problem-service/                # Problem catalog CRUD & Redis LFU caching
│   │   ├── submission-service/             # Kafka producer/consumer & MinIO grading pipeline
│   │   ├── container-service/              # K8s notebook pod provisioning, metrics & SSE status
│   │   └── notebook-worker/                # Python JupyterLab + watchdog MinIO sync image
│   ├── packages/
│   │   ├── cache/                          # RedisCache, LFURedisCache & cache interfaces
│   │   ├── common/                         # ApiError, request-context & shared interfaces
│   │   ├── config/                         # Environment configuration (env.config.ts)
│   │   ├── database/                       # Drizzle schema, DB connector & SQL seed helpers
│   │   ├── kafka/                          # KafkaService, producers/consumers & queue interfaces
│   │   ├── logger/                         # Winston logger service & HTTP logger middleware
│   │   └── storage/                        # MinIO client, MinioService & ObjectStore interface
│   ├── infra/
│   │   └── k8s/                            # Kubernetes manifests (namespace, RBAC, infra services)
│   ├── server.ts                           # Multi-service entrypoint & shutdown coordinator
│   ├── package.json                        # Single shared backend package.json
│   └── tsconfig.json
├── frontend/
│   ├── app/                                # Next.js routes ((problem-pages), (user-pages), features)
│   ├── components/                         # UI, admin console tabs, profile, problem & chart views
│   ├── configs/                            # Axios configuration
│   ├── contexts/                           # Clerk + MLCode AuthContext
│   ├── hooks/                              # Custom React hooks
│   ├── lib/                                # Shared types & helpers
│   └── package.json
└── README.md
```

---

## Getting Started

### 1. Infrastructure (Kubernetes)
Apply the Kubernetes manifests in `backend/infra/k8s/`:
```bash
kubectl apply -f backend/infra/k8s/namespace.yml
kubectl apply -f backend/infra/k8s/
```

### 2. Backend Microservices (`backend`)
1. Configure `backend/.env` using `backend/.env.example` as reference (PostgreSQL, Redis, MinIO, Kafka, Clerk keys/roles, service URLs, `CURRENT_SERVICE`, and optional `MEMBER_MAX_NOTEBOOK_SESSIONS` / `PRO_MEMBER_MAX_NOTEBOOK_SESSIONS`).
2. Install dependencies, push the database schema, and start services:
```bash
cd backend
npm install
npm run db:push
npm run dev
```
> Available scripts: `dev`, `dev:gateway`, `dev:problem`, `dev:submission`, `dev:container`, `build`, `typecheck`, `start`, `submission-consumer`, `db:generate`, `db:migrate`, `db:push`.

### 3. Frontend (`frontend`)
1. Configure `frontend/.env` with your Clerk keys and `NEXT_PUBLIC_BACKEND_URL`.
2. Install dependencies and run the development server:
```bash
cd frontend
npm install
npm run dev
```
> Verify types and linting with `npx tsc --noEmit` and `npm run lint`.

### 4. Notebook Worker Image (`backend/apps/notebook-worker`)
Docker image: [`paraspunjabi2002/mlcode_notebook`](https://hub.docker.com/r/paraspunjabi2002/mlcode_notebook)
```bash
cd backend/apps/notebook-worker
docker buildx build -t paraspunjabi2002/mlcode_notebook:1.2.0 .
```
