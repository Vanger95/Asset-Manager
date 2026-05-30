---
name: FileMind AI rebrand
description: DocAssist was rebranded to FileMind AI; key new pages, routes, and backend endpoint patterns added.
---

## What changed

DocAssist was fully rebranded to "FileMind AI — Chat With Every Business File". The artifact id (`artifacts/doc-assistant`) and DB are unchanged; only branding, pages, and routes changed.

## New pages
- `/` → `Landing.tsx` — full marketing landing page (hero, features, use cases, pricing, FAQ, footer)
- `/pricing` → `Pricing.tsx` — standalone public pricing page with comparison table
- `/ai-tools` → `AITools.tsx` — authenticated page; select tool + documents, calls backend, shows result

## New backend route
- `POST /api/ai/tools` — not in OpenAPI spec (not contract-first); uses direct fetch on the frontend
- Body: `{ tool, documentIds: number[], customPrompt? }`
- Fetches chunks from DB, builds GPT-4o-mini prompt per tool, returns `{ result, tool, documentNames }`
- File: `artifacts/api-server/src/routes/aiTools.ts`

## Navigation
- AppLayout sidebar now includes "AI Tools" (Sparkles icon) between Chat and Analytics
- Brain icon replaces FileText icon throughout (logo)

## App.tsx import pattern
All page imports (Landing, AITools, Pricing, and the original Dashboard/Documents/etc.) must be at the TOP of App.tsx before any component definitions. Placing page imports after function definitions causes Vite HMR "not defined" errors even though ES imports are technically hoisted.

**Why:** Vite's HMR partial evaluation can fail to resolve late-declared imports during hot updates.

## Pricing
Landing/Pricing pages show marketing tiers: Free $0 / Starter $19 / Pro $49 / Business $99. These are aspirational — actual Stripe plans in DB are still free/pro/team. Update Stripe products separately when ready to sell these tiers.
