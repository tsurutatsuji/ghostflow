"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { useLangStore } from "@/store/lang-store";
import { t, type DictKey } from "@/lib/i18n";
import type { Project, Phase, PhaseId } from "@/types/project";

/** 既知のフェーズIDに対応するi18nキー。カスタムフェーズはフェーズ名をそのまま表示 */
const PHASE_LABEL_KEYS: Record<string, DictKey> = {
  "research": "phase_research",
  requirements: "phase_requirements",
  design: "phase_design",
  "demand-validation": "phase_demand_validation",
  ui: "phase_ui",
  implementation: "phase_implementation",
  testing: "phase_testing",
  deployment: "phase_deployment",
};

/** ライブステータスの型 */
interface LiveStatus {
  action: string;
  reason: string;
  nextEvent: string;
  updatedAt: string;
}

/** 構造化成果記録の型 */
interface EvidenceItem {
  text: string;
  url?: string;
}

interface StructuredNotes {
  skills: { name: string; author: string; authorUrl?: string; why: string; did: string; found: string }[];
  discovery: string;
  evidence: (string | EvidenceItem)[];
  decision: string;
  nextAction: string;
}

/** evidence項目を正規化（文字列とオブジェクトの両方に対応） */
function normalizeEvidence(e: string | EvidenceItem): EvidenceItem {
  if (typeof e === "string") return { text: e };
  return e;
}

/** notesをパースして構造化JSONかテキストか判定 */
function parseNotes(notes: string | undefined): StructuredNotes | null {
  if (!notes) return null;
  try {
    const parsed = JSON.parse(notes);
    if (parsed.discovery) return parsed as StructuredNotes;
  } catch { /* テキストnotesはそのまま表示 */ }
  return null;
}

/** methodologyUrl を配列に分解 */
function parseUrls(urlStr: string | undefined): { label: string; url: string }[] {
  if (!urlStr) return [];
  return urlStr.split("|").map((u) => u.trim()).filter(Boolean).map((url) => {
    const label = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
    return { label, url };
  });
}

