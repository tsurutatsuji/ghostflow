"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLangStore } from "@/store/lang-store";
import { useTutorialStore } from "@/store/tutorial-store";
import { t } from "@/lib/i18n";
import type { ProjectTemplate } from "@/types/project";

const ICONS: Record<string, string> = {
  rocket: "\u{1F680}",
  layout: "\u{1F4C4}",
  puzzle: "\u{1F9E9}",
  bot: "\u{1F916}",
};

/** プロジェクト名 → フォルダ名用にサニタイズ */
function toFolderName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\\/:*?"<>|\s]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    || "my-project";
}

export default function NewProjectPage() {
  const router = useRouter();
  const { lang } = useLangStore();
  const ja = lang === "ja";
  const { active: tutorialActive, setDemoProjectId } = useTutorialStore();

  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [baseDir, setBaseDir] = useState("");
  const [creating, setCreating] = useState<string | null>(null); // 作成中のテンプレートID

  // デフォルト保存先を取得
  useEffect(() => {
    fetch("/api/default-project-dir")
      .then((res) => res.json())
      .then((data) => setBaseDir(data.base));
  }, []);

  // テンプレート一覧を取得
  useEffect(() => {
    fetch("/api/project-templates")
      .then((res) => res.json())
      .then(setTemplates);
  }, []);

  /** テンプレートクリック → 即プロジェクト作成 → CLI起動 */
  const handleTemplateClick = async (tmpl: ProjectTemplate) => {
    if (creating || !baseDir) return;
    setCreating(tmpl.id);

    try {
      const name = tmpl.name[lang];
      const projectDir = `${baseDir}\\${toFolderName(name)}`;

      // プロジェクト作成
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: tmpl.description[lang],
          templateId: tmpl.id,
          projectDir,
          phases: tmpl.phases,
          currentPhase: tmpl.phases[0]?.id || "research",
          techStack: tmpl.techStack,
        }),
      });
      const project = await res.json();

      // CLI起動（チュートリアル時はスキップ）
      if (tutorialActive) {
        setDemoProjectId(project.id);
      } else {
        await fetch("/api/open-cli", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectDir, projectId: project.id }),
        });
      }

      router.push(`/project/${project.id}`);
    } finally {
      setCreating(null);
    }
  };

  return (
    <div className="min-h-screen px-8 py-10 max-w-4xl mx-auto">
      {/* Header */}
      <div className="pt-8 mb-8">
        <button
          onClick={() => router.push("/")}
          className="text-text-dim hover:text-text transition-colors text-[0.85rem] mb-4 block"
        >
          {t("back", lang)}
        </button>
        <h1 className="text-[1.1rem] text-text tracking-wide mb-1">
          {t("create_app", lang)}
        </h1>
        <p className="text-text-dim text-[0.85rem]">
          {ja
            ? "テンプレートを選ぶと、Claude Code が開きます。チャットしながらプロジェクトを作りましょう"
            : "Pick a template to open Claude Code. Build your project through chat"}
        </p>
      </div>

      {/* テンプレート選択 → 即CLI起動 */}
      <div className="grid grid-cols-2 gap-4">
        {templates.map((tmpl, i) => {
          const isCreating = creating === tmpl.id;
          return (
            <button
              key={tmpl.id}
              data-tutorial={i === 0 ? "template-card-0" : undefined}
              onClick={() => handleTemplateClick(tmpl)}
              disabled={!!creating}
              className={`border p-5 text-left transition-all group ${
                isCreating
                  ? "border-cyber bg-cyber/10 animate-pulse"
                  : creating
                  ? "border-border opacity-40 cursor-not-allowed"
                  : "border-border hover:border-cyber hover:bg-cyber/5"
              }`}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className="text-lg">{ICONS[tmpl.icon] || ""}</span>
                <span className="text-text text-[0.9rem]">
                  {tmpl.name[lang]}
                </span>
              </div>
              <p className="text-text-dim text-[0.8rem] mb-2">
                {tmpl.description[lang]}
              </p>
              <p className="text-text-dim text-[0.75rem]">
                {tmpl.techStack}
              </p>
              {isCreating && (
                <p className="text-cyber text-[0.8rem] mt-3">
                  {ja ? "Claude Code を起動中..." : "Opening Claude Code..."}
                </p>
              )}
              {!creating && (
                <p className="text-text-dim group-hover:text-cyber text-[0.75rem] mt-3 transition-colors">
                  {ja ? "クリックで Claude Code を開く →" : "Click to open Claude Code →"}
                </p>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
