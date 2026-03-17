import { spawn, ChildProcess } from "child_process";
import type { TokenUsage } from "@/types/workflow";

export interface RunClaudeOptions {
  prompt: string;
  model?: string;
  allowedTools?: string;
  /** スキルから構築されたsystemPrompt（プロンプト先頭に結合される） */
  systemPrompt?: string;
  onText?: (text: string) => void;
  onDone?: (fullText: string) => void;
  onError?: (err: string) => void;
  timeoutMs?: number;
}

/** runClaudeAsync の戻り値（テキスト + トークン消費量） */
export interface ClaudeResult {
  text: string;
  usage: TokenUsage;
}

export interface ClaudeHandle {
  kill: () => void;
  process: ChildProcess;
  /** stream-json から抽出したトークン消費量（close後に確定） */
  usage: TokenUsage;
}

/**
 * Claude CLI (`claude -p`) を spawn して実行する。
 * ghost の claude-runner.ts を簡略化したもの。
 */
export function runClaude(options: RunClaudeOptions): ClaudeHandle {
  const {
    prompt: rawPrompt,
    model = "sonnet",
    allowedTools,
    systemPrompt,
    onText,
    onDone,
    onError,
    timeoutMs = 5 * 60 * 1000,
  } = options;

  // systemPrompt がある場合、プロンプトの先頭に結合する
  const prompt = systemPrompt
    ? `${systemPrompt}\n\n---\n\n${rawPrompt}`
    : rawPrompt;

  const args: string[] = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--model",
    model,
  ];

  if (allowedTools) {
    for (const tool of allowedTools.split(",")) {
      const trimmed = tool.trim();
      if (trimmed) {
        args.push("--allowedTools", trimmed);
      }
    }
  }

  const env = { ...process.env };
  delete env.CLAUDE_CODE;
  delete env.CLAUDECODE;

  if (process.platform === "win32" && !env.CLAUDE_CODE_GIT_BASH_PATH) {
    env.CLAUDE_CODE_GIT_BASH_PATH = "D:\\Git\\bin\\bash.exe";
  }

  env.LANG = "ja_JP.UTF-8";
  env.LC_ALL = "ja_JP.UTF-8";

  const quotedArgs = args.map((a) =>
    /[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a
  );
  const cmdLine = ["claude", ...quotedArgs].join(" ");
  const proc = spawn(cmdLine, [], {
    env,
    stdio: ["pipe", "pipe", "pipe"],
    shell: true,
    windowsHide: true,
  });

  proc.stdin?.on("error", () => {});
  proc.stdin?.write(prompt);
  proc.stdin?.end();

  const timeout = setTimeout(() => {
    proc.kill("SIGTERM");
  }, timeoutMs);

  let buffer = "";
  let lastText = "";
  let fullText = "";
  let stderrBuffer = "";

  // handle オブジェクトを先に定義（usage を共有するため）
  const handle: ClaudeHandle = {
    kill: () => {
      proc.kill("SIGTERM");
      clearTimeout(timeout);
    },
    process: proc,
    usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
  };

  function processLine(line: string) {
    if (!line.trim()) return;
    try {
      const event = JSON.parse(line);
      if (event.type === "assistant") {
        const content = event.message?.content;
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === "text" && block.text) {
              const currentText: string = block.text;
              const diff = currentText.slice(lastText.length);
              lastText = currentText;
              fullText = currentText;
              if (diff && onText) {
                onText(diff);
              }
            }
          }
        }
        // assistant メッセージの usage を抽出
        if (event.message?.usage) {
          const u = event.message.usage;
          handle.usage = {
            inputTokens: u.input_tokens || 0,
            outputTokens: u.output_tokens || 0,
            totalTokens: (u.input_tokens || 0) + (u.output_tokens || 0),
          };
        }
      }
      // result イベントからも usage を取得（最終的な値）
      if (event.type === "result" && event.usage) {
        handle.usage = {
          inputTokens: event.usage.input_tokens || 0,
          outputTokens: event.usage.output_tokens || 0,
          totalTokens: (event.usage.input_tokens || 0) + (event.usage.output_tokens || 0),
        };
      }
    } catch {
      // Non-JSON line
    }
  }

  proc.stdout?.on("data", (chunk: Buffer) => {
    buffer += chunk.toString().replace(/\r/g, "");
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      processLine(line);
    }
  });

  proc.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString().trim();
    if (text) stderrBuffer += text + "\n";
  });

  proc.on("close", (code) => {
    if (buffer.trim()) processLine(buffer);
    clearTimeout(timeout);

    if (code !== 0 && !fullText && onError) {
      const detail = stderrBuffer.trim()
        ? `: ${stderrBuffer.trim().slice(0, 500)}`
        : "";
      onError(`Claude CLI exited with code ${code}${detail}`);
    } else if (onDone) {
      onDone(fullText);
    }
  });

  proc.on("error", (err) => {
    clearTimeout(timeout);
    if (onError) onError(err.message);
  });

  return handle;
}

/** Promise版 — テキストとトークン消費量を返す */
export function runClaudeAsync(
  options: Omit<RunClaudeOptions, "onText" | "onDone" | "onError">
): Promise<ClaudeResult> {
  return new Promise((resolve, reject) => {
    const handle = runClaude({
      ...options,
      onDone: (text) => {
        resolve({ text, usage: handle.usage });
      },
      onError: (err) => reject(new Error(err)),
    });
  });
}
