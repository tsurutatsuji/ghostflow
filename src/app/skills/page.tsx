"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLangStore } from "@/store/lang-store";
import Markdown from "react-markdown";
import { t } from "@/lib/i18n";

interface SkillItem {
  id: string;
  name: string;
  description: string;
  category?: string;
  phases?: string[];
  content: string;
  author?: string;
  authorUrl?: string;
  selectionMethod: string;
  selectionReason: string;
}

interface ToolItem {
  name: string;
  version: string;
  description: string;
  type: "dependency" | "devDependency";
  author: string;
  url: string;
  reason: string;
}

/* ── カテゴリラベル ── */
const categoryLabel: Record<string, { ja: string; en: string }> = {
  research: { ja: "リサーチ", en: "Research" },
  validation: { ja: "検証", en: "Validation" },
  development: { ja: "開発", en: "Development" },
  marketing: { ja: "マーケティング", en: "Marketing" },
  strategy: { ja: "戦略", en: "Strategy" },
  testing: { ja: "テスト", en: "Testing" },
  phase: { ja: "フェーズ設定", en: "Phase Config" },
};

/* ── フェーズラベル ── */
const phaseLabel: Record<string, string> = {
  "problem-discovery": "問題発見",
  "problem-validation": "問題検証",
  "solution-design": "設計",
  "solution-validation": "解決検証",
  build: "実装",
  "launch-measure": "ローンチ",
};

