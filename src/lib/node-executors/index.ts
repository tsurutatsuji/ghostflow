import { executeAiNode } from "./ai";
import { executeHttpNode } from "./http";
import { executeCodeNode } from "./code";
import type { TokenUsage } from "@/types/workflow";

export type NodeType = "ai" | "http" | "code" | "condition";

/** ノード実行結果（テキスト + オプションでトークン消費量 + 使用スキルID） */
export interface NodeExecutionResult {
  text: string;
  tokenUsage?: TokenUsage;
  skillIds?: string[];
}

/**
 * ノードタイプに応じた実行関数を返す
 *
 * 設計方針:
 * - ai: LLMで実行（意思決定が必要な場合のみ）
 * - http: 決定論的にAPI呼び出し（LLM不要）
 * - code: 決定論的にコード実行（LLM不要）
 * - condition: 決定論的に条件分岐（LLM不要）
 */
export async function executeNode(
  type: NodeType | undefined,
  prompt: string,
  skillIds?: string[]
): Promise<NodeExecutionResult> {
  switch (type) {
    case "http": {
      const text = await executeHttpNode(prompt);
      return { text };
    }
    case "code": {
      const text = await executeCodeNode(prompt);
      return { text };
    }
    case "condition": {
      const text = await executeCodeNode(`return (${prompt}) ? "true" : "false"`);
      return { text };
    }
    case "ai":
    default: {
      const result = await executeAiNode(prompt, skillIds);
      return { text: result.text, tokenUsage: result.tokenUsage, skillIds: result.skillIds };
    }
  }
}
