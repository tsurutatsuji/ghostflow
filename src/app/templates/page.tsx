"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLangStore } from "@/store/lang-store";
import { t } from "@/lib/i18n";
import type { Template } from "@/types/template";

export default function TemplatesPage() {
  const router = useRouter();
  const { lang } = useLangStore();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/templates")
      .then((res) => res.json())
      .then((data) => {
        setTemplates(data);
        setLoading(false);
      });
  }, []);

  const handleUseTemplate = async (tpl: Template) => {
    const res = await fetch("/api/workflows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tpl.name,
        description: tpl.description,
        nodes: tpl.nodes,
      }),
    });
    const wf = await res.json();
    router.push(`/workflow/${wf.id}`);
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

      <h1 className="text-cyber text-[1.2rem] mb-2">{t("templates", lang)}</h1>
      <p className="text-text-dim mb-8 text-[0.9rem]">
        {lang === "ja"
          ? "テンプレートを選んで、すぐにワークフローを始められます"
          : "Pick a template to start your workflow instantly"}
      </p>

      {loading ? (
        <div className="text-text-dim">
          {t("loading", lang)}
          <span className="animate-blink">_</span>
        </div>
      ) : (
        <div className="grid gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="border border-border p-5 hover:bg-surface-hover transition-colors group"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-cyber">{tpl.name}</span>
                    <span className="text-text-dim text-[0.75rem] border border-border px-2 py-0.5">
                      {tpl.category}
                    </span>
                  </div>
                  <p className="text-text-dim text-[0.85rem] mb-2">
                    {tpl.description}
                  </p>
                  <p className="text-text-dim text-[0.8rem]">
                    {tpl.nodes.length} {lang === "ja" ? "ステップ" : "steps"}
                  </p>
                </div>
                <button
                  onClick={() => handleUseTemplate(tpl)}
                  className="px-4 py-2 border border-cyber text-cyber hover:bg-cyber hover:text-bg transition-colors text-[0.85rem] opacity-0 group-hover:opacity-100"
                >
                  {t("template_use", lang)}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
