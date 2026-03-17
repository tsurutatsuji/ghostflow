"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLangStore } from "@/store/lang-store";
import { t } from "@/lib/i18n";

export default function SettingsPage() {
  const router = useRouter();
  const { lang } = useLangStore();
  const [discordUrl, setDiscordUrl] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        setDiscordUrl(data.discordWebhookUrl || "");
        setLoading(false);
      });
  }, []);

  const handleSave = async () => {
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ discordWebhookUrl: discordUrl }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="min-h-screen px-8 py-10 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <button
          onClick={() => router.push("/")}
          className="text-text-dim hover:text-text transition-colors text-[0.85rem]"
        >
          {t("back", lang)}
        </button>
      </div>

      <h1 className="text-cyber text-[1.2rem] mb-8">{t("settings", lang)}</h1>

      {loading ? (
        <div className="text-text-dim">
          {t("loading", lang)}
          <span className="animate-blink">_</span>
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <label className="text-text-dim text-[0.85rem] block mb-2">
              Discord Webhook URL
            </label>
            <input
              type="text"
              value={discordUrl}
              onChange={(e) => setDiscordUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full bg-surface border border-border px-4 py-3 text-text placeholder:text-text-dim focus:outline-none focus:border-cyber transition-colors text-[0.85rem]"
            />
            <p className="text-text-dim text-[0.75rem] mt-1">
              {lang === "ja"
                ? "WF完了/エラー時にDiscordに通知を送ります"
                : "Send notifications to Discord on WF completion/error"}
            </p>
          </div>

          <button
            onClick={handleSave}
            className="px-6 py-2.5 bg-cyber text-bg font-bold hover:bg-text transition-colors text-[0.85rem]"
          >
            {saved ? t("node_saved", lang) : t("node_save", lang)}
          </button>
        </div>
      )}
    </div>
  );
}
