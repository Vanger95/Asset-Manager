-- FileMind AI + RecruitRank — Supabase schema
-- Run this in the Supabase SQL editor (Dashboard → SQL Editor → New query)
-- Tables reference auth.users so Supabase Auth manages identities.

-- ─── FileMind AI tables ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.users (
    id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    plan        TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','team')),
    plan_status TEXT NOT NULL DEFAULT 'active',
    stripe_customer_id      TEXT,
    stripe_subscription_id  TEXT,
    query_count             INTEGER NOT NULL DEFAULT 0,
    query_reset_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.documents (
    id          BIGSERIAL PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    filename    TEXT NOT NULL,
    file_path   TEXT NOT NULL,
    file_type   TEXT NOT NULL,
    size_bytes  BIGINT NOT NULL DEFAULT 0,
    status      TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','indexed','failed')),
    chunk_count INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sessions (
    id           BIGSERIAL PRIMARY KEY,
    user_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    document_ids BIGINT[] NOT NULL DEFAULT '{}',
    message_count INTEGER NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.messages (
    id               BIGSERIAL PRIMARY KEY,
    session_id       BIGINT NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    role             TEXT NOT NULL CHECK (role IN ('user','assistant')),
    content          TEXT NOT NULL,
    sources          JSONB NOT NULL DEFAULT '[]',
    confidence_score REAL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.activity (
    id            BIGSERIAL PRIMARY KEY,
    user_id       UUID REFERENCES public.users(id) ON DELETE CASCADE,
    type          TEXT NOT NULL,
    description   TEXT NOT NULL,
    document_name TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── RecruitRank tables ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.rr_users (
    id                   UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    plan                 TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','agency')),
    plan_status          TEXT NOT NULL DEFAULT 'active',
    stripe_customer_id   TEXT,
    stripe_subscription_id TEXT,
    plan_expires_at      TIMESTAMPTZ,
    analyses_this_month  INTEGER NOT NULL DEFAULT 0,
    analyses_reset_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rr_jobs (
    id           BIGSERIAL PRIMARY KEY,
    user_id      UUID NOT NULL REFERENCES public.rr_users(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    description  TEXT,
    location     TEXT,
    salary_range TEXT,
    status       TEXT NOT NULL DEFAULT 'active',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rr_candidates (
    id                  BIGSERIAL PRIMARY KEY,
    job_id              BIGINT NOT NULL REFERENCES public.rr_jobs(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES public.rr_users(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    email               TEXT,
    filename            TEXT,
    file_path           TEXT,
    cv_text             TEXT,
    status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','analyzing','analyzed','failed')),
    match_score         INTEGER,
    summary             TEXT,
    strengths           TEXT[],
    weaknesses          TEXT[],
    matched_skills      TEXT[],
    missing_skills      TEXT[],
    interview_questions TEXT[],
    recommendation      TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Indexes ──────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_documents_user_id   ON public.documents(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id    ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_session_id ON public.messages(session_id);
CREATE INDEX IF NOT EXISTS idx_activity_user_id    ON public.activity(user_id);
CREATE INDEX IF NOT EXISTS idx_rr_jobs_user_id     ON public.rr_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_rr_candidates_job   ON public.rr_candidates(job_id);
CREATE INDEX IF NOT EXISTS idx_rr_candidates_user  ON public.rr_candidates(user_id);

-- ─── Row Level Security ───────────────────────────────────────────────────────

ALTER TABLE public.users        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rr_users     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rr_jobs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rr_candidates ENABLE ROW LEVEL SECURITY;

-- Users can read/write their own rows
CREATE POLICY "users_own" ON public.users      FOR ALL USING (auth.uid() = id);
CREATE POLICY "docs_own"  ON public.documents  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "sess_own"  ON public.sessions   FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "act_own"   ON public.activity   FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "rr_users_own" ON public.rr_users FOR ALL USING (auth.uid() = id);
CREATE POLICY "rr_jobs_own"  ON public.rr_jobs  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "rr_cands_own" ON public.rr_candidates FOR ALL USING (auth.uid() = user_id);

-- Messages: accessible if user owns the session
CREATE POLICY "msgs_own" ON public.messages FOR ALL
    USING (
        session_id IN (
            SELECT id FROM public.sessions WHERE user_id = auth.uid()
        )
    );

-- Service role bypass (needed for the FastAPI server using service_key)
CREATE POLICY "service_users"    ON public.users        FOR ALL TO service_role USING (true);
CREATE POLICY "service_docs"     ON public.documents    FOR ALL TO service_role USING (true);
CREATE POLICY "service_sessions" ON public.sessions     FOR ALL TO service_role USING (true);
CREATE POLICY "service_messages" ON public.messages     FOR ALL TO service_role USING (true);
CREATE POLICY "service_activity" ON public.activity     FOR ALL TO service_role USING (true);
CREATE POLICY "service_rr_users" ON public.rr_users     FOR ALL TO service_role USING (true);
CREATE POLICY "service_rr_jobs"  ON public.rr_jobs      FOR ALL TO service_role USING (true);
CREATE POLICY "service_rr_cands" ON public.rr_candidates FOR ALL TO service_role USING (true);

-- ─── Auto-update updated_at ───────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'users_updated_at')        THEN CREATE TRIGGER users_updated_at        BEFORE UPDATE ON public.users        FOR EACH ROW EXECUTE FUNCTION public.set_updated_at(); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'documents_updated_at')    THEN CREATE TRIGGER documents_updated_at    BEFORE UPDATE ON public.documents    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at(); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'sessions_updated_at')     THEN CREATE TRIGGER sessions_updated_at     BEFORE UPDATE ON public.sessions     FOR EACH ROW EXECUTE FUNCTION public.set_updated_at(); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'rr_users_updated_at')     THEN CREATE TRIGGER rr_users_updated_at     BEFORE UPDATE ON public.rr_users     FOR EACH ROW EXECUTE FUNCTION public.set_updated_at(); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'rr_jobs_updated_at')      THEN CREATE TRIGGER rr_jobs_updated_at      BEFORE UPDATE ON public.rr_jobs      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at(); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'rr_candidates_updated_at') THEN CREATE TRIGGER rr_candidates_updated_at BEFORE UPDATE ON public.rr_candidates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at(); END IF;
END $$;
