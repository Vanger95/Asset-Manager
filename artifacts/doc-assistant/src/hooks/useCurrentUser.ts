import { useState, useEffect } from "react";
import { authFetch } from "../lib/use-auth";

export interface UserLimits {
  maxDocuments: number;
  maxStorageBytes: number;
  maxQueriesPerMonth: number;
  maxTeamMembers: number;
  encryptionAtRest: boolean;
  auditLogs: boolean;
  teamWorkspaces: boolean;
}

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  plan: "free" | "pro" | "team";
  planStatus: string;
  planExpiresAt: string | null;
  queriesThisMonth: number;
  createdAt: string;
  usage: { documents: number; storageBytes: number };
  limits: UserLimits;
}

export interface BillingStatus {
  plan: string;
  planStatus: string;
  planExpiresAt: string | null;
  stripeCustomerId: string | null;
  subscription: {
    id: string;
    status: string;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
}

export function useCurrentUser() {
  const [data, setData]       = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  useEffect(() => {
    authFetch("/api/users/me")
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return { data, loading, error };
}

export function useBillingStatus() {
  const [data, setData]       = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch("/api/billing/status")
      .then((r) => r.ok ? r.json() : null)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return { data, loading };
}
