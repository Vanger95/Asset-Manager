# FileMind AI (formerly DocAssist)

AI-powered document SaaS — "Chat with every business file." Users upload PDFs, spreadsheets, contracts, policies, and reports, then ask questions and get instant answers with source citations. Powered by OpenAI GPT-4o-mini + text-embedding-3-small.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, proxied at `/api`)
- `pnpm --filter @workspace/doc-assistant run dev` — run the frontend (port 20941, proxied at `/`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `OPENAI_API_KEY` — OpenAI API key
- Required Clerk env: `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 19, Vite 7, Tailwind 4, shadcn/ui, wouter, @tanstack/react-query, framer-motion
- Auth: Clerk (`@clerk/react@6.7.2` + `@clerk/express`) with proxy middleware
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod, `drizzle-zod`
- AI: OpenAI GPT-4o-mini (chat) + text-embedding-3-small (embeddings)
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- File parsing: pdf-parse, mammoth (docx), xlsx

## Where things live

- `artifacts/api-server/src/routes/` — Express route handlers (documents, sessions, chat, analytics)
- `artifacts/api-server/src/lib/rag.ts` — RAG pipeline (chunk, embed, cosine similarity retrieval, streaming)
- `artifacts/api-server/src/lib/fileParser.ts` — PDF/CSV/TXT/DOCX/XLSX text extraction
- `artifacts/api-server/src/middlewares/clerkProxyMiddleware.ts` — Clerk proxy middleware
- `artifacts/api-server/uploads/` — uploaded files (auto-created at runtime)
- `artifacts/doc-assistant/src/App.tsx` — routing + Clerk provider
- `artifacts/doc-assistant/src/pages/` — Dashboard, Documents, Chat, Sessions, Analytics, Settings
- `artifacts/doc-assistant/src/lib/use-sse-chat.ts` — streaming SSE chat hook
- `lib/db/src/schema/` — Drizzle schema (documents, sessions, messages, chunks, activity)
- `lib/api-spec/` — OpenAPI spec (source of truth for API contract)
- `lib/api-client-react/src/generated/` — generated React Query hooks + Zod schemas

## Architecture decisions

- **Contract-first API**: OpenAPI spec drives code generation for both client hooks and server Zod validators. Never write fetch calls by hand.
- **Streaming chat via SSE**: The `/api/chat/sessions/:id/ask` endpoint is intentionally outside the OpenAPI spec (SSE doesn't map cleanly to OpenAPI 3.0). Frontend uses a custom `useSSEChat` hook.
- **In-process embedding**: Cosine similarity is computed in-process (no pgvector needed). Works for small-medium document sets; can be upgraded to pgvector at scale.
- **Background indexing**: Document uploads respond immediately (status `processing`) and index asynchronously via `setImmediate`. Clients should poll or refetch document status.
- **Clerk 6 with @clerk/shared 4**: `@clerk/react@6.7.2` requires `@clerk/shared@^4.14.0`. Do NOT downgrade either — they have breaking export changes between major versions.

## Product

- **Dashboard** — stats overview (total docs, chunks, queries, storage), recent activity feed
- **Documents** — upload via drag-and-drop, view processing status, delete/re-index
- **Sessions** — list of chat sessions; create new session by selecting indexed documents
- **Chat** — streaming GPT-4o-mini chat with source citation cards and confidence scores
- **Analytics** — query history with confidence scores and source counts
- **Settings** — user profile, theme preferences

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- **Clerk version pinning**: `@clerk/react@6.7.2` must use `@clerk/shared@4.14.0`. The 5.x → 6.x Clerk upgrade changed exports (`SignedIn`/`SignedOut` became `Show` in 6.x).
- **pdfParse import**: Use `const pdfModule = await import("pdf-parse") as any; const pdfParse = pdfModule.default ?? pdfModule;` — the ESM module doesn't always have `.default`.
- **DB schema arrays**: Use `integer("col").array()` not `import { array }` from `drizzle-orm/pg-core` (it doesn't exist as a named import in this version).
- **Run `pnpm run typecheck:libs` before server typecheck** after any schema changes — the server imports from compiled lib output.
- **SSE endpoint not in OpenAPI**: `/api/chat/sessions/:id/ask` uses SSE streaming. Do not add it to the spec or Orval will generate a non-streaming hook.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See the `clerk-auth` skill for Clerk setup and customization
