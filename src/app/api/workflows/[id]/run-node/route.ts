import { NextRequest } from "next/server";
import { runClaude } from "@/lib/claude-runner";
import { executeNode as runNodeByType } from "@/lib/node-executors";
import type { NodeType } from "@/types/workflow";
import {
  loadAllSkills,
  buildSystemPrompt,
  autoSelectSkills,
} from "@/lib/skill-loader";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { nodeId, prompt, nodeType, skillIds } = await req.json();

  if (!prompt || !nodeId) {
    return new Response(JSON.stringify({ error: "prompt and nodeId required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const type: NodeType = nodeType || "ai";

  // LLM不要のノードタイプは同期実行して即返す
  if (type === "http" || type === "code" || type === "condition") {
    try {
      const result = await runNodeByType(type, prompt);
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "done", result })}\n\n`)
          );
          controller.close();
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    } catch (err) {
      const error = err instanceof Error ? err.message : "Unknown error";
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "error", error })}\n\n`)
          );
          controller.close();
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    }
  }

  // AI ノード: スキルからsystemPromptを構築
  let systemPrompt = "";
  if (skillIds && skillIds.length > 0) {
    systemPrompt = buildSystemPrompt(skillIds);
  } else {
    const allSkills = loadAllSkills();
    const autoIds = autoSelectSkills(prompt, allSkills);
    if (autoIds.length > 0) {
      systemPrompt = buildSystemPrompt(autoIds);
    }
  }

  // AI ノード: Claude CLI でストリーミング実行
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const handle = runClaude({
        prompt,
        systemPrompt: systemPrompt || undefined,
        onText: (text) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "text", text })}\n\n`));
        },
        onDone: (fullText) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done", result: fullText })}\n\n`));
          controller.close();
        },
        onError: (err) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "error", error: err })}\n\n`));
          controller.close();
        },
      });

      req.signal.addEventListener("abort", () => {
        handle.kill();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