export default function ProjectDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { lang } = useLangStore();
  const ja = lang === "ja";

  const [project, setProject] = useState<Project | null>(null);
  const [viewingPhaseId, setViewingPhaseId] = useState<PhaseId | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveStatus | null>(null);
  const notesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPhaseRef = useRef<PhaseId | null>(null);

  const projectId = params.id as string;

  const fetchProject = useCallback(async () => {
    const res = await fetch("/api/projects");
    const projects: Project[] = await res.json();
    const found = projects.find((p) => p.id === projectId);
    if (found) {
      setProject(found);
      if (!viewingPhaseId || (prevPhaseRef.current && prevPhaseRef.current !== found.currentPhase)) {
        setViewingPhaseId(found.currentPhase);
      }
      prevPhaseRef.current = found.currentPhase;
    }
  }, [projectId, viewingPhaseId]);

  // ライブステータスのポーリング（3秒ごと）
  const fetchLiveStatus = useCallback(async () => {
    try {
      const res = await fetch(`/api/auto-dev/status?projectId=${projectId}`);
      if (res.ok) {
        const data = await res.json();
        setLiveStatus(data.liveStatus || null);
      }
    } catch { /* ignore */ }
  }, [projectId]);

  // 初回取得
  useEffect(() => {
    fetchProject();
    fetchLiveStatus();
  }, [fetchProject, fetchLiveStatus]);

  // ポーリング（3秒ごと）
  useEffect(() => {
    const interval = setInterval(() => {
      fetchProject();
      fetchLiveStatus();
    }, 3000);
    return () => clearInterval(interval);
  }, [fetchProject, fetchLiveStatus]);

  const saveProject = async (updated: Project) => {
    setProject(updated);
    await fetch("/api/projects", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
  };

  const handleNotesChange = (phaseId: PhaseId, notes: string) => {
    if (!project) return;
    const updated = {
      ...project,
      phases: project.phases.map((p) =>
        p.id === phaseId ? { ...p, notes } : p
      ),
    };
    setProject(updated);
    if (notesTimerRef.current) clearTimeout(notesTimerRef.current);
    notesTimerRef.current = setTimeout(() => saveProject(updated), 1000);
  };

  const handleOpenCli = async () => {
    if (!project) return;
    await fetch("/api/open-cli", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectDir: project.projectDir,
        projectId: project.id,
      }),
    });
  };

  if (!project) {
    return (
      <div className="min-h-screen px-8 py-10 max-w-4xl mx-auto pt-16">
        <div className="text-text-dim">
          {t("loading", lang)}
          <span className="animate-blink">_</span>
        </div>
      </div>
    );
  }

  const activePhase = project.phases.find((p) => p.id === viewingPhaseId) || project.phases[0];
  const isCurrentPhase = viewingPhaseId === project.currentPhase;
  const completedCount = activePhase.checklist.filter((c) => c.done).length;
  const totalCount = activePhase.checklist.length;
  const structuredNotes = parseNotes(activePhase.notes);
  const methodologyUrls = parseUrls((activePhase as Phase & { methodologyUrl?: string }).methodologyUrl);
  const methodologyReason = (activePhase as Phase & { methodologyReason?: string }).methodologyReason;

  // ライブステータスが「実行中」か「待機中」かを判定
  const isWaiting = liveStatus?.action?.includes("待機");

  return (
    <div className="min-h-screen px-8 py-10 max-w-4xl mx-auto">
      {/* Header */}
      <div className="pt-8 mb-6">
        <button
          onClick={() => router.push("/")}
          className="text-text-dim hover:text-text transition-colors text-[0.85rem] mb-4 block"
        >
          {t("back", lang)}
        </button>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[1.1rem] text-text tracking-wide mb-1">
              {project.name}
            </h1>
            {project.description && (
              <p className="text-text-dim text-[0.85rem]">
                {project.description}
              </p>
            )}
          </div>
          <button
            onClick={handleOpenCli}
            className="px-5 py-2.5 bg-cyber text-bg font-medium hover:opacity-90 transition-opacity text-[0.85rem]"
          >
            {t("open_claude_code", lang)}
          </button>
        </div>
      </div>

      {/* ステッパー */}
      <div className="flex items-center gap-1 mb-8 overflow-x-auto">
        {project.phases.map((phase, i) => {
          const phaseId = phase.id;
          const isViewing = viewingPhaseId === phaseId;
          const isCurrent = project.currentPhase === phaseId;

          let dotColor = "bg-border";
          if (phase.status === "completed") dotColor = "bg-success";
          else if (phase.status === "active") dotColor = "bg-cyber";

          const label = PHASE_LABEL_KEYS[phaseId]
            ? t(PHASE_LABEL_KEYS[phaseId], lang)
            : phase.name[lang] || phaseId;

          return (
            <button
              key={phaseId}
              onClick={() => setViewingPhaseId(phaseId)}
              className={`flex items-center gap-2 px-3 py-2 border transition-colors text-[0.8rem] whitespace-nowrap ${
                isViewing
                  ? "border-cyber text-cyber"
                  : "border-border text-text-dim hover:text-text"
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${dotColor}`} />
              <span>{label}</span>
              {isCurrent && (
                <span className="text-[0.7rem] text-cyber ml-1">
                  {ja ? "現在" : "now"}
                </span>
              )}
              {i < project.phases.length - 1 && (
                <span className="text-border ml-1">{"\u2192"}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* フェーズ詳細 */}
      <div className="border border-border p-6 mb-6">
        {/* フェーズヘッダー + methodology */}
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-text text-[0.95rem]">
            {activePhase.name[lang]}
          </h2>
          <div className="flex items-center gap-3">
            {totalCount > 0 && (
              <span className="text-[0.75rem] text-text-dim">
                {completedCount}/{totalCount}
              </span>
            )}
            <span
              className={`text-[0.75rem] px-2 py-0.5 border ${
                activePhase.status === "completed"
                  ? "text-success border-success"
                  : activePhase.status === "active"
                  ? "text-cyber border-cyber"
                  : "text-text-dim border-border"
              }`}
            >
              {t(
                activePhase.status === "completed"
                  ? "phase_completed"
                  : activePhase.status === "active"
                  ? "phase_active"
                  : "phase_locked",
                lang
              )}
            </span>
          </div>
        </div>

        {/* Methodology 表示 */}
        {activePhase.methodology && (
          <div className="mb-4 border-l-2 border-cyber/40 pl-3">
            <p className="text-cyber/80 text-[0.8rem]">
              {activePhase.methodology}
            </p>
            {methodologyUrls.length > 0 && (
              <div className="flex gap-3 mt-1">
                {methodologyUrls.map((u) => (
                  <a
                    key={u.url}
                    href={u.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[0.75rem] text-cyber/60 hover:text-cyber underline"
                  >
                    {u.label}
                  </a>
                ))}
              </div>
            )}
            {methodologyReason && (
              <p className="text-text-dim text-[0.78rem] mt-1.5 leading-relaxed">
                {ja ? "なぜこの手順か: " : "Why this method: "}
                {methodologyReason}
              </p>
            )}
          </div>
        )}

        <p className="text-text-dim text-[0.85rem] mb-6">
          {activePhase.description[lang]}
        </p>

        {/* ライブステータス（現在のフェーズ + active時のみ） */}
        {isCurrentPhase && activePhase.status === "active" && liveStatus && (
          <div className={`border ${isWaiting ? "border-amber-500/40 bg-amber-500/5" : "border-cyber/40 bg-cyber/5"} px-4 py-3 mb-6`}>
            <div className="flex items-center gap-2 mb-2">
              <span className={`w-2 h-2 rounded-full ${isWaiting ? "bg-amber-500 animate-pulse" : "bg-cyber animate-pulse"}`} />
              <span className={`text-[0.85rem] font-medium ${isWaiting ? "text-amber-400" : "text-cyber"}`}>
                {liveStatus.action}
              </span>
            </div>
            <div className="space-y-1 ml-4">
              <p className="text-text-dim text-[0.8rem]">
                <span className="text-text/60">{ja ? "なぜ: " : "Why: "}</span>
                {liveStatus.reason}
              </p>
              <p className="text-text-dim text-[0.8rem]">
                <span className="text-text/60">{ja ? "次: " : "Next: "}</span>
                {liveStatus.nextEvent}
              </p>
              <p className="text-text-dim/50 text-[0.7rem]">
                {ja ? "最終更新: " : "Updated: "}
                {new Date(liveStatus.updatedAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
          </div>
        )}

        {/* ライブステータスなし時のフォールバック */}
        {isCurrentPhase && activePhase.status === "active" && !liveStatus && (
          <div className="border border-cyber/30 bg-cyber/5 px-4 py-3 mb-6">
            <p className="text-cyber text-[0.85rem] mb-1">
              {ja
                ? "Claude Code がチャットでこのフェーズを進めています"
                : "Claude Code is progressing this phase through chat"}
            </p>
            <p className="text-text-dim text-[0.8rem]">
              {ja
                ? "チェックリストは会話の中で自動的に更新されます。完了すると次のフェーズに自動で進みます。"
                : "Checklist updates automatically through conversation. Advances to the next phase when complete."}
            </p>
          </div>
        )}

        {/* チェックリスト（reason付き） */}
        {totalCount > 0 && (
          <div className="mb-6">
            <h3 className="text-text-dim text-[0.8rem] mb-3">
              {ja ? "チェックリスト" : "Checklist"}
            </h3>
            <div className="space-y-3">
              {activePhase.checklist.map((item, i) => (
                <div key={i}>
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-4 h-4 flex-shrink-0 flex items-center justify-center border ${
                        item.done
                          ? "border-success bg-success/20 text-success"
                          : "border-border"
                      } text-[0.7rem]`}
                    >
                      {item.done ? "\u2713" : ""}
                    </span>
                    <span
                      className={`text-[0.85rem] ${
                        item.done
                          ? "text-text-dim line-through"
                          : "text-text"
                      }`}
                    >
                      {item.text[lang]}
                    </span>
                  </div>
                  {/* reason 表示 */}
                  {item.reason && (
                    <div className="ml-7 mt-0.5">
                      <p className="text-text-dim/60 text-[0.75rem] leading-relaxed">
                        {item.reason[lang] || item.reason.ja}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* プログレスバー */}
            {totalCount > 0 && (
              <div className="mt-3 h-1 bg-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyber transition-all duration-500"
                  style={{ width: `${(completedCount / totalCount) * 100}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* 成果記録 */}
        <div className="mb-4">
          <h3 className="text-text-dim text-[0.8rem] mb-2">
            {activePhase.status === "completed"
              ? (ja ? "成果記録" : "Phase Record")
              : t("memo", lang)}
          </h3>
          {activePhase.status === "completed" ? (
            structuredNotes ? (
              /* 構造化成果記録 */
              <div className="space-y-4">
                {/* 使用スキル */}
                {structuredNotes.skills.length > 0 && (
                  <div>
                    <h4 className="text-text/70 text-[0.78rem] mb-2">
                      {ja ? "使用スキル" : "Skills Used"}
                    </h4>
                    <div className="space-y-2">
                      {structuredNotes.skills.map((skill, i) => (
                        <div key={i} className="border border-border/50 bg-border/5 px-3 py-2">
                          <p className="text-text text-[0.85rem] font-medium">{skill.name}</p>
                          <p className="text-cyber/70 text-[0.75rem]">
                            {skill.authorUrl ? (
                              <a href={skill.authorUrl} target="_blank" rel="noopener noreferrer" className="hover:text-cyber underline">
                                {skill.author}
                              </a>
                            ) : skill.author}
                          </p>
                          <p className="text-text-dim text-[0.78rem] mt-1">
                            <span className="text-text/50">{ja ? "なぜ: " : "Why: "}</span>{skill.why}
                          </p>
                          <p className="text-text-dim text-[0.78rem]">
                            <span className="text-text/50">{ja ? "実施: " : "Did: "}</span>{skill.did}
                          </p>
                          <p className="text-text-dim text-[0.78rem]">
                            <span className="text-text/50">{ja ? "発見: " : "Found: "}</span>{skill.found}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 核心的発見 */}
                <div className="border border-cyber/30 bg-cyber/5 px-4 py-3">
                  <h4 className="text-cyber/80 text-[0.75rem] mb-1">
                    {ja ? "核心的発見" : "Key Discovery"}
                  </h4>
                  <p className="text-text text-[0.85rem]">{structuredNotes.discovery}</p>
                </div>

                {/* 根拠 */}
                {structuredNotes.evidence.length > 0 && (
                  <div>
                    <h4 className="text-text/70 text-[0.78rem] mb-1">
                      {ja ? "根拠" : "Evidence"}
                    </h4>
                    <ul className="space-y-1.5">
                      {structuredNotes.evidence.map((raw, i) => {
                        const e = normalizeEvidence(raw);
                        return (
                          <li key={i} className="text-text-dim text-[0.8rem] flex items-start gap-2">
                            <span className="text-text/30 mt-0.5">{"\u2022"}</span>
                            <div>
                              <span>{e.text}</span>
                              {e.url && (
                                <a
                                  href={e.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="ml-2 text-cyber/60 hover:text-cyber text-[0.72rem] underline"
                                >
                                  {ja ? "ソース" : "source"}
                                </a>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* 判断理由 + 次のアクション */}
                <div className="flex flex-col gap-1">
                  <p className="text-text-dim text-[0.8rem]">
                    <span className="text-text/50">{ja ? "判断理由: " : "Decision: "}</span>
                    {structuredNotes.decision}
                  </p>
                  <p className="text-text-dim text-[0.8rem]">
                    <span className="text-text/50">{ja ? "次のアクション: " : "Next: "}</span>
                    {structuredNotes.nextAction}
                  </p>
                </div>
              </div>
            ) : (
              /* テキスト成果記録（後方互換） */
              activePhase.notes ? (
                <div className="w-full border border-success/30 bg-success/5 px-4 py-3 text-text text-[0.85rem] whitespace-pre-wrap leading-relaxed">
                  {activePhase.notes}
                </div>
              ) : (
                <div className="w-full border border-border px-4 py-3 text-text-dim text-[0.85rem]">
                  {ja ? "（記録なし）" : "(No record)"}
                </div>
              )
            )
          ) : (
            /* 進行中: 編集可能 */
            <textarea
              value={activePhase.notes || ""}
              onChange={(e) =>
                handleNotesChange(activePhase.id, e.target.value)
              }
              onBlur={() => {
                if (notesTimerRef.current) {
                  clearTimeout(notesTimerRef.current);
                  notesTimerRef.current = null;
                }
                if (project) saveProject(project);
              }}
              className="w-full bg-bg border border-border px-3 py-2 text-text text-[0.85rem] focus:border-cyber focus:outline-none min-h-[80px] resize-y"
              placeholder={t("memo_placeholder", lang)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
