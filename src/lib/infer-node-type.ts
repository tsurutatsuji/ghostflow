import type { NodeType } from "@/types/workflow";

/**
 * プロンプト内容からノードタイプを自動推定する（ルールベース）
 *
 * 設計方針: LLMは意思決定のためだけに使う。
 * HTTP/Code/Conditionで処理できるプロンプトを自動検出し、トークン消費を防ぐ。
 */
export function inferNodeType(prompt: string): NodeType {
  const trimmed = prompt.trim();

  // JSON構造で url / method キーがある → http
  if (isHttpJson(trimmed)) return "http";

  // fetch( / http:// / https:// で始まる → http
  if (/^(fetch\(|https?:\/\/)/.test(trimmed)) return "http";

  // 条件式パターン → condition
  if (isConditionPattern(trimmed)) return "condition";

  // コードパターン → code
  if (isCodePattern(trimmed)) return "code";

  // 上記に該当しない自然言語 → ai
  return "ai";
}

/** JSON形式で url + method を含む → HTTPリクエスト設定 */
function isHttpJson(text: string): boolean {
  if (!text.startsWith("{")) return false;
  try {
    const parsed = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && "url" in parsed;
  } catch {
    return false;
  }
}

/** 条件分岐パターン */
function isConditionPattern(text: string): boolean {
  // 短い式で比較演算子を含む（複数行でない）
  if (text.includes("\n")) return false;
  if (text.length > 200) return false;

  // 比較演算子パターン
  if (/[!=<>]=|[<>]/.test(text) && !text.includes("http")) return true;
  // ? "true" : "false" パターン
  if (/\?\s*["']/.test(text)) return true;

  return false;
}

/** コードパターン */
function isCodePattern(text: string): boolean {
  const codeKeywords = [
    /^return\s/m,
    /^const\s/m,
    /^let\s/m,
    /^var\s/m,
    /^function\s/m,
    /^import\s/m,
    /^export\s/m,
    /^class\s/m,
    /=>\s*\{/,
  ];
  return codeKeywords.some((re) => re.test(text));
}
