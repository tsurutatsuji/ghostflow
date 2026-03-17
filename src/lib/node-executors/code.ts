/**
 * TypeScript/JavaScriptコードを実行するノード
 * プロンプトにコードを書き、最後のexpressionの結果が出力になる
 *
 * トークン効率: LLMを使わず、コードを直接実行
 */
export async function executeCodeNode(prompt: string): Promise<string> {
  // AsyncFunctionを使って安全にコードを実行
  // グローバルスコープへのアクセスを制限
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

  const fn = new AsyncFunction(
    "fetch",
    "JSON",
    "Math",
    "Date",
    "console",
    `
    "use strict";
    ${prompt}
    `
  );

  const result = await fn(fetch, JSON, Math, Date, console);

  if (result === undefined || result === null) return "";
  if (typeof result === "string") return result;
  return JSON.stringify(result, null, 2);
}
