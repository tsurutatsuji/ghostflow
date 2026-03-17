"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkflowStore } from "@/store/workflow-store";
import { useProjectStore } from "@/store/project-store";
import { useLangStore } from "@/store/lang-store";
import { useTutorialStore } from "@/store/tutorial-store";
import { t } from "@/lib/i18n";
import type { Project } from "@/types/project";

/* ── フィルタ型 ── */
type FilterTab = "all" | "project" | "workflow";

/* ── フェーズ進捗の●表示（プロジェクトのphases配列から動的に生成） ── */
function PhaseProgress({ project }: { project: Project }) {
  const currentIdx = project.phases.findIndex((p) => p.id === project.currentPhase);
  return (
    <div className="flex gap-1">
      {project.phases.map((phase, i) => (
        <span
          key={phase.id}
          className={`w-2 h-2 rounded-full ${
            phase.status === "completed"
              ? "bg-success"
              : i === currentIdx
              ? "bg-cyber"
              : "bg-border"
          }`}
        />
      ))}
    </div>
  );
}

/* ── 使い方ガイドモーダル ── */
function HelpModal({ lang, onClose }: { lang: "ja" | "en"; onClose: () => void }) {
  const ja = lang === "ja";
  const { start: startTutorial } = useTutorialStore();

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-surface border border-border max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-text text-[1rem]">
            {ja ? "GhostFlow の使い方" : "How to use GhostFlow"}
          </h2>
          <button onClick={onClose} className="text-text-dim hover:text-text transition-colors text-lg">x</button>
        </div>
        <div className="px-6 py-5 space-y-6 text-[0.85rem] leading-relaxed">
          {/* チュートリアル再開ボタン */}
          <button
            onClick={() => { onClose(); startTutorial(); }}
            className="w-full py-2.5 border border-cyber text-cyber hover:bg-cyber hover:text-bg transition-colors text-[0.85rem]"
          >
            {ja ? "チュートリアルをもう一度見る" : "Replay Tutorial"}
          </button>

          {/* コンセプト */}
          <section>
            <h3 className="text-cyber mb-2">{ja ? "GhostFlow とは？" : "What is GhostFlow?"}</h3>
            <p className="text-text-dim">
              {ja
                ? "非エンジニアでもアプリが作れる、AI開発 & タスク自動化プラットフォームです。2つのモードがあります。"
                : "An AI development & task automation platform where anyone can build apps. Two modes are available."}
            </p>
          </section>

          {/* アプリ開発モード */}
          <section>
            <h3 className="text-cyber mb-2">{ja ? "アプリ開発モード" : "App Development Mode"}</h3>
            <ol className="text-text-dim space-y-2 list-decimal list-inside">
              <li>{ja ? "「+ 新規作成」→「アプリを開発する」を選択" : "Click \"+ New\" → \"Build an App\""}</li>
              <li>{ja ? "テンプレート（SaaSアプリ / LP / Chrome拡張 / チャットボット）を選ぶ" : "Choose a template (SaaS / LP / Chrome Extension / Chatbot)"}</li>
              <li>{ja ? "各フェーズのガイドに沿って、Claude Codeにプロンプトをコピペして開発" : "Follow the phase guide, copy prompts to Claude Code"}</li>
              <li>{ja ? "チェックリストを消化したら「次のフェーズへ」で進む" : "Complete the checklist, then advance to the next phase"}</li>
            </ol>
          </section>

          {/* 自動化モード */}
          <section>
            <h3 className="text-cyber mb-2">{ja ? "タスク自動化モード" : "Task Automation Mode"}</h3>
            <ol className="text-text-dim space-y-2 list-decimal list-inside">
              <li>{ja ? "「+ 新規作成」→「タスクを自動化する」を選択" : "Click \"+ New\" → \"Automate a Task\""}</li>
              <li>{ja ? "ワークフローのステップを組み立てる" : "Build workflow steps"}</li>
              <li>{ja ? "「▶ 実行」で全ステップを自動実行" : "Click \"▶ run\" to execute all steps"}</li>
            </ol>
          </section>

          {/* ノードタイプ */}
          <section>
            <h3 className="text-cyber mb-2">{ja ? "ノードタイプ（トークン節約）" : "Node Types (Token Saving)"}</h3>
            <div className="space-y-1.5 text-text-dim">
              <div><span className="text-running">AI</span> — {ja ? "Claude が考えて回答（LLM使用・トークン消費）" : "Claude thinks and responds (uses LLM tokens)"}</div>
              <div><span className="text-success">HTTP</span> — {ja ? "API呼び出し（LLM不使用・トークン節約）" : "API call (no LLM)"}</div>
              <div><span className="text-success">CODE</span> — {ja ? "JavaScript を直接実行（LLM不使用・トークン節約）" : "Run JavaScript directly (no LLM)"}</div>
              <div><span className="text-success">CONDITION</span> — {ja ? "条件分岐（LLM不使用）" : "Conditional branch (no LLM)"}</div>
            </div>
          </section>

          {/* 変数 */}
          <section>
            <h3 className="text-cyber mb-2">{ja ? "ステップ間のデータ受け渡し" : "Passing Data Between Steps"}</h3>
            <div className="space-y-1.5 text-text-dim">
              <div><code className="text-cyber">{"{{prev}}"}</code> — {ja ? "前のステップの結果を受け取る" : "Receive the previous step's result"}</div>
              <div><code className="text-cyber">{"{{node:ID}}"}</code> — {ja ? "特定のステップの結果を参照" : "Reference a specific step's result"}</div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ── 作成モーダル ── */
function CreateModal({
  lang,
  onClose,
  onCreateApp,
  onCreateWorkflow,
}: {
  lang: "ja" | "en";
  onClose: () => void;
  onCreateApp: () => void;
  onCreateWorkflow: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-surface border border-border max-w-md w-full mx-4 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-text text-[0.95rem] mb-5">
          {t("create_modal_title", lang)}
        </h2>

        <div className="space-y-3">
          <button
            onClick={onCreateApp}
            data-tutorial="create-app-btn"
            className="w-full border border-border p-4 text-left hover:border-cyber transition-colors group"
          >
            <div className="text-text text-[0.9rem] mb-1 group-hover:text-cyber transition-colors">
              {t("create_app", lang)}
            </div>
            <div className="text-text-dim text-[0.8rem]">
              {t("create_app_desc", lang)}
            </div>
          </button>

          <button
            onClick={onCreateWorkflow}
            className="w-full border border-border p-4 text-left hover:border-cyber transition-colors group"
          >
            <div className="text-text text-[0.9rem] mb-1 group-hover:text-cyber transition-colors">
              {t("create_automation", lang)}
            </div>
            <div className="text-text-dim text-[0.8rem]">
              {t("create_automation_desc", lang)}
            </div>
          </button>
        </div>

        <button
          onClick={onClose}
          className="mt-4 w-full py-2 border border-border text-text-dim hover:text-text transition-colors text-[0.85rem]"
        >
          {t("delete_cancel", lang)}
        </button>
      </div>
    </div>
  );
}

/* ── ステータスマーク ── */
function statusMark(status: string | undefined, lang: "ja" | "en") {
  if (!status) return <span className="text-text-dim">{t("status_none", lang)}</span>;
  if (status === "success") return <span className="text-success">{t("status_ok", lang)}</span>;
  if (status === "error") return <span className="text-error">{t("status_err", lang)}</span>;
  return <span className="text-running">{t("status_run", lang)}</span>;
}

function formatDate(iso: string | undefined, lang: "ja" | "en") {
  if (!iso) return t("date_none", lang);
  const d = new Date(iso);
  return d.toLocaleString(lang === "ja" ? "ja-JP" : "en-US", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* ── メインページ ── */
export default function Home() {
  const router = useRouter();
  const { workflows, loading: wfLoading, fetchWorkflows } = useWorkflowStore();
  const { projects, loading: projLoading, fetchProjects, deleteProject } = useProjectStore();
  const { lang, toggle } = useLangStore();
  const { start: startTutorial } = useTutorialStore();

  const [filter, setFilter] = useState<FilterTab>("all");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; type: "project" | "workflow" } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    fetchWorkflows();
    fetchProjects();
    // 初回アクセス → チュートリアル開始
    if (typeof window !== "undefined" && !localStorage.getItem("ghostflow-onboarded")) {
      startTutorial();
    }
  }, [fetchWorkflows, fetchProjects, startTutorial]);

  const loading = wfLoading || projLoading;

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === "workflow") {
      await fetch("/api/workflows", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteTarget.id }),
      });
      fetchWorkflows();
    } else {
      await deleteProject(deleteTarget.id);
    }
    setDeleteTarget(null);
  };

  const handleCreateWorkflow = async () => {
    setShowCreate(false);
    const res = await fetch("/api/workflows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: lang === "ja" ? "新規ワークフロー" : "New Workflow",
        description: "",
        nodes: [
          { id: "n1", label: lang === "ja" ? "ステップ1" : "Step 1", prompt: "" },
        ],
      }),
    });
    const wf = await res.json();
    router.push(`/workflow/${wf.id}`);
  };

  const handleCreateApp = () => {
    setShowCreate(false);
    router.push("/projects/new");
  };

  // フィルタ適用
  const showProjects = filter === "all" || filter === "project";
  const showWorkflows = filter === "all" || filter === "workflow";

  const totalCount =
    (showProjects ? projects.length : 0) + (showWorkflows ? workflows.length : 0);

  return (
    <div className="min-h-screen px-8 py-10 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-12 pt-8">
        <div>
          <h1 className="text-[1.1rem] text-text tracking-wide mb-1">GhostFlow</h1>
          <p className="text-text-dim text-[0.85rem]">{t("hero_title", lang)}</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/skills")}
            className="px-3 py-1.5 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.85rem]"
          >
            {t("skills_tools", lang)}
          </button>
          <button
            onClick={() => router.push("/dashboard")}
            className="px-3 py-1.5 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.85rem]"
          >
            {t("dashboard", lang)}
          </button>
          <button
            onClick={() => router.push("/terminal")}
            className="px-3 py-1.5 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.85rem]"
          >
            {t("terminal", lang)}
          </button>
          <button
            onClick={() => router.push("/settings")}
            className="px-3 py-1.5 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.85rem]"
          >
            {t("settings", lang)}
          </button>
          <button
            onClick={toggle}
            className="px-3 py-1.5 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.85rem]"
          >
            {t("lang_label", lang)}
          </button>
          <button
            onClick={() => setShowHelp(true)}
            className="w-8 h-8 border border-border text-text-dim hover:text-cyber hover:border-cyber transition-colors text-[0.85rem] flex items-center justify-center"
            title={lang === "ja" ? "使い方" : "Help"}
          >
            ?
          </button>
        </div>
      </div>

      {/* Filter tabs + New button */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-4">
          <div className="flex border border-border">
            {(["all", "project", "workflow"] as FilterTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-[0.85rem] transition-colors ${
                  filter === tab
                    ? "bg-cyber text-bg"
                    : "text-text-dim hover:text-text"
                }`}
              >
                {t(
                  tab === "all"
                    ? "filter_all"
                    : tab === "project"
                    ? "filter_project"
                    : "filter_workflow",
                  lang
                )}
              </button>
            ))}
          </div>
          <span className="text-text-dim text-[0.85rem]">
            {totalCount} {t("workflow_count", lang)}
          </span>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          data-tutorial="create-new-btn"
          className="px-3 py-1.5 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.85rem]"
        >
          {t("create_new", lang)}
        </button>
      </div>

      {/* 一覧 */}
      {loading ? (
        <div className="text-text-dim">
          {t("loading", lang)}
          <span className="animate-blink">_</span>
        </div>
      ) : totalCount === 0 ? (
        <div className="text-text-dim">
          {filter === "project"
            ? t("no_projects", lang)
            : filter === "workflow"
            ? t("no_workflows", lang)
            : `${t("no_projects", lang)} ${t("no_workflows", lang)}`}
        </div>
      ) : (
        <div>
          {/* ヘッダー行 */}
          <div className="grid grid-cols-[48px_1fr_80px_64px_120px_40px] gap-4 text-text-dim border-b border-border pb-3 mb-2 text-[0.85rem]">
            <span></span>
            <span>{t("col_name", lang)}</span>
            <span>{t("col_nodes", lang)}</span>
            <span>{t("col_status", lang)}</span>
            <span className="text-right">{t("col_last_run", lang)}</span>
            <span></span>
          </div>

          {/* プロジェクト行 */}
          {showProjects &&
            projects.map((proj) => (
              <div
                key={proj.id}
                className="grid grid-cols-[48px_1fr_80px_64px_120px_40px] gap-4 py-4 border-b border-border hover:bg-surface-hover transition-colors group"
              >
                <span className="text-[0.65rem] leading-tight px-1 py-0.5 border border-cyber text-cyber h-fit text-center whitespace-nowrap">
                  {t("type_project", lang)}
                </span>
                <div
                  onClick={() => router.push(`/project/${proj.id}`)}
                  className="cursor-pointer"
                >
                  <div className="text-cyber mb-1">{proj.name}</div>
                  {proj.description && (
                    <div className="text-text-dim text-[0.85rem]">
                      {proj.description}
                    </div>
                  )}
                </div>
                <span className="pt-0.5">
                  <PhaseProgress project={proj} />
                </span>
                <span className="text-text-dim text-[0.8rem] pt-0.5">
                  {t(
                    `phase_${proj.currentPhase.replace(/-/g, "_")}` as "phase_problem_discovery" | "phase_problem_validation" | "phase_solution_design" | "phase_solution_validation" | "phase_build" | "phase_launch_measure" | "phase_research" | "phase_requirements" | "phase_design" | "phase_demand_validation" | "phase_ui" | "phase_implementation" | "phase_testing" | "phase_deployment",
                    lang
                  )}
                </span>
                <span className="text-text-dim text-right pt-0.5">
                  {formatDate(proj.createdAt, lang)}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget({ id: proj.id, type: "project" });
                  }}
                  className="text-text-dim hover:text-error opacity-0 group-hover:opacity-100 transition-opacity text-[0.85rem] pt-0.5"
                  title={t("delete_wf", lang)}
                >
                  ×
                </button>
              </div>
            ))}

          {/* ワークフロー行 */}
          {showWorkflows &&
            workflows.map((wf) => (
              <div
                key={wf.id}
                className="grid grid-cols-[48px_1fr_80px_64px_120px_40px] gap-4 py-4 border-b border-border hover:bg-surface-hover transition-colors group"
              >
                <span className="text-[0.65rem] leading-tight px-1 py-0.5 border border-running text-running h-fit text-center whitespace-nowrap">
                  {t("type_workflow", lang)}
                </span>
                <div
                  onClick={() => router.push(`/workflow/${wf.id}`)}
                  className="cursor-pointer"
                >
                  <div className="text-cyber mb-1">{wf.name}</div>
                  {wf.description && (
                    <div className="text-text-dim text-[0.85rem]">
                      {wf.description}
                    </div>
                  )}
                </div>
                <span className="text-text-dim pt-0.5">{wf.nodes.length}</span>
                <span className="pt-0.5">
                  {statusMark(wf.lastStatus, lang)}
                </span>
                <span className="text-text-dim text-right pt-0.5">
                  {formatDate(wf.lastRunAt, lang)}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget({ id: wf.id, type: "workflow" });
                  }}
                  className="text-text-dim hover:text-error opacity-0 group-hover:opacity-100 transition-opacity text-[0.85rem] pt-0.5"
                  title={t("delete_wf", lang)}
                >
                  ×
                </button>
              </div>
            ))}
        </div>
      )}

      {/* Delete Confirm Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-surface border border-border p-6 max-w-sm w-full mx-4">
            <p className="text-text mb-6">
              {deleteTarget.type === "project"
                ? t("delete_project_confirm", lang)
                : t("delete_confirm", lang)}
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-border text-text-dim hover:text-text transition-colors text-[0.85rem]"
              >
                {t("delete_cancel", lang)}
              </button>
              <button
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-error text-bg hover:opacity-80 transition-opacity text-[0.85rem]"
              >
                {t("delete_yes", lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {showCreate && (
        <CreateModal
          lang={lang}
          onClose={() => setShowCreate(false)}
          onCreateApp={handleCreateApp}
          onCreateWorkflow={handleCreateWorkflow}
        />
      )}

      {/* Help Modal */}
      {showHelp && <HelpModal lang={lang} onClose={() => setShowHelp(false)} />}
    </div>
  );
}
