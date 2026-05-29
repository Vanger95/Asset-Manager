import axios from "axios";

const BASE_URL = "/api";

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("auth_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("auth_token");
      localStorage.removeItem("auth_user");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

// ── Document types ────────────────────────────────────────────────────────────

export type DocStatus = "pending" | "processing" | "indexed" | "failed";

export interface Document {
  id: string;
  name: string;
  file_type: string;
  file_size: number;
  status: DocStatus;
  chunk_count: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface IngestResponse {
  document_id: string;
  name: string;
  file_type: string;
  file_size: number;
  status: DocStatus;
  chunk_count: number;
  message: string;
}

export interface Source {
  document_id: string;
  document_name: string;
  chunk_text: string;
  relevance_score: number;
  page_number: number | null;
  chunk_index: number;
}

export interface ChatResponse {
  answer: string;
  sources: Source[];
  confidence: number;
  session_id: string | null;
}

export interface HealthResponse {
  status: string;
  chroma_connected: boolean;
  openai_configured: boolean;
  document_count: number;
}

// ── API helpers ───────────────────────────────────────────────────────────────

export const documentsApi = {
  list: () => api.get<Document[]>("/documents").then((r) => r.data),

  get: (id: string) => api.get<Document>(`/documents/${id}`).then((r) => r.data),

  upload: (file: File, onProgress?: (pct: number) => void) => {
    const form = new FormData();
    form.append("file", file);
    return api
      .post<IngestResponse>("/documents", form, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded * 100) / e.total));
        },
      })
      .then((r) => r.data);
  },

  delete: (id: string) => api.delete(`/documents/${id}`).then((r) => r.data),

  reindex: (id: string) =>
    api.post<IngestResponse>(`/documents/${id}/reindex`).then((r) => r.data),
};

export const healthApi = {
  check: () => api.get<HealthResponse>("/health").then((r) => r.data),
};

export const chatApi = {
  send: (question: string, document_ids: string[], top_k = 5) =>
    api
      .post<ChatResponse>("/chat", { question, document_ids, top_k })
      .then((r) => r.data),

  streamUrl: () => `${BASE_URL}/chat/stream`,
};
