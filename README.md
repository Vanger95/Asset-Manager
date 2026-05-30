# FileMind AI + RecruitRank AI

A pnpm monorepo containing two SaaS products sharing a single FastAPI backend.

| Product | URL | Description |
|---|---|---|
| **FileMind AI** | `/` | Chat with every business file — PDFs, spreadsheets, contracts, and reports |
| **RecruitRank AI** | `/recruit-rank/` | AI-powered CV screening and candidate ranking |
| **API Server** | `/api` | Shared Python/FastAPI backend for both products |

---

## Features

### FileMind AI
- **Drag-and-drop upload** — PDF, DOCX, XLSX, CSV, TXT
- **Streaming chat** — Ask questions, get GPT-4o-mini answers with source citations
- **RAG pipeline** — ChromaDB vector search with cosine similarity scoring
- **Dashboard** — Document count, storage, query stats, recent activity
- **Analytics** — Query history with confidence scores and source counts
- **Audit logs** — Activity trail for Pro/Team plans
- **Billing** — Stripe-powered Free / Pro / Team plans

### RecruitRank AI
- **Job postings** — Create and manage open roles with descriptions
- **CV upload** — Batch upload candidate resumes (PDF, DOCX)
- **AI scoring** — GPT-4o-mini match score, recommendation, and skill extraction
- **Candidate ranking** — Sort by score, view analysis breakdown
- **Billing** — Free / Pro / Agency plans via Stripe

---

## Tech Stack

### Backend (`artifacts/api-server/`)
| Layer | Technology |
|---|---|
| Runtime | Python 3.12 |
| Framework | FastAPI + Uvicorn |
| Auth | Supabase JWT verification (PyJWT) |
| Database | Supabase (PostgreSQL) via `supabase-py` |
| Vector store | ChromaDB (persistent, cosine similarity) |
| AI | OpenAI GPT-4o-mini (chat) + text-embedding-3-small (embeddings) |
| Payments | Stripe (`stripe-python` 15.x, `StripeClient`) |
| File parsing | pypdf, python-docx, openpyxl, pandas |
| Config | pydantic-settings |

### Frontend (`artifacts/doc-assistant/`, `artifacts/recruit-rank/`)
| Layer | Technology |
|---|---|
| Framework | React 19 + Vite 7 |
| Language | TypeScript 5.9 |
| Styling | Tailwind CSS 4 + shadcn/ui |
| Auth | Supabase Auth (`@supabase/supabase-js`) |
| Data fetching | TanStack React Query |
| Routing | wouter |
| Animations | Framer Motion |

### Monorepo
- **pnpm workspaces** — package isolation and shared libs
- **Node.js 24** — tooling and frontend builds

---

## Project Structure

```
├── artifacts/
│   ├── api-server/          # Python FastAPI backend
│   │   ├── app.py           # FastAPI app + router registration
│   │   ├── main.py          # Uvicorn entrypoint
│   │   ├── auth.py          # Supabase JWT verification (fail-closed)
│   │   ├── config.py        # pydantic-settings (reads env vars)
│   │   ├── database.py      # Supabase client singleton
│   │   ├── chroma.py        # ChromaDB client + collection helpers
│   │   ├── routes/          # Route handlers
│   │   │   ├── documents.py
│   │   │   ├── sessions.py
│   │   │   ├── chat.py      # SSE streaming chat
│   │   │   ├── analytics.py
│   │   │   ├── audit.py
│   │   │   ├── billing.py
│   │   │   ├── users.py
│   │   │   ├── rr_jobs.py
│   │   │   ├── rr_candidates.py
│   │   │   ├── rr_analytics.py
│   │   │   └── rr_billing.py
│   │   ├── lib/
│   │   │   ├── rag.py       # RAG pipeline (embed → ChromaDB → stream)
│   │   │   ├── file_parser.py
│   │   │   ├── rr_analysis.py
│   │   │   └── plans.py
│   │   ├── supabase_schema.sql  # Run once in Supabase SQL editor
│   │   └── uploads/         # Uploaded files (runtime, gitignored)
│   │
│   ├── doc-assistant/       # FileMind AI React frontend
│   │   └── src/
│   │       ├── App.tsx
│   │       ├── pages/       # Dashboard, Documents, Chat, Sessions, Analytics, …
│   │       ├── components/
│   │       └── lib/
│   │           ├── supabase.ts   # Supabase client (lazy init)
│   │           ├── use-auth.ts   # Auth hook
│   │           ├── auth-fetch.ts # Authenticated fetch wrapper
│   │           └── query-keys.ts # Centralized React Query keys
│   │
│   └── recruit-rank/        # RecruitRank AI React frontend
│
└── lib/                     # Shared TypeScript libraries
```

---

## Setup

### 1. Prerequisites

