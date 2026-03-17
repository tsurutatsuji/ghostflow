/**
 * HTTP APIリクエストを実行するノード
 * プロンプトにJSON形式でリクエスト定義を書く:
 * { "url": "...", "method": "GET", "headers": {}, "body": {} }
 *
 * トークン効率: LLMを使わず、決定論的にAPIを呼ぶ
 */
export async function executeHttpNode(prompt: string): Promise<string> {
  const config = JSON.parse(prompt);
  const { url, method = "GET", headers = {}, body } = config;

  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();

  // JSONの場合は整形して返す
  try {
    const json = JSON.parse(text);
    return JSON.stringify(json, null, 2);
  } catch {
    return text;
  }
}
