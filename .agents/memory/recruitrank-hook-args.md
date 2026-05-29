---
name: Orval hook argument order
description: Orval-generated hooks without path params take (options?) only; hooks with path/query params take (params?, options?) — common source of TS2554 errors.
---

## Rule

When calling Orval-generated React Query hooks, check whether the hook takes query params:

- Hooks for endpoints with **no query/path params** (e.g. `useListRrJobs`): signature is `(options?)` — pass options directly, no leading `undefined`.
- Hooks for endpoints **with query params** (e.g. `useListRrCandidates(params?, options?)`): pass params first (or `undefined`), options second.

**Why:** Orval omits the params argument entirely for parameterless endpoints. Passing `(undefined, { query: {...} })` to a 1-arg hook causes `TS2554: Expected 0-1 arguments, but got 2`.

**How to apply:** Before calling a hook, grep its generated signature:
```
grep -A2 "^export function use<HookName>" lib/api-client-react/src/generated/api.ts
```
If the signature only shows `options?`, use `useHook({ query: {...} })`. If it shows `params?, options?`, use `useHook(params, { query: {...} })`.