- Node.js 24+
- pnpm 9+
- Python 3.12+
- A [Supabase](https://supabase.com) project
- An [OpenAI](https://platform.openai.com) API key

### 2. Install dependencies

```bash
pnpm install
pip install -r artifacts/api-server/requirements.txt
```

### 3. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a new project
2. In the SQL editor, run `artifacts/api-server/supabase_schema.sql` to create all tables
3. Copy your project URL, anon key, service role key, and JWT secret from **Project Settings → API**

### 4. Set environment variables

Create a `.env` file or add these as secrets in your deployment environment:

```env
# Supabase — backend
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_KEY=your-service-role-key
SUPABASE_JWT_SECRET=your-jwt-secret

# Supabase — frontend (Vite)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key

# OpenAI
OPENAI_API_KEY=sk-...

# Stripe (optional — required for paid plans)
STRIPE_SECRET_KEY=sk_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRO_PRICE_ID=price_...
STRIPE_TEAM_PRICE_ID=price_...
STRIPE_RR_PRO_PRICE_ID=price_...
STRIPE_RR_AGENCY_PRICE_ID=price_...
```

### 5. Run locally

```bash
# Terminal 1 — API server (port 8080)
cd artifacts/api-server && python main.py

# Terminal 2 — FileMind AI frontend
pnpm --filter @workspace/doc-assistant run dev

# Terminal 3 — RecruitRank AI frontend
pnpm --filter @workspace/recruit-rank run dev
```

---

## API Reference

All routes are prefixed with `/api` and require a `Authorization: Bearer <supabase_jwt>` header unless noted.

### Health
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | — | Liveness check |

### Documents
| Method | Path | Description |
|---|---|---|
| GET | `/api/documents` | List user's documents |
| POST | `/api/documents/upload` | Upload + begin indexing |
| DELETE | `/api/documents/{id}` | Delete document + chunks |

### Chat Sessions
| Method | Path | Description |
|---|---|---|
| GET | `/api/sessions` | List sessions |
| POST | `/api/sessions` | Create session (validates doc ownership) |
| GET | `/api/sessions/{id}` | Session + messages |
| DELETE | `/api/sessions/{id}` | Delete session |
| POST | `/api/chat/sessions/{id}/ask` | **SSE** — stream GPT answer |

### Analytics & Audit
| Method | Path | Description |
|---|---|---|
| GET | `/api/analytics` | Combined stats + activity + query history |
| GET | `/api/analytics/stats` | Stats only |
| GET | `/api/analytics/recent-activity` | Recent activity feed |
| GET | `/api/analytics/query-history` | Query history with confidence scores |
| GET | `/api/audit-logs` | Paginated audit log (Pro/Team) |

### Billing
| Method | Path | Description |
|---|---|---|
| GET | `/api/billing/status` | Current plan + Stripe info |
| POST | `/api/billing/checkout` | Create Stripe checkout session |
| POST | `/api/billing/portal` | Open Stripe billing portal |
| POST | `/api/billing/webhook` | Stripe webhook (requires signature) |

### RecruitRank
| Method | Path | Description |
|---|---|---|
| GET | `/api/rr/jobs` | List jobs |
| POST | `/api/rr/jobs` | Create job |
| GET | `/api/rr/jobs/{id}` | Job + ranked candidates |
| DELETE | `/api/rr/jobs/{id}` | Delete job |
| POST | `/api/rr/candidates/upload` | Upload CV for analysis |
| GET | `/api/rr/analytics` | Usage analytics |
| GET | `/api/rr/billing/status` | RR plan info |
| POST | `/api/rr/billing/checkout` | RR checkout |

---

## Architecture Notes

**Supabase JWT auth is fail-closed** — every protected endpoint requires a valid, signature-verified JWT. If `SUPABASE_JWT_SECRET` is missing the server returns `503` rather than accepting unverified tokens.

**Stripe webhooks are fail-closed** — webhook endpoints return `503` when `STRIPE_WEBHOOK_SECRET` is not set. Plan upgrades only take effect after signature verification.

**Document ownership is enforced** — `POST /api/sessions` validates all `documentIds` belong to the authenticated user before creating a session. Doc name lookups in chat include a `user_id` filter to prevent cross-tenant metadata disclosure.

**ChromaDB per-user collections** — each user gets their own ChromaDB collection (`user_{id}`) so chunk queries are always scoped to a single tenant.

**Background indexing** — document uploads respond immediately with status `processing` and index asynchronously. Poll `GET /api/documents` to check when status becomes `indexed`.

**SSE streaming chat** — `/api/chat/sessions/{id}/ask` uses Server-Sent Events. The client receives `{ content }` tokens during generation, then a final `{ done, sources, confidence }` event.

---

## Plans

### FileMind AI
| Plan | Documents | Queries/month | Storage |
|---|---|---|---|
| Free | 10 | 50 | 100 MB |
| Pro | 500 | 5,000 | 10 GB |
| Team | 2,000 | 20,000 | 100 GB |

### RecruitRank AI
| Plan | Analyses/month | Active jobs |
|---|---|---|
| Free | 5 | 3 |
| Pro | 100 | 25 |
| Agency | 1,000 | unlimited |

---

## Development Commands

```bash
pnpm run typecheck          # Full typecheck (all packages)
pnpm run build              # Build all packages
pnpm --filter @workspace/doc-assistant run typecheck
pnpm --filter @workspace/recruit-rank run typecheck
```

---

## License

MIT
