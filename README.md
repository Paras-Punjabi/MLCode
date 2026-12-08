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
│   │   │   ├── clients/                    # Internal HTTP clients for decoupled services
│   │   │   ├── config/                     # Clerk client setup
│   │   │   ├── controllers/                # Gateway admin, auth & user controllers
│   │   │   ├── middlewares/                # Auth, error & HTTP logging middlewares
│   │   │   ├── routes/                     # Gateway API & /notebook proxy routes
│   │   │   ├── services/                   # Proxy & user aggregation services
│   │   │   ├── types/                      # Express request type augmentations
│   │   │   ├── utils/                      # Admin user, Clerk & notebook title proxy helpers
│   │   │   ├── app.ts
│   │   │   ├── http-server.ts
│   │   │   └── server.ts
│   │   ├── problem-service/                # Problem catalog CRUD & Redis LFU caching
│   │   │   ├── controllers/                # Public & internal problem controllers
│   │   │   ├── routes/                     # Public & /internal routes
│   │   │   ├── services/                   # Problem & internal catalog services
│   │   │   ├── utils/                      # Pagination & MinIO upload helpers
│   │   │   ├── app.ts
│   │   │   └── server.ts
│   │   ├── submission-service/             # Kafka producer/consumer & MinIO grading pipeline
│   │   │   ├── consumers/                  # Kafka submission consumer worker
│   │   │   ├── controllers/                # Public & internal submission controllers
│   │   │   ├── routes/                     # Public & /internal routes
│   │   │   ├── scripts/                    # CLI helpers (enqueue-submission)
│   │   │   ├── services/                   # Submission & internal analytics services
│   │   │   ├── utils/                      # Query, schema validation & answer comparison
│   │   │   ├── app.ts
│   │   │   └── server.ts
│   │   ├── container-service/              # K8s notebook pod provisioning, metrics & SSE status
│   │   │   ├── controllers/                # Session & internal container controllers
│   │   │   ├── routes/                     # Public & /internal routes
│   │   │   ├── services/                   # Container & internal telemetry services
│   │   │   ├── utils/                      # K8s pod, manifest, metrics & validation helpers
│   │   │   ├── app.ts
│   │   │   └── server.ts
│   │   └── notebook-worker/                # Python JupyterLab + watchdog MinIO sync image
│   │       ├── app.py                      # Workspace init (main.ipynb, README.md, datasets)
│   │       ├── object_store.py             # MinIO client wrapper
│   │       ├── watch_files.py              # Watchdog sync daemon
│   │       ├── Dockerfile
│   │       ├── docker-compose.yml
│   │       └── requirements.txt
│   ├── packages/
│   │   ├── cache/                          # RedisCache & Cache interfaces
│   │   │   └── interfaces/
│   │   ├── common/                         # ApiError, internal auth middleware & interfaces
│   │   │   └── interfaces/
│   │   ├── config/                         # Environment configuration (env.config.ts)
│   │   ├── database/                       # Drizzle schema, DB connector & SQL seed helpers
│   │   ├── kafka/                          # KafkaService & Queue interfaces
│   │   │   └── interfaces/
│   │   ├── logger/                         # Winston logger service & HTTP logger middleware
│   │   └── storage/                        # MinIO client, MinioService & ObjectStore interface
│   │       └── interfaces/
│   ├── infra/
│   │   └── k8s/                            # Kubernetes manifests (namespace, RBAC, Postgres, Redis, Kafka, MinIO)
│   ├── server.ts                           # Multi-service entrypoint & shutdown coordinator
│   ├── package.json                        # Shared backend scripts & dependencies
│   ├── tsconfig.json
│   └── .env.example
├── frontend/
│   ├── app/                                # Next.js App Router pages, metadata & AI/SEO endpoints
│   │   ├── (problem-pages)/
│   │   │   ├── problems/[problemSlug]/     # Problem workspace, Jupyter view & submissions
│   │   │   └── problemset/                 # Paginated problem catalog with status filters
│   │   ├── (user-pages)/
│   │   │   ├── admin/                      # Admin console & admin problemset management
│   │   │   ├── profile/                    # User profile, settings & active notebooks
│   │   │   ├── user/[username]/            # Public user profile & progress charts
│   │   │   └── page.tsx                    # Landing page
│   │   ├── features/                       # Platform features page
│   │   ├── llms.txt/                       # Concise LLM discovery endpoint
│   │   ├── llms-full.txt/                  # Extended LLM discovery endpoint
│   │   ├── manifest.ts                     # Web app manifest
│   │   ├── robots.ts                       # Robots rules
│   │   ├── sitemap.ts                      # Dynamic sitemap
│   │   ├── layout.tsx
│   │   └── providers.tsx
│   ├── components/                         # UI & feature components
│   │   ├── admin/                          # AdminAnalytics, AdminCluster, AdminHeader, AdminProblemSet, AdminUsers
│   │   ├── nav/                            # Navbar, AdminNavLink, MobileNavMenu, UserMenu
│   │   ├── ui/                             # shadcn/ui primitives
│   │   ├── Architecture.tsx
│   │   ├── BrandLogo.tsx
│   │   ├── CreateProblemForm.tsx
│   │   ├── DifficultyProgressChart.tsx
│   │   ├── ErrorState.tsx
│   │   ├── Footer.tsx
│   │   ├── HeroSection.tsx
│   │   ├── Loader.tsx
│   │   ├── NotebooksList.tsx
│   │   ├── ProblemDetails.tsx
│   │   ├── SubmissionDetails.tsx
│   │   ├── TablePagination.tsx             # Reusable table pagination & slicing helper
│   │   └── UserProfile.tsx
│   ├── configs/                            # Axios configuration
│   ├── contexts/                           # Clerk + MLCode AuthContext
│   ├── hooks/                              # Custom React hooks (useAxios)
│   ├── lib/                                # Shared types, SEO, GEO & formatting helpers
│   ├── public/                             # Static SVG/PNG/JPG assets
│   ├── types/                              # Global TypeScript declarations
│   ├── proxy.ts                            # Next.js Clerk middleware proxy
│   ├── next.config.ts
│   ├── package.json
│   └── tsconfig.json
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
> Available scripts: `dev`, `dev:gateway`, `dev:problem`, `dev:submission`, `dev:container`, `dev:submission-consumer`, `build`, `typecheck`, `start`, `start:submission-consumer`, `db:generate`, `db:migrate`, `db:push`.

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
