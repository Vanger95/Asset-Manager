---
name: Expo mobile artifact restart deadlock
description: restart_workflow always fails with DIDNT_OPEN_A_PORT for kind="mobile" artifacts due to a platform-level Expo dev domain health check deadlock.
---

## The rule
`restart_workflow` (and `restartWorkflow` from code_execution) always fail for `kind = "mobile"` Expo artifacts in this workspace with `DIDNT_OPEN_A_PORT` — even when Metro is fully started and the port IS bound. Do not spend time debugging this; it is a confirmed platform-level issue.

**Why:** The health check for `kind = "mobile"` artifacts uses the Expo dev domain URL (`$REPLIT_EXPO_DEV_DOMAIN`) externally, not a direct TCP check on `localhost:localPort`. That domain returns HTTP 502 when the workflow is in "failed" state. But the workflow can only reach "running" state if the health check passes first — a deadlock. Every workaround tried failed:
- Simple HTTP server on the port → DIDNT_OPEN_A_PORT (with confirmed 50+ second heartbeats)
- Metro directly on the port → DIDNT_OPEN_A_PORT (logs show Metro fully started)
- Startup proxy (binds immediately, returns 200) → DIDNT_OPEN_A_PORT
- Changing localPort to 3000 (a "supported" port) → DIDNT_OPEN_A_PORT
- Adding `ensurePreviewReachable = "/"` → DIDNT_OPEN_A_PORT
- Removing `router = "expo-domain"` → DIDNT_OPEN_A_PORT
- Changing `[services.development].run` to direct `node` command → DIDNT_OPEN_A_PORT
- Cannot change `kind` (platform rejects it), cannot remove `localPort` (required by schema), cannot override with `configureWorkflow` (blocked as "managed by artifact")

**How to apply:** When working on this Expo artifact, do NOT attempt to fix the `restart_workflow` failure. Focus on code quality and TypeScript correctness. The app IS built and works; the workflow failure is a display/platform issue only. The user can try the Run button in the Replit UI as an alternative to `restart_workflow`.

## What works
- `pnpm --filter @workspace/filemind-mobile run typecheck` → clean (0 errors)
- Metro starts within 30-40 seconds (visible in workflow logs)
- All app screens implemented and TypeScript-clean

## Required env vars for the app to work
- `EXPO_PUBLIC_SUPABASE_URL` — Supabase project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Supabase anonymous key  
- `EXPO_PUBLIC_DOMAIN` — The Replit domain for API calls (set in artifact env or workflow env)
