"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";

/* ── 型定義 ── */
interface TerminalMessage {
  type: "output" | "exit" | "error";
  data?: string;
  code?: number;
}

/* ── 特殊キーボタン（モバイル用） ── */
const SPECIAL_KEYS = [
  { label: "Tab", key: "\t" },
  { label: "Ctrl+C", key: "\x03" },
  { label: "Ctrl+D", key: "\x04" },
  { label: "Ctrl+L", key: "\x0c" },
  { label: "↑", key: "\x1b[A" },
  { label: "↓", key: "\x1b[B" },
  { label: "Esc", key: "\x1b" },
] as const;

/* ── メインコンポーネント ── */
export default function TerminalPage() {
  const router = useRouter();
  const termRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const xtermRef = useRef<import("@xterm/xterm").Terminal | null>(null);
  const fitAddonRef = useRef<import("@xterm/addon-fit").FitAddon | null>(null);

  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const sendInput = useCallback((data: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "input", data }));
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function init() {
      // Dynamic import（SSR回避）
      const { Terminal } = await import("@xterm/xterm");
      const { FitAddon } = await import("@xterm/addon-fit");
      const { WebLinksAddon } = await import("@xterm/addon-web-links");

      if (!mounted || !termRef.current) return;

      // xterm.js CSS を動的に挿入
      if (!document.getElementById("xterm-css")) {
        const link = document.createElement("link");
        link.id = "xterm-css";
        link.rel = "stylesheet";
        link.href = "/xterm.css";
        document.head.appendChild(link);
        // CSSが読み込まれるまで少し待つ
        await new Promise((r) => setTimeout(r, 100));
      }

      // ターミナル初期化
      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: "block",
        fontSize: 14,
        fontFamily: "'Geist Mono', 'Cascadia Code', 'Fira Code', monospace",
        theme: {
          background: "#0a0a0a",
          foreground: "#cccccc",
          cursor: "#22c55e",
          cursorAccent: "#0a0a0a",
          selectionBackground: "#44444480",
          black: "#0a0a0a",
          red: "#ef4444",
          green: "#22c55e",
          yellow: "#f59e0b",
          blue: "#3b82f6",
          magenta: "#a855f7",
          cyan: "#22d3ee",
          white: "#cccccc",
          brightBlack: "#555555",
          brightRed: "#f87171",
          brightGreen: "#4ade80",
          brightYellow: "#fbbf24",
          brightBlue: "#60a5fa",
          brightMagenta: "#c084fc",
          brightCyan: "#67e8f9",
          brightWhite: "#ffffff",
        },
        allowProposedApi: true,
        scrollback: 5000,
      });

      const fitAddon = new FitAddon();
      const webLinksAddon = new WebLinksAddon();

      term.loadAddon(fitAddon);
      term.loadAddon(webLinksAddon);
      term.open(termRef.current);
      fitAddon.fit();

      xtermRef.current = term;
      fitAddonRef.current = fitAddon;

      // WebSocket 接続
      const wsHost = window.location.hostname;
      const wsUrl = `ws://${wsHost}:3002`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mounted) return;
        setStatus("connected");
        term.focus();

        // 初期サイズを送信
        ws.send(JSON.stringify({
          type: "resize",
          cols: term.cols,
          rows: term.rows,
        }));
      };

      ws.onmessage = (event) => {
        if (!mounted) return;
        try {
          const msg: TerminalMessage = JSON.parse(event.data);
          switch (msg.type) {
            case "output":
              if (msg.data) term.write(msg.data);
              break;
            case "exit":
              term.writeln(`\r\n\x1b[33m[Session ended with code ${msg.code}]\x1b[0m`);
              setStatus("disconnected");
              break;
            case "error":
              term.writeln(`\r\n\x1b[31m[Error: ${msg.data}]\x1b[0m`);
              setStatus("disconnected");
              break;
          }
        } catch {
          // ignore parse errors
        }
      };

      ws.onclose = () => {
        if (!mounted) return;
        setStatus("disconnected");
        term.writeln("\r\n\x1b[33m[Connection closed]\x1b[0m");
      };

      ws.onerror = () => {
        if (!mounted) return;
        setStatus("disconnected");
      };

      // ターミナル入力 → WebSocket
      term.onData((data) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "input", data }));
        }
      });

      // リサイズ対応
      term.onResize(({ cols, rows }) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "resize", cols, rows }));
        }
      });

      // ウィンドウリサイズで fit
      const handleResize = () => fitAddon.fit();
      window.addEventListener("resize", handleResize);

      return () => {
        window.removeEventListener("resize", handleResize);
      };
    }

    init();

    return () => {
      mounted = false;
      wsRef.current?.close();
      xtermRef.current?.dispose();
    };
  }, []);

  // フルスクリーン切り替え
  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  }, []);

  // 再接続
  const reconnect = useCallback(() => {
    window.location.reload();
  }, []);

  // フルスクリーン変更の検知
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  // フルスクリーン切り替え時にフィット
  useEffect(() => {
    setTimeout(() => fitAddonRef.current?.fit(), 100);
  }, [isFullscreen]);

  const statusColor =
    status === "connected" ? "text-success" :
    status === "connecting" ? "text-running" :
    "text-error";

  const statusLabel =
    status === "connected" ? "Connected" :
    status === "connecting" ? "Connecting..." :
    "Disconnected";

  return (
    <div className="min-h-screen flex flex-col bg-bg">
      {/* ヘッダー */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-surface">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push("/")}
            className="text-text-dim hover:text-text transition-colors text-[0.85rem]"
          >
            ← GhostFlow
          </button>
          <span className="text-text text-[0.9rem]">Terminal</span>
          <span className={`text-[0.75rem] ${statusColor}`}>
            ● {statusLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {status === "disconnected" && (
            <button
              onClick={reconnect}
              className="px-3 py-1 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.8rem]"
            >
              Reconnect
            </button>
          )}
          <button
            onClick={toggleFullscreen}
            className="px-3 py-1 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.8rem]"
          >
            {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          </button>
        </div>
      </div>

      {/* ターミナル本体 */}
      <div
        ref={termRef}
        className="flex-1 px-1 py-1"
        style={{ minHeight: "calc(100vh - 100px)" }}
      />

      {/* モバイル用 特殊キーバー */}
      <div className="flex items-center gap-1 px-2 py-2 border-t border-border bg-surface overflow-x-auto">
        {SPECIAL_KEYS.map((k) => (
          <button
            key={k.label}
            onClick={() => sendInput(k.key)}
            className="px-3 py-1.5 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.75rem] whitespace-nowrap shrink-0"
          >
            {k.label}
          </button>
        ))}
      </div>
    </div>
  );
}
