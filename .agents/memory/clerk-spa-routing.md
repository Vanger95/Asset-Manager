---
name: Clerk sign-in routing in wouter SPAs
description: Pattern for Clerk SignIn/SignUp components in wouter SPAs with a non-root base path. Covers path prop, route wildcards, and ProtectedRoute redirect.
---

## Rule

For React+Vite apps using wouter with a non-root BASE_URL (e.g. `/recruit-rank/`):

### SignIn / SignUp component props
```tsx
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
<SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={`${basePath}/dashboard`} />
```

### Wouter route must use wildcard
```tsx
<Route path="/sign-in/*?" component={SignInPage} />
<Route path="/sign-up/*?" component={SignUpPage} />
```
Without `/*?`, Clerk's internal sub-routing (verify-email, factor pages) breaks.

### ProtectedRoute must NOT call setLocation during render
```tsx
// WRONG - causes "Cannot update a component while rendering a different component"
if (!userId) { setLocation("/sign-in"); return null; }

// CORRECT - use useEffect
useEffect(() => {
  if (isLoaded && !userId) setLocation("/sign-in");
}, [isLoaded, userId, setLocation]);
if (!userId) return <Spinner />;  // render spinner while redirect happens
```

**Why:** React 19 strict mode prohibits state updates during render. The `setLocation` call from wouter triggers a re-render inside the render cycle.

**Reference:** See `artifacts/doc-assistant/src/App.tsx` for the canonical pattern used in this monorepo.
