import { useState } from "react";
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./lib/use-auth";
import { AppLayout } from "./components/layout/AppLayout";
import { Toaster } from "@/components/ui/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Brain, Loader2 } from "lucide-react";

import Landing from "./pages/Landing";
import AITools from "./pages/AITools";
import Pricing from "./pages/Pricing";
import Dashboard from "./pages/Dashboard";
import Documents from "./pages/Documents";
import ChatList from "./pages/Sessions";
import ChatSession from "./pages/Chat";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import Billing from "./pages/Billing";
import Team from "./pages/Team";
import AuditLogs from "./pages/AuditLogs";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const queryClient = new QueryClient();

function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const { signIn, signUp } = useAuth();
  const [, navigate] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      if (mode === "sign-in") {
        const { error } = await signIn(email, password);
        if (error) { setError(error.message); return; }
        navigate("/dashboard");
      } else {
        const { error } = await signUp(email, password);
        if (error) { setError(error.message); return; }
        setSuccessMsg("Account created! Check your email to confirm, then sign in.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm bg-card border-border shadow-lg rounded-2xl">
        <CardHeader className="space-y-3 pb-2">
          <div className="flex justify-center">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <Brain className="w-5 h-5 text-primary-foreground" />
            </div>
          </div>
          <CardTitle className="text-center text-xl font-bold">
            {mode === "sign-in" ? "Welcome back" : "Create your account"}
          </CardTitle>
          <CardDescription className="text-center text-muted-foreground text-sm">
            {mode === "sign-in" ? "Sign in to FileMind AI" : "Get started with FileMind AI"}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="bg-input border-border"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="bg-input border-border"
              />
            </div>
            {error && (
              <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{error}</p>
            )}
            {successMsg && (
              <p className="text-sm text-green-400 bg-green-500/10 rounded-lg px-3 py-2">{successMsg}</p>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {mode === "sign-in" ? "Sign In" : "Create Account"}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            {mode === "sign-in" ? (
              <>Don't have an account?{" "}
                <a href={`${basePath}/sign-up`} className="text-primary hover:underline">Sign up</a>
              </>
            ) : (
              <>Already have an account?{" "}
                <a href={`${basePath}/sign-in`} className="text-primary hover:underline">Sign in</a>
              </>
            )}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function ProtectedRoute({ component: Component, ...rest }: any) {
  const { user, loading } = useAuth();
  return (
    <Route {...rest}>
      {loading ? (
        <div className="flex items-center justify-center min-h-screen">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : user ? (
        <AppLayout><Component /></AppLayout>
      ) : (
        <Redirect to="/sign-in" />
      )}
    </Route>
  );
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="flex items-center justify-center min-h-screen">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );
  return user ? <Redirect to="/dashboard" /> : <Landing />;
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <AuthProvider>
        <QueryClientProvider client={queryClient}>
          <Switch>
            <Route path="/" component={HomeRedirect} />
            <Route path="/sign-in" component={() => <AuthPage mode="sign-in" />} />
            <Route path="/sign-up" component={() => <AuthPage mode="sign-up" />} />
            <Route path="/pricing" component={Pricing} />

            <ProtectedRoute path="/dashboard"       component={Dashboard} />
            <ProtectedRoute path="/documents"       component={Documents} />
            <ProtectedRoute path="/chat"            component={ChatList} />
            <ProtectedRoute path="/chat/:sessionId" component={ChatSession} />
            <ProtectedRoute path="/ai-tools"        component={AITools} />
            <ProtectedRoute path="/analytics"       component={Analytics} />
            <ProtectedRoute path="/billing"         component={Billing} />
            <ProtectedRoute path="/team"            component={Team} />
            <ProtectedRoute path="/audit-logs"      component={AuditLogs} />
            <ProtectedRoute path="/settings"        component={Settings} />
          </Switch>
          <Toaster />
        </QueryClientProvider>
      </AuthProvider>
    </WouterRouter>
  );
}

export default App;
