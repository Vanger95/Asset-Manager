import { ClerkProvider, Show, useAuth } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Switch, Route, Router, useLocation } from "wouter";
import { useEffect } from "react";

import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import AppLayout from "@/components/layout/AppLayout";

import Landing from "@/pages/Landing";
import SignInPage from "@/pages/SignIn";
import SignUpPage from "@/pages/SignUp";
import Dashboard from "@/pages/Dashboard";
import Jobs from "@/pages/Jobs";
import JobDetail from "@/pages/JobDetail";
import Candidates from "@/pages/Candidates";
import CandidateDetail from "@/pages/CandidateDetail";
import Analytics from "@/pages/Analytics";
import Billing from "@/pages/Billing";
import Settings from "@/pages/Settings";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component, ...rest }: any) {
  const { isLoaded, userId } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (isLoaded && !userId) {
      setLocation("/sign-in");
    }
  }, [isLoaded, userId, setLocation]);

  if (!isLoaded) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return <Component {...rest} />;
}

function MainRouter() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />

      <Route path="/dashboard">
        {() => (
          <AppLayout>
            <ProtectedRoute component={Dashboard} />
          </AppLayout>
        )}
      </Route>
      <Route path="/jobs">
        {() => (
          <AppLayout>
            <ProtectedRoute component={Jobs} />
          </AppLayout>
        )}
      </Route>
      <Route path="/jobs/:id">
        {() => (
          <AppLayout>
            <ProtectedRoute component={JobDetail} />
          </AppLayout>
        )}
      </Route>
      <Route path="/candidates">
        {() => (
          <AppLayout>
            <ProtectedRoute component={Candidates} />
          </AppLayout>
        )}
      </Route>
      <Route path="/candidates/:id">
        {() => (
          <AppLayout>
            <ProtectedRoute component={CandidateDetail} />
          </AppLayout>
        )}
      </Route>
      <Route path="/analytics">
        {() => (
          <AppLayout>
            <ProtectedRoute component={Analytics} />
          </AppLayout>
        )}
      </Route>
      <Route path="/billing">
        {() => (
          <AppLayout>
            <ProtectedRoute component={Billing} />
          </AppLayout>
        )}
      </Route>
      <Route path="/settings">
        {() => (
          <AppLayout>
            <ProtectedRoute component={Settings} />
          </AppLayout>
        )}
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

import { ThemeProvider } from "@/components/theme-provider";

function App() {
  const [, setLocation] = useLocation();
  const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || publishableKeyFromHost(window.location.hostname);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="recruit-rank-theme">
        <TooltipProvider>
          <ClerkProvider
            publishableKey={publishableKey || "pk_test_placeholder"}
            routerPush={(to: string) => setLocation(to)}
            routerReplace={(to: string) => setLocation(to, { replace: true })}
          >
            <Router base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <MainRouter />
            </Router>
          </ClerkProvider>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
