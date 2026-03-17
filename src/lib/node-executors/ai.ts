import { runClaudeAsync } from "../claude-runner";
import type { ClaudeResult } from "../claude-runner";
import type { TokenUsage } from "@/types/workflow";
import {
  loadAllSkills,
  buildSystemPrompt,
  autoSelectSkills,
} from "../skill-loader";

/** AIノード実行結果（テキスト + トークン消費量 + 使用スキルID） */
export interface AiNodeResult {
  text: string;
  tokenUsage: TokenUsage;
  skillIds: string[];
}

/** AI（Claude CLI）でプロンプトを実行する — デフォルトのノードタイプ */
export async function executeAiNode(
  prompt: string,
  skillIds?: string[]
): Promise<AiNodeResult> {
  let systemPrompt = "";
  let usedSkillIds: string[] = [];

  if (skillIds && skillIds.length > 0) {
    // 手動指定のスキルを使用
    systemPrompt = buildSystemPrompt(skillIds);
    usedSkillIds = skillIds;
  } else {
    // 自動選択: プロンプト内容からキーワードマッチで最適スキルを選ぶ
    const allSkills = loadAllSkills();
    const autoIds = autoSelectSkills(prompt, allSkills);
    if (autoIds.length > 0) {
      systemPrompt = buildSystemPrompt(autoIds);
      usedSkillIds = autoIds;
    }
  }

  const result: ClaudeResult = await runClaudeAsync({
    prompt,
    systemPrompt: systemPrompt || undefined,
    timeoutMs: 3 * 60 * 1000,
  });

  return {
    text: result.text,
    tokenUsage: result.usage,
    skillIds: usedSkillIds,
  };
}
