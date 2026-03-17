import { readFileSync } from "fs";
import { join } from "path";

interface Settings {
  discordWebhookUrl?: string;
}

function loadSettings(): Settings {
  try {
    return JSON.parse(
      readFileSync(join(process.cwd(), "data", "settings.json"), "utf-8")
    );
  } catch {
    return {};
  }
}

export async function notifyDiscord(message: string): Promise<boolean> {
  const settings = loadSettings();
  if (!settings.discordWebhookUrl) return false;

  try {
    const res = await fetch(settings.discordWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: message }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function notifyWorkflowResult(
  workflowName: string,
  status: "success" | "error",
  duration?: number
): Promise<void> {
  const emoji = status === "success" ? "✅" : "❌";
  const durationStr = duration
    ? ` (${Math.round(duration / 1000)}s)`
    : "";
  const message = `${emoji} **${workflowName}** — ${status}${durationStr}`;
  await notifyDiscord(message);
}

export async function notifyMetricsChange(message: string): Promise<boolean> {
  return notifyDiscord(message);
}
