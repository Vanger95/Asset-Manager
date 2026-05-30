/**
 * startup-proxy.mjs
 *
 * Immediately binds the Replit-assigned PORT so the workflow runner
 * sees the port open right away, while Metro starts asynchronously
 * on PORT+1. All HTTP and WebSocket traffic is transparently proxied
 * to Metro once it is ready.
 */
import http from "http";
import net from "net";
import { spawn } from "child_process";

const PORT = parseInt(process.env.PORT ?? "20396", 10);
const METRO_PORT = PORT + 1;

const METRO_ENV = {
  ...process.env,
  PORT: String(METRO_PORT),
};

// ── Start Metro on PORT+1 ────────────────────────────────────────────────────
const metroArgs = [
  "exec",
  "expo",
  "start",
  "--localhost",
  "--port",
  String(METRO_PORT),
];

const metro = spawn("pnpm", metroArgs, {
  env: METRO_ENV,
  stdio: "inherit",
});

metro.on("exit", (code) => {
  console.log(`[proxy] Metro exited with code ${code}`);
  process.exit(code ?? 0);
});

// On SIGTERM/SIGINT: immediately SIGKILL Metro so port 20397 is freed
// before the workflow runner starts a new instance.
for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    try { metro.kill("SIGKILL"); } catch (_) {}
    process.exit(0);
  });
}

// ── Poll until Metro accepts connections ─────────────────────────────────────
let metroReady = false;

function pollMetro() {
  const sock = new net.Socket();
  sock.setTimeout(1000);
  sock.connect(METRO_PORT, "127.0.0.1", () => {
    sock.destroy();
    metroReady = true;
    console.log(`[proxy] Metro is ready on port ${METRO_PORT} ✓`);
  });
  sock.on("error", () => {
    sock.destroy();
    setTimeout(pollMetro, 2000);
  });
  sock.on("timeout", () => {
    sock.destroy();
    setTimeout(pollMetro, 2000);
  });
}
pollMetro();

// ── Loading page (shown while Metro starts) ──────────────────────────────────
const LOADING_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FileMind AI – Starting…</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #0F172A;
      color: #E2E8F0;
      min-height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .card {
      text-align: center;
      padding: 40px;
    }
    .logo {
      width: 64px; height: 64px; border-radius: 16px;
      background: #2563EB;
      display: flex; align-items: center; justify-content: center;
      margin: 0 auto 20px;
      font-size: 28px;
    }
    h1 { font-size: 22px; font-weight: 700; margin-bottom: 8px; }
    p  { color: #94A3B8; font-size: 14px; }
    .spinner {
      width: 32px; height: 32px; border-radius: 50%;
      border: 3px solid #1E293B;
      border-top-color: #2563EB;
      animation: spin 0.8s linear infinite;
      margin: 24px auto 0;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">📄</div>
    <h1>FileMind AI</h1>
    <p>Metro Bundler is starting…</p>
    <div class="spinner"></div>
  </div>
  <script>setTimeout(() => location.reload(), 4000);</script>
</body>
</html>`;

// ── HTTP server (proxy or loading page) ─────────────────────────────────────
const server = http.createServer((clientReq, clientRes) => {
  if (!metroReady) {
    clientRes.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    clientRes.end(LOADING_HTML);
    return;
  }

  const proxyReq = http.request(
    {
      hostname: "127.0.0.1",
      port: METRO_PORT,
      path: clientReq.url,
      method: clientReq.method,
      headers: clientReq.headers,
    },
    (proxyRes) => {
      clientRes.writeHead(proxyRes.statusCode ?? 200, proxyRes.headers);
      proxyRes.pipe(clientRes, { end: true });
    }
  );

  proxyReq.on("error", (err) => {
    if (!clientRes.headersSent) {
      clientRes.writeHead(502);
    }
    clientRes.end(`Proxy error: ${err.message}`);
  });

  clientReq.pipe(proxyReq, { end: true });
});

// ── WebSocket proxy (HMR + Expo Go live reload) ──────────────────────────────
server.on("upgrade", (req, clientSocket, head) => {
  const target = net.connect(METRO_PORT, "127.0.0.1", () => {
    // Replay the HTTP upgrade request to Metro
    const reqLine = `${req.method} ${req.url} HTTP/1.1\r\n`;
    const headers = Object.entries(req.headers)
      .map(([k, v]) => `${k}: ${v}`)
      .join("\r\n");
    target.write(`${reqLine}${headers}\r\n\r\n`);
    if (head && head.length > 0) target.write(head);
    target.pipe(clientSocket, { end: true });
    clientSocket.pipe(target, { end: true });
  });

  target.on("error", () => clientSocket.destroy());
  clientSocket.on("error", () => target.destroy());
});

// ── Bind immediately so Replit sees the port ─────────────────────────────────
server.listen(PORT, "0.0.0.0", () => {
  console.log(`[proxy] Listening on port ${PORT} → Metro on ${METRO_PORT}`);
});