export default function SkillsPage() {
  const router = useRouter();
  const { lang } = useLangStore();
  const ja = lang === "ja";

  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedSkill, setExpandedSkill] = useState<string | null>(null);
  const [expandedApp, setExpandedApp] = useState<string | null>(null);
  const [expandedTool, setExpandedTool] = useState<string | null>(null);
  const [testInput, setTestInput] = useState("");
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testRunning, setTestRunning] = useState(false);
  const [healthResults, setHealthResults] = useState<Record<string, { status: string; message: string }>>({});
  const [healthChecking, setHealthChecking] = useState(false);
  const [tab, setTab] = useState<"skills" | "tools" | "apps">("skills");

  useEffect(() => {
    fetch("/api/skills")
      .then((r) => r.json())
      .then((data) => {
        setSkills(data.skills || []);
        setTools(data.tools || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen px-8 py-10 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <button
          onClick={() => router.push("/")}
          className="text-text-dim hover:text-text transition-colors text-[0.85rem]"
        >
          {t("back", lang)}
        </button>
      </div>

      <h1 className="text-cyber text-[1.2rem] mb-2">
        {ja ? "Skills & Tools" : "Skills & Tools"}
      </h1>
      <p className="text-text-dim text-[0.8rem] mb-8">
        {ja
          ? "Claudeに渡されるスキル（プロンプト）と、インストール済みツールの一覧"
          : "Skills (prompts) passed to Claude and installed tools"}
      </p>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setTab("skills")}
          className={`px-4 py-1.5 text-[0.85rem] border transition-colors cursor-pointer active:scale-95 ${
            tab === "skills"
              ? "border-cyber text-cyber bg-cyber/10"
              : "border-border text-text-dim hover:text-text hover:bg-surface-hover"
          }`}
        >
          {ja ? `スキル (${skills.length})` : `Skills (${skills.length})`}
        </button>
        <button
          onClick={() => setTab("tools")}
          className={`px-4 py-1.5 text-[0.85rem] border transition-colors cursor-pointer active:scale-95 ${
            tab === "tools"
              ? "border-cyber text-cyber bg-cyber/10"
              : "border-border text-text-dim hover:text-text hover:bg-surface-hover"
          }`}
        >
          {ja ? `ツール (${tools.length})` : `Tools (${tools.length})`}
        </button>
        <button
          onClick={() => setTab("apps")}
          className={`px-4 py-1.5 text-[0.85rem] border transition-colors cursor-pointer active:scale-95 ${
            tab === "apps"
              ? "border-cyber text-cyber bg-cyber/10"
              : "border-border text-text-dim hover:text-text hover:bg-surface-hover"
          }`}
        >
          {ja ? "話題のアプリ" : "Trending Apps"}
        </button>
      </div>

      {loading ? (
        <div className="text-text-dim">
          {t("loading", lang)}
          <span className="animate-blink">_</span>
        </div>
      ) : tab === "skills" ? (
        /* ━━━ スキル一覧 ━━━ */
        <div className="space-y-3">
          {skills.length === 0 ? (
            <p className="text-text-dim text-[0.85rem]">
              {ja ? "スキルがまだありません" : "No skills yet"}
            </p>
          ) : (
            skills.map((skill) => {
              const isExpanded = expandedSkill === skill.id;
              return (
                <div
                  key={skill.id}
                  className="border border-border hover:border-border-bright transition-colors"
                >
                  {/* ヘッダー（クリックで展開） */}
                  <button
                    onClick={() =>
                      setExpandedSkill(isExpanded ? null : skill.id)
                    }
                    className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 cursor-pointer hover:bg-surface-hover active:bg-border transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1">
                        <span className="text-text text-[0.9rem]">
                          {skill.name}
                        </span>
                        {skill.category && (
                          <span className="text-[0.7rem] px-2 py-0.5 border border-border text-text-dim">
                            {categoryLabel[skill.category]?.[lang] ||
                              skill.category}
                          </span>
                        )}
                      </div>
                      <p className="text-text-dim text-[0.8rem] truncate">
                        {skill.description}
                      </p>
                      {skill.phases && skill.phases.length > 0 && (
                        <div className="flex gap-1.5 mt-2">
                          {skill.phases.map((p) => (
                            <span
                              key={p}
                              className="text-[0.65rem] px-1.5 py-0.5 bg-surface text-text-dim border border-border"
                            >
                              {phaseLabel[p] || p}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-text-dim text-[0.8rem] shrink-0">
                      {isExpanded ? "▲" : "▼"}
                    </span>
                  </button>

                  {/* 展開時: メタ情報 + プロンプト全文 */}
                  {isExpanded && (
                    <div className="px-5 pb-5 border-t border-border">
                      {/* メタ情報 */}
                      <div className="mt-4 mb-4 space-y-3">
                        {/* 作者情報 */}
                        {skill.author && (
                          <div className="flex items-start gap-2 text-[0.8rem]">
                            <span className="text-text-dim shrink-0 w-[80px]">{ja ? "作者:" : "Author:"}</span>
                            {skill.authorUrl ? (
                              <a href={skill.authorUrl} target="_blank" rel="noopener noreferrer" className="text-cyber hover:underline">
                                {skill.author}
                              </a>
                            ) : (
                              <span className="text-text">{skill.author}</span>
                            )}
                          </div>
                        )}
                        {/* 選択方法 */}
                        <div className="flex items-start gap-2 text-[0.8rem]">
                          <span className="text-text-dim shrink-0 w-[80px]">{ja ? "選択方法:" : "Selection:"}</span>
                          <span className="text-text">{skill.selectionMethod}</span>
                        </div>
                        {/* 選択理由 */}
                        <div className="flex items-start gap-2 text-[0.8rem]">
                          <span className="text-text-dim shrink-0 w-[80px]">{ja ? "選択理由:" : "Why:"}</span>
                          <span className="text-text-dim">{skill.selectionReason}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mb-2">
                        <span className="text-text-dim text-[0.75rem]">
                          {ja
                            ? "Claudeに渡されるプロンプト内容:"
                            : "Prompt content passed to Claude:"}
                        </span>
                        <span className="text-text-dim text-[0.7rem]">
                          {skill.id}.md
                        </span>
                      </div>
                      <div className="bg-bg border border-border p-5 text-[0.8rem] text-text-dim leading-relaxed overflow-x-auto max-h-[500px] overflow-y-auto prose-ghost">
                        <Markdown
                          components={{
                            h1: ({ children }) => (
                              <h1 className="text-text text-[1rem] font-normal border-b border-border pb-2 mb-4 mt-6 first:mt-0">{children}</h1>
                            ),
                            h2: ({ children }) => (
                              <h2 className="text-text text-[0.9rem] font-normal border-b border-border pb-1.5 mb-3 mt-5 first:mt-0">{children}</h2>
                            ),
                            h3: ({ children }) => (
                              <h3 className="text-cyber text-[0.85rem] font-normal mb-2 mt-4">{children}</h3>
                            ),
                            h4: ({ children }) => (
                              <h4 className="text-text text-[0.8rem] font-normal mb-1.5 mt-3">{children}</h4>
                            ),
                            p: ({ children }) => (
                              <p className="mb-3 text-text-dim">{children}</p>
                            ),
                            ul: ({ children }) => (
                              <ul className="list-disc list-inside mb-3 space-y-1 text-text-dim">{children}</ul>
                            ),
                            ol: ({ children }) => (
                              <ol className="list-decimal list-inside mb-3 space-y-1 text-text-dim">{children}</ol>
                            ),
                            li: ({ children }) => (
                              <li className="text-text-dim">{children}</li>
                            ),
                            strong: ({ children }) => (
                              <strong className="text-text font-normal">{children}</strong>
                            ),
                            code: ({ children }) => (
                              <code className="bg-surface px-1.5 py-0.5 text-[0.75rem] text-cyber border border-border">{children}</code>
                            ),
                            pre: ({ children }) => (
                              <pre className="bg-surface border border-border p-3 text-[0.75rem] overflow-x-auto mb-3">{children}</pre>
                            ),
                            hr: () => (
                              <hr className="border-border my-4" />
                            ),
                            table: ({ children }) => (
                              <div className="overflow-x-auto mb-3">
                                <table className="w-full text-[0.75rem] border-collapse">{children}</table>
                              </div>
                            ),
                            th: ({ children }) => (
                              <th className="border border-border px-3 py-1.5 text-left text-text bg-surface">{children}</th>
                            ),
                            td: ({ children }) => (
                              <td className="border border-border px-3 py-1.5 text-text-dim">{children}</td>
                            ),
                          }}
                        >
                          {skill.content}
                        </Markdown>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : tab === "tools" ? (
        /* ━━━ ツール一覧 ━━━ */
        <div className="space-y-3">
          {tools.map((tool) => {
            const isOpen = expandedTool === tool.name;
            return (
              <div
                key={tool.name}
                className="border border-border hover:border-border-bright transition-colors"
              >
                <button
                  onClick={() => setExpandedTool(isOpen ? null : tool.name)}
                  className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 cursor-pointer hover:bg-surface-hover active:bg-border transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <span className="text-text text-[0.9rem]">{tool.name}</span>
                      <span className="text-text-dim text-[0.7rem]">{tool.version}</span>
                      <span
                        className={`text-[0.65rem] px-1.5 py-0.5 border border-border ${
                          tool.type === "dependency" ? "text-success" : "text-text-dim"
                        }`}
                      >
                        {tool.type === "dependency" ? "prod" : "dev"}
                      </span>
                    </div>
                    <p className="text-text-dim text-[0.8rem] truncate">{tool.description}</p>
                  </div>
                  <span className="text-text-dim text-[0.8rem] shrink-0">{isOpen ? "▲" : "▼"}</span>
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 border-t border-border pt-3 space-y-2">
                    {tool.author && (
                      <div className="flex items-start gap-2 text-[0.8rem]">
                        <span className="text-text-dim shrink-0 w-[80px]">{ja ? "作者:" : "Author:"}</span>
                        <span className="text-text">{tool.author}</span>
                      </div>
                    )}
                    <div className="flex items-start gap-2 text-[0.8rem]">
                      <span className="text-text-dim shrink-0 w-[80px]">URL:</span>
                      <a href={tool.url} target="_blank" rel="noopener noreferrer" className="text-cyber hover:underline truncate">{tool.url}</a>
                    </div>
                    {tool.reason && (
                      <div className="flex items-start gap-2 text-[0.8rem]">
                        <span className="text-text-dim shrink-0 w-[80px]">{ja ? "選択理由:" : "Why:"}</span>
                        <span className="text-text-dim">{tool.reason}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* ━━━ Apps（今バズっているアプリ） ━━━ */
        <div className="space-y-3">
          <p className="text-text-dim text-[0.8rem] mb-4">
            {ja
              ? "今XやGitHubでバズっているアプリ。実際にインストール済みで、中身を確認してTTPの参考にできます。"
              : "Trending apps from X and GitHub. Installed locally for reference and TTP."}
          </p>

          {[
            // ── GhostFlowに接続済みのアプリ ──
            {
              name: "gstack",
              author: "Garry Tan（Y Combinator CEO）",
              url: "https://github.com/garrytan/gstack",
              useUrl: "https://github.com/garrytan/gstack",
              useLabel: "GitHubで見る",
              description: "Claude Codeを「チームの専門家集団」に変えるスキル集。コードレビュー・QAテストのスキルをGhostFlowに取り込み済み",
              reason: "★14.8k — review（コードレビュー）とqa（品質テスト）のスキルをGhostFlowのdata/skills/に接続済み。auto-devの品質向上に直結",
              status: "接続済み（スキル2件取り込み）",
              stars: 14897,
            },
            {
              name: "ARIS（Auto-Research-In-Sleep）",
              author: "wanshuiyin",
              url: "https://github.com/wanshuiyin/Auto-claude-code-research-in-sleep",
              useUrl: "https://github.com/wanshuiyin/Auto-claude-code-research-in-sleep",
              useLabel: "GitHubで見る",
              description: "寝ている間にClaude Codeが自律的にアイデア発見→新規性チェック→研究を進めるスキル集",
              reason: "★1.4k — idea-discovery, idea-creator, novelty-checkの3スキルをGhostFlowに接続済み。アイデア生成の精度が向上",
              status: "接続済み（スキル3件取り込み）",
              stars: 1473,
            },
            {
              name: "chrome-cdp-skill",
              author: "pasky",
              url: "https://github.com/pasky/chrome-cdp-skill",
              useUrl: "https://github.com/pasky/chrome-cdp-skill",
              useLabel: "GitHubで見る",
              description: "AIに「今開いているChrome」を操作させるツール。ログイン済みページの情報も取得できる",
              reason: "★1.6k — chrome-cdpスキルをGhostFlowに接続済み。Webからの情報収集を自動化できる",
              status: "接続済み（スキル1件取り込み）",
              stars: 1671,
            },
            // ── 参考用（接続はしていないがTTPの参考） ──
            {
              name: "OpenClaw",
              author: "openclaw team",
              url: "https://github.com/openclaw/openclaw",
              useUrl: "https://github.com/openclaw/openclaw",
              useLabel: "GitHubで見る",
              description: "★315k — 今最もバズっているAIアシスタント。設定が複雑なためGhostFlowには接続していない",
              reason: "TTPの参考用。「個人用AIアシスタント」ジャンルのバズパターンを分析するために保持",
              status: "参考用（未接続）",
              stars: 315925,
            },
            {
              name: "BettaFish",
              author: "666ghj（中国の大学生）",
              url: "https://github.com/666ghj/BettaFish",
              useUrl: "https://github.com/666ghj/BettaFish",
              useLabel: "GitHubで見る",
              description: "★39k — 世論分析AI。Xで「大学生が10日で作った」でバズ。Python+外部API設定が必要で未接続",
              reason: "TTPの参考用。BIP投稿の成功パターン（ストーリー+ビジュアル+数字）のお手本",
              status: "参考用（未接続）",
              stars: 39018,
            },
          ].map((app) => {
            const isOpen = expandedApp === app.name;
            return (
              <div
                key={app.name}
                className="border border-border hover:border-border-bright transition-colors"
              >
                {/* ヘッダー（クリックで展開） */}
                <button
                  onClick={() => {
                    setExpandedApp(isOpen ? null : app.name);
                    setTestInput("");
                    setTestOutput(null);
                  }}
                  className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 cursor-pointer hover:bg-surface-hover active:bg-border transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <span className="text-text text-[0.9rem]">{app.name}</span>
                      {app.stars > 0 && (
                        <span className="text-[0.65rem] text-text-dim">
                          {app.stars >= 1000 ? `${(app.stars / 1000).toFixed(app.stars >= 10000 ? 0 : 1)}k` : app.stars} stars
                        </span>
                      )}
                      <span
                        className={`text-[0.65rem] px-1.5 py-0.5 border ${
                          app.status.includes("インストール済み")
                            ? "border-success text-success"
                            : app.status.includes("有料")
                            ? "border-error text-error"
                            : "border-running text-running"
                        }`}
                      >
                        {app.status}
                      </span>
                      {/* ヘルスチェック結果バッジ */}
                      {healthResults[app.name] && healthResults[app.name].status !== "skip" && (
                        <span
                          className={`text-[0.65rem] px-1.5 py-0.5 border ${
                            healthResults[app.name].status === "ok"
                              ? "border-success text-success"
                              : "border-error text-error"
                          }`}
                        >
                          {healthResults[app.name].status === "ok" ? "動作OK" : "動作NG"}
                        </span>
                      )}
                    </div>
                    <p className="text-text-dim text-[0.8rem] truncate">{app.description}</p>
                  </div>
                  <span className="text-text-dim text-[0.8rem] shrink-0">{isOpen ? "▲" : "▼"}</span>
                </button>

                {/* 展開時: 詳細 + テスト実行 */}
                {isOpen && (
                  <div className="px-5 pb-4 border-t border-border pt-3 space-y-3">
                    <div className="flex items-start gap-2 text-[0.8rem]">
                      <span className="text-text-dim shrink-0 w-[80px]">{ja ? "作者:" : "Author:"}</span>
                      <span className="text-text">{app.author}</span>
                    </div>
                    <div className="flex items-start gap-2 text-[0.8rem]">
                      <span className="text-text-dim shrink-0 w-[80px]">URL:</span>
                      <a href={app.url} target="_blank" rel="noopener noreferrer" className="text-cyber hover:underline truncate">{app.url}</a>
                    </div>
                    <div className="flex items-start gap-2 text-[0.8rem]">
                      <span className="text-text-dim shrink-0 w-[80px]">{ja ? "選択理由:" : "Why:"}</span>
                      <span className="text-text-dim">{app.reason}</span>
                    </div>

                    {/* 自分で見るリンク */}
                    {app.useUrl && (
                      <div className="mt-2">
                        <a
                          href={app.useUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block px-4 py-1.5 border border-cyber text-cyber hover:bg-cyber hover:text-bg active:scale-95 transition-all text-[0.8rem] cursor-pointer"
                        >
                          {app.useLabel || (ja ? "自分で見る" : "Open")}
                        </a>
                      </div>
                    )}

                    {/* テスト実行 — アプリごとに適切なUIを表示 */}
                    <div className="mt-3 pt-3 border-t border-border">
                      <p className="text-text text-[0.8rem] mb-2">
                        {ja ? "テスト実行" : "Test Run"}
                      </p>

                      {/* Webサービス系 → ブラウザで開くボタンのみ */}
                      {(app.name.includes("Grok") || app.name.includes("daily.dev") || app.name.includes("ossinsight") || app.name.includes("socialdata")) ? (
                        <a
                          href={app.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block px-4 py-1.5 border border-cyber text-cyber hover:bg-cyber hover:text-bg active:scale-95 transition-all text-[0.8rem] cursor-pointer"
                        >
                          {ja ? "ブラウザで開く" : "Open in Browser"}
                        </a>

                      /* 参考実装系 → フォルダパス表示のみ */
                      ) : (app.name === "fintwit-bot" || app.name === "DevPulse") ? (
                        <div className="text-text-dim text-[0.8rem]">
                          {ja ? "参考実装（コード閲覧用）" : "Reference implementation"}
                          <br />
                          <code className="text-cyber text-[0.75rem]">
                            D:/oss-tools/repos/{app.name === "fintwit-bot" ? "fintwit-bot" : "DevPulse"}
                          </code>
                        </div>

                      /* UI系（framer-motion, react-three-fiber）→ 説明のみ */
                      ) : (app.name.includes("framer") || app.name.includes("react-three")) ? (
                        <div className="text-text-dim text-[0.8rem]">
                          {ja
                            ? "画面のアニメーション/3D表示に使うライブラリです。ダッシュボード構築時に使用します。"
                            : "UI animation/3D library. Will be used when building the dashboard."}
                        </div>

                      /* 入力不要系 → ボタンだけ */
                      ) : app.name.includes("Hacker News") ? (
                        <div className="space-y-2">
                          <p className="text-text-dim text-[0.75rem]">
                            {ja ? "ボタンを押すと、今テック業界で最も話題の記事を取得します" : "Click to fetch top tech stories right now"}
                          </p>
                          <button
                            onClick={async () => {
                              setTestRunning(true); setTestOutput(null);
                              const res = await fetch("/api/apps/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ appName: app.name, input: "5" }) });
                              const data = await res.json();
                              setTestOutput(data.output || "出力なし");
                              setTestRunning(false);
                            }}
                            disabled={testRunning}
                            className="px-4 py-1.5 border border-cyber text-cyber hover:bg-cyber hover:text-bg active:scale-95 transition-all text-[0.8rem] cursor-pointer disabled:opacity-50"
                          >
                            {testRunning ? (ja ? "取得中..." : "Fetching...") : (ja ? "今の話題を取得する" : "Get trending now")}
                          </button>
                          {testOutput !== null && expandedApp === app.name && (
                            <pre className="bg-bg border border-border p-4 text-[0.75rem] text-text-dim leading-relaxed overflow-x-auto max-h-[400px] overflow-y-auto whitespace-pre-wrap break-words">{testOutput}</pre>
                          )}
                        </div>

                      /* キーワード入力系 */
                      ) : (
                        <div className="space-y-2">
                          <p className="text-text-dim text-[0.75rem]">
                            {app.name.includes("google-trends") || app.name.includes("pytrends")
                              ? (ja ? "検索キーワードを1つ入力してください（例: AI、React、vibe coding）" : "Enter a search keyword")
                              : app.name.includes("GitHub")
                              ? (ja ? "プログラミング言語を入力してください（例: typescript）。空欄なら全言語" : "Enter a programming language")
                              : app.name.includes("node-cron")
                              ? (ja ? "スケジュール式を入力してください（例: */30 * * * * = 30分ごと）" : "Enter a cron expression")
                              : app.name.includes("puppeteer")
                              ? (ja ? "取得したいWebページのURLを入力してください" : "Enter a URL to fetch")
                              : (ja ? "入力してください" : "Enter input")}
                          </p>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={expandedApp === app.name ? testInput : ""}
                              onChange={(e) => setTestInput(e.target.value)}
                              placeholder={
                                app.name.includes("google-trends") || app.name.includes("pytrends") ? "AI" :
                                app.name.includes("GitHub") ? "typescript" :
                                app.name.includes("node-cron") ? "*/30 * * * *" :
                                app.name.includes("puppeteer") ? "https://example.com" :
                                ""
                              }
                              className="flex-1 bg-bg border border-border px-3 py-1.5 text-[0.8rem] text-text placeholder:text-text-dim/50 focus:border-cyber focus:outline-none"
                            />
                            <button
                              onClick={async () => {
                                setTestRunning(true); setTestOutput(null);
                                try {
                                  const res = await fetch("/api/apps/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ appName: app.name, input: testInput }) });
                                  const data = await res.json();
                                  setTestOutput(data.output || "出力なし");
                                } catch (err) {
                                  setTestOutput(`エラー: ${err instanceof Error ? err.message : "不明"}`);
                                }
                                setTestRunning(false);
                              }}
                              disabled={testRunning}
                              className="px-4 py-1.5 border border-cyber text-cyber hover:bg-cyber hover:text-bg active:scale-95 transition-all text-[0.8rem] cursor-pointer disabled:opacity-50"
                            >
                              {testRunning ? (ja ? "実行中..." : "Running...") : (ja ? "実行" : "Run")}
                            </button>
                          </div>
                          {testOutput !== null && expandedApp === app.name && (
                            <pre className="bg-bg border border-border p-4 text-[0.75rem] text-text-dim leading-relaxed overflow-x-auto max-h-[400px] overflow-y-auto whitespace-pre-wrap break-words">{testOutput}</pre>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
