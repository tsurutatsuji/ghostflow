/**
 * WebSocket Terminal Server
 * node-pty + ws でブラウザからリアルターミナルを操作
 * ポート: 3002
 */

import { WebSocketServer, WebSocket } from "ws";
import * as pty from "node-pty";
import * as http from "http";
import * as os from "os";

const PORT = 3002;
const SHELL = "D:\\Git\\bin\\bash.exe";
const HOME = os.homedir();

// 簡易トークン認証（GHOSTFLOW_PASSWORD 環境変数）
const AUTH_PASSWORD = process.env.GHOSTFLOW_PASSWORD || "";

function log(msg: string) {
  console.log(`[terminal-server] ${new Date().toISOString()} ${msg}`);
}

// HTTP サーバー（CORS + health check）
const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", port: PORT }));
    return;
  }

  res.writeHead(404);
  res.end("Not Found");
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws: WebSocket, req) => {
  // URL パラメータから認証トークンを取得
  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  const token = url.searchParams.get("token") || "";

  // パスワードが設定されている場合は認証チェック
  if (AUTH_PASSWORD && token !== AUTH_PASSWORD) {
    log("Authentication failed — closing connection");
    ws.send(JSON.stringify({ type: "error", data: "Authentication failed" }));
    ws.close(4001, "Unauthorized");
    return;
  }

  log("Client connected — spawning PTY");

  // PTY を spawn
  const ptyProcess = pty.spawn(SHELL, [], {
    name: "xterm-256color",
    cols: 120,
    rows: 30,
    cwd: HOME,
    env: {
      ...process.env,
      TERM: "xterm-256color",
    } as Record<string, string>,
  });

  log(`PTY spawned (pid: ${ptyProcess.pid})`);

  // PTY → WebSocket
  ptyProcess.onData((data: string) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "output", data }));
    }
  });

  ptyProcess.onExit(({ exitCode }) => {
    log(`PTY exited (code: ${exitCode})`);
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "exit", code: exitCode }));
      ws.close();
    }
  });

  // WebSocket → PTY
  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString());

      switch (msg.type) {
        case "input":
          ptyProcess.write(msg.data);
          break;
        case "resize":
          if (msg.cols && msg.rows) {
            ptyProcess.resize(msg.cols, msg.rows);
          }
          break;
        default:
          log(`Unknown message type: ${msg.type}`);
      }
    } catch {
      // プレーンテキストの場合はそのまま入力として扱う
      ptyProcess.write(raw.toString());
    }
  });

  ws.on("close", () => {
    log("Client disconnected — killing PTY");
    ptyProcess.kill();
  });

  ws.on("error", (err) => {
    log(`WebSocket error: ${err.message}`);
    ptyProcess.kill();
  });
});

server.listen(PORT, "0.0.0.0", () => {
  log(`Terminal server listening on ws://0.0.0.0:${PORT}`);
});

// Graceful shutdown
process.on("SIGINT", () => {
  log("Shutting down...");
  wss.clients.forEach((client) => client.close());
  server.close();
  process.exit(0);
});

process.on("SIGTERM", () => {
  log("Shutting down...");
  wss.clients.forEach((client) => client.close());
  server.close();
  process.exit(0);
});
