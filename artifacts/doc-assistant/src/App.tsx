import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { shadcn } from "@clerk/themes";
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";

import { AppLayout } from "./components/layout/AppLayout";
import { Toaster } from "@/components/ui/toaster";

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(221 83% 53%)",
    colorBackground: "hsl(222 47% 11%)",
    colorInput: "hsl(216 34% 17%)",
    colorForeground: "hsl(213 31% 91%)",
    colorMutedForeground: "hsl(215 20% 65%)",
    colorDanger: "hsl(0 62% 30%)",
    colorNeutral: "hsl(216 34% 17%)",
    fontFamily: "Inter, sans-serif",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-card border border-border shadow-md rounded-2xl w-[440px] max-w-full overflow-hidden",
    card: "!bg-transparent",
    headerTitle: "text-foreground font-bold",
    headerSubtitle: "text-muted-foreground",
    formFieldLabel: "text-foreground",
    formFieldInput: "bg-input border-border text-foreground",
    footerActionLink: "text-primary hover:text-primary/90",
    footerActionText: "text-muted-foreground",
    socialButtonsBlockButton: "border-border bg-input hover:bg-input/80 text-foreground",
    socialButtonsBlockButtonText: "text-foreground font-medium",
  }
};

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in"><Redirect to="/dashboard" /></Show>
      <Show when="signed-out">
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground flex-col">
          <h1 className="text-4xl font-bold text-center mb-6">DocAssist</h1>
          <p className="text-xl text-muted-foreground text-center mb-8 max-w-md">
            The precision tool for knowledge workers to query and extract from dense documents.
          </p>
          <div className="flex gap-4">
            <a href={`${basePath}/sign-in`} className="bg-primary text-primary-foreground px-6 py-3 rounded-md font-medium hover:bg-primary/90">Sign In</a>
            <a href={`${basePath}/sign-up`} className="bg-card text-foreground border border-border px-6 py-3 rounded-md font-medium hover:bg-muted">Sign Up</a>
          </div>
        </div>
      </Show>
    </>
  );
}

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

const queryClient = new QueryClient();

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qClient = useQueryClient();
  const prevRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    return addListener(({ user }) => {
      const u = user?.id ?? null;
      if (prevRef.current !== undefined && prevRef.current !== u) qClient.clear();
      prevRef.current = u;
    });
  }, [addListener, qClient]);
  return null;
}

function ProtectedRoute({ component: Component, ...rest }: any) {
  return (
    <Route {...rest}>
      <Show when="signed-in"><AppLayout><Component /></AppLayout></Show>
      <Show when="signed-out"><Redirect to="/" /></Show>
    </Route>
  );
}

import Dashboard    from "./pages/Dashboard";
import Documents    from "./pages/Documents";
import ChatList     from "./pages/Sessions";
import ChatSession  from "./pages/Chat";
import Analytics    from "./pages/Analytics";
import Settings     from "./pages/Settings";
import Billing      from "./pages/Billing";
import Team         from "./pages/Team";
import AuditLogs    from "./pages/AuditLogs";

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProvider
        publishableKey={clerkPubKey}
        proxyUrl={clerkProxyUrl}
        appearance={clerkAppearance}
        routerPush={(to: string) => window.history.pushState(null, "", to)}
        routerReplace={(to: string) => window.history.replaceState(null, "", to)}
      >
        <QueryClientProvider client={queryClient}>
          <ClerkQueryClientCacheInvalidator />
          <Switch>
            <Route path="/" component={HomeRedirect} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />

            <ProtectedRoute path="/dashboard"      component={Dashboard}   />
            <ProtectedRoute path="/documents"      component={Documents}   />
            <ProtectedRoute path="/chat"           component={ChatList}    />
            <ProtectedRoute path="/chat/:sessionId" component={ChatSession} />
            <ProtectedRoute path="/analytics"      component={Analytics}   />
            <ProtectedRoute path="/billing"        component={Billing}     />
            <ProtectedRoute path="/team"           component={Team}        />
            <ProtectedRoute path="/audit-logs"     component={AuditLogs}   />
            <ProtectedRoute path="/settings"       component={Settings}    />
          </Switch>
          <Toaster />
        </QueryClientProvider>
      </ClerkProvider>
    </WouterRouter>
  );
}

export default App;
