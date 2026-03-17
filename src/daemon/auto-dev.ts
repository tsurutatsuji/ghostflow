/**
 * GhostFlow 自動開発デーモン v3 — スキル駆動アーキテクチャ
 *
 * ■ コンセプト
 * Notionのアイデアから自動でプロジェクトを作成し、
 * problem-discovery → solution-validation まで自動実行する。
 * 需要が証明されたらユーザーに通知し、実装フェーズから参入を促す。
 *
 * ■ v3 の変更点（スキル駆動化）
 * - 全フェーズでスキル（data/skills/*.md）を自動適用
 * - 使用したスキル名・スコアを記録・表示
 * - X投稿はスキルのバズ戦略を必ず反映（Cialdini、画像4枚、投稿時間帯）
 * - リサーチは現在のトレンド・世界情勢を考慮
 * - フェーズ設計の出典（誰の理論か）を明記
 * - GhostFlow自体のBIP投稿機能
 *
 * ■ フェーズ設計（出典付き）
 * 1. problem-discovery  — Eric Ries "The Lean Startup" + Rob Fitzpatrick "The Mom Test"
 * 2. problem-validation  — Y Combinator "Talk to users" + Steve Blank "Customer Development"
 * 3. solution-design     — Marty Cagan "Inspired" — Product Discovery
 * 4. solution-validation — Ash Maurya "Running Lean" Smoke Test + Eric Ries MVP
 * 5. build               — 旧 UI + Implementation 統合
 * 6. launch-measure      — Sean Ellis "Hacking Growth" + 旧 Testing + Deployment 統合
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { spawnSync } from "child_process";
import type { Project } from "../types/project";
import { generateClaudeMd } from "../lib/claude-md-generator";
import { notifyWorkflowResult } from "../lib/notifier";
import { loadAllSkills, autoSelectSkills, buildSystemPrompt, loadSkillById } from "../lib/skill-loader";
import { collectAllMetrics, loadCachedMetrics, saveCachedMetrics, calcDelta, formatDeltaNotification } from "../lib/metrics-collector";
import { notifyMetricsChange } from "../lib/notifier";
import { runTrendAnalysis, buildTrendContext } from "../lib/trend-analyzer";
import { collectAllInfo, buildInfoContext } from "../lib/info-collector";

const PROJECTS_PATH = join(process.cwd(), "data", "projects.json");
const STATE_PATH = join(process.cwd(), "data", "auto-dev-state.json");
const IDEAS_PATH = join(process.cwd(), "data", "ideas.json");
const GHOSTFLOW_URL = "http://localhost:3000";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 設定
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** 自動開発の対象フェーズ（ここまで自動で進める） */
const AUTO_PHASES = ["problem-discovery", "problem-validation", "solution-design", "solution-validation", "build", "launch-measure"];

/** 検証フェーズ（需要検証の投稿を行うフェーズ） */
const VALIDATION_PHASES = ["problem-validation", "solution-validation"];

/** 同時に検証できるプロジェクト数の上限 */
const MAX_PARALLEL_PROJECTS = 3;

/** 需要検証に必要な投稿回数（これだけ投稿してから判定） */
const VALIDATION_POST_COUNT = 4; // 日本語2回 + 英語2回

/** トークン予算（週間） — Claude Code の週間上限を超えないように管理 */
const TOKEN_BUDGET = {
  weeklyLimit: 540,            // 週間の最大サイクル数（残り90%の6割 = 54%を6日で）
  dailyLimit: 90,              // 1日の最大サイクル数（540 / 6日）
  normalCycleInterval: 30,     // 通常時のサイクル間隔（分）
  boostCycleInterval: 10,      // 2倍時間帯のサイクル間隔（分）
  /** 2倍時間帯（UTC+9 = JST） — 要確認: Anthropic公式の2倍時間帯に合わせる */
  boostHours: { start: 1, end: 9 },  // JST 1:00〜9:00（深夜〜早朝）
};

/**
 * 需要検証の判定基準（フォロワー60人規模）
 * 一般的な基準（50いいね）は不可能なので大幅に緩和
 */
const DEMAND_CRITERIA = {
  minLikes: 5,              // 最低いいね数（日英合算）
  minMeaningfulReplies: 1,  // 「欲しい」「使いたい」等の意味あるリプ数
  minImpressions: 200,      // 最低インプレッション数（日英合算）
  // 以下のいずれか1つでもpass
  // 1. likes >= minLikes
  // 2. meaningfulReplies >= minMeaningfulReplies
  // 3. impressions >= minImpressions かつ likes >= 3
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 状態管理
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface ValidationPost {
  tweetId: string;
  lang: "ja" | "en";
  postedAt: string;
  likes: number;
  replies: number;
  impressions: number;
  meaningfulReplies: number;
  lastCheckedAt: string;
}

interface PhaseLog {
  phaseId: string;
  usedSkills: { id: string; name: string; score: number }[];
  methodology: string;
  executedAt: string;
  result: "success" | "fail";
}

interface LiveStatus {
  action: string;      // 「問題発見フェーズを実行中」等
  reason: string;      // 「Mom Test + JTBDでターゲットの痛みを調査するため」等
  nextEvent: string;   // 「完了後、問題検証フェーズへ進みます」等
  updatedAt: string;   // ISO 8601
}

interface ProjectState {
  projectId: string;
  currentPhase: string;
  validationPosts: ValidationPost[];  // 需要検証の投稿履歴
  loopCount: number;                   // researchに戻った回数
  phaseLogs: PhaseLog[];               // スキル使用ログ
  pendingValidation?: boolean;         // 投稿時間帯を待っている
  liveStatus?: LiveStatus;             // ライブステータス（UIポーリング用）
}

interface AutoDevState {
  lastScanAt: string;
  processedIdeas: string[];
  activeProjects: ProjectState[];     // 複数プロジェクト並行
  totalCycles: number;
  weekStartedAt: string;              // 週間カウントの起点
  weeklyCycleCount: number;           // 今週のサイクル回数
  todayDate: string;                  // 今日の日付（YYYY-MM-DD）
  todayCycleCount: number;            // 今日のサイクル回数
  lastBipAt?: string;                 // 最後のGhostFlow BIP投稿時刻
  lastMetricsRefreshAt?: string;      // 最後のメトリクス更新時刻
  lastTrendAnalysisAt?: string;       // 最後のトレンド分析時刻
}

/** liveStatus を更新して即座に保存（UIポーリング用） */
function updateLiveStatus(
  state: AutoDevState,
  projectId: string,
  status: LiveStatus
) {
  const ps = state.activeProjects.find((p) => p.projectId === projectId);
  if (ps) {
    ps.liveStatus = status;
    saveState(state);
  }
}

function loadState(): AutoDevState {
  try {
    if (existsSync(STATE_PATH)) {
      const state = JSON.parse(readFileSync(STATE_PATH, "utf-8"));
      // 後方互換: phaseLogs がないプロジェクトに追加
      for (const ps of state.activeProjects || []) {
        if (!ps.phaseLogs) ps.phaseLogs = [];
      }
      return state;
    }
  } catch { /* ignore */ }
  return {
    lastScanAt: "",
    processedIdeas: [],
    activeProjects: [],
    totalCycles: 0,
    weekStartedAt: new Date().toISOString(),
    weeklyCycleCount: 0,
    todayDate: new Date().toISOString().slice(0, 10),
    todayCycleCount: 0,
  };
}

function saveState(state: AutoDevState) {
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf-8");
}

function readProjects(): Project[] {
  try {
    return JSON.parse(readFileSync(PROJECTS_PATH, "utf-8"));
  } catch {
    return [];
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// トークン予算管理
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** 現在が2倍時間帯（ブースト時間帯）かどうか */
function isBoostHour(): boolean {
  const jstHour = new Date().getUTCHours() + 9; // UTC → JST
  const hour = jstHour >= 24 ? jstHour - 24 : jstHour;
  return hour >= TOKEN_BUDGET.boostHours.start && hour < TOKEN_BUDGET.boostHours.end;
}

/** 週間リセットのチェック（月曜0時にリセット） */
function checkWeeklyReset(state: AutoDevState) {
  const weekStart = new Date(state.weekStartedAt);
  const now = new Date();
  const diffDays = (now.getTime() - weekStart.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays >= 7) {
    state.weekStartedAt = now.toISOString();
    state.weeklyCycleCount = 0;
    console.log("[auto-dev] 週間カウントリセット");
  }
}

/** 日次リセットのチェック */
function checkDailyReset(state: AutoDevState) {
  const today = new Date().toISOString().slice(0, 10);
  if (state.todayDate !== today) {
    state.todayDate = today;
    state.todayCycleCount = 0;
    console.log("[auto-dev] 日次カウントリセット");
  }
}

/** 今週＋今日の残り予算があるか */
function hasBudget(state: AutoDevState): boolean {
  return state.weeklyCycleCount < TOKEN_BUDGET.weeklyLimit
    && state.todayCycleCount < TOKEN_BUDGET.dailyLimit;
}

/** 今週の残りサイクル数 */
function remainingBudget(state: AutoDevState): number {
  return TOKEN_BUDGET.weeklyLimit - state.weeklyCycleCount;
}

/** 週の残り日数に応じたペース計算（後半で余っていたら積極的に回す） */
function shouldRunAggressively(state: AutoDevState): boolean {
  const weekStart = new Date(state.weekStartedAt);
  const now = new Date();
  const daysPassed = (now.getTime() - weekStart.getTime()) / (1000 * 60 * 60 * 24);
  const expectedUsage = (daysPassed / 7) * TOKEN_BUDGET.weeklyLimit;
  // 予定より20%以上少ない場合 → 積極的に回す
  return state.weeklyCycleCount < expectedUsage * 0.8;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 投稿時間帯チェック
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** X投稿の最適時間帯かどうか（JST基準） */
function isOptimalPostTime(): boolean {
  const now = new Date();
  const jstHour = (now.getUTCHours() + 9) % 24;
  const dayOfWeek = now.getUTCDay(); // 0=日 6=土
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  if (isWeekend) {
    // 土日: 13〜16時（JST）
    return jstHour >= 13 && jstHour < 16;
  } else {
    // 平日: 20〜23時（JST）
    return jstHour >= 20 && jstHour < 23;
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Claude CLI / API ユーティリティ
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function runClaude(prompt: string, systemPrompt?: string): string {
  // systemPrompt が長いとコマンドライン上限に引っかかるため、
  // プロンプトの先頭に結合して1つのテキストとして渡す
  const fullPrompt = systemPrompt
    ? `${systemPrompt}\n\n---\n\n${prompt}`
    : prompt;

  try {
    // spawnSync でシェルを介さず直接 claude を実行（Windows互換）
    // stdinにプロンプトを渡すことでコマンドライン長制限を回避
    // Windows環境でUTF-8を強制するため、バイナリで受け取ってからデコード
    const result = spawnSync("claude", [
      "-p", "-",
      "--model", "sonnet",
      "--output-format", "text",
      "--dangerously-skip-permissions",
    ], {
      input: Buffer.from(fullPrompt, "utf-8"),
      timeout: 5 * 60 * 1000,
      maxBuffer: 10 * 1024 * 1024,
      env: {
        ...process.env,
        CLAUDE_CODE_GIT_BASH_PATH: process.env.CLAUDE_CODE_GIT_BASH_PATH || String.raw`D:\Git\bin\bash.exe`,
        // Windows で UTF-8 を強制
        PYTHONIOENCODING: "utf-8",
        LANG: "ja_JP.UTF-8",
      },
    });

    // バイナリ → UTF-8 デコード
    const stdout = result.stdout ? Buffer.from(result.stdout).toString("utf-8") : "";
    const stderr = result.stderr ? Buffer.from(result.stderr).toString("utf-8") : "";

    if (result.error) {
      console.error("[auto-dev] Claude CLI spawn error:", result.error.message);
      return "";
    }
    if (stderr && result.status !== 0) {
      console.error("[auto-dev] Claude CLI stderr:", stderr.slice(0, 300));
      return "";
    }
    return stdout.trim();
  } catch (err) {
    console.error("[auto-dev] Claude CLI error:", err instanceof Error ? err.message : err);
    return "";
  }
}

/** Node.js fetch でAPI呼び出し（curl のエンコーディング問題を回避） */
async function callApiAsync(path: string, method: string = "GET", body?: unknown): Promise<unknown> {
  try {
    const options: RequestInit = {
      method,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    };
    if (body) {
      options.body = JSON.stringify(body);
    }
    const res = await fetch(`${GHOSTFLOW_URL}${path}`, options);
    return await res.json();
  } catch (err) {
    console.error("[auto-dev] API error:", err instanceof Error ? err.message : err);
    return null;
  }
}


/** 日本語テキストが文字化けしていないかチェック */
function isGarbled(text: string): boolean {
  // 置換文字（U+FFFD）や制御文字の連続があれば文字化け
  if (/\ufffd/.test(text)) return true;
  return false;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// スキル駆動のプロンプト生成
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * フェーズに対応するスキルプロンプトを動的に生成する。
 * フェーズの skillIds があればそれを優先、なければBM25自動選択。
 * 使用したスキルIDとスコアも返す。
 */
function getSkillPromptForPhase(
  phaseId: string,
  phaseDescription: string,
  skillIds?: string[]
): { prompt: string; usedSkills: { id: string; name: string; score: number }[] } {
  const allSkills = loadAllSkills();
  let selectedIds: string[];
  const usedSkills: { id: string; name: string; score: number }[] = [];

  if (skillIds && skillIds.length > 0) {
    // フェーズに明示的に紐づいたスキルを優先
    selectedIds = skillIds;
    for (const id of selectedIds) {
      const skill = loadSkillById(id);
      if (skill) {
        usedSkills.push({ id, name: skill.name, score: 1.0 });
      }
    }
  } else {
    // BM25自動選択（フェーズボーナス付き）
    selectedIds = autoSelectSkills(
      `${phaseId} ${phaseDescription}`,
      allSkills,
      phaseId
    );
    for (const id of selectedIds) {
      const skill = allSkills.find((s) => s.id === id);
      if (skill) {
        // BM25スコアは内部で計算されるので、ここでは選択順をスコアに変換
        const score = Math.round((1 - selectedIds.indexOf(id) * 0.15) * 100) / 100;
        usedSkills.push({ id, name: skill.name, score });
      }
    }
  }

  const skillPrompt = buildSystemPrompt(selectedIds);
  if (!skillPrompt) {
    return { prompt: "", usedSkills: [] };
  }

  return {
    prompt: `## 適用スキル（自動選択）\n以下のスキル（ベストプラクティス）を必ず適用してください。\n\n${skillPrompt}`,
    usedSkills,
  };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// コア機能
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** Notionからアイデアをスキャン */
function scanNotionIdeas(): { id: string; title: string; description: string }[] {
  console.log("[auto-dev] Notionからアイデアをスキャン中...");

  const result = runClaude(
    `Notionの日記（Diaryデータベース）から、最近のエントリを読んで、
アプリやサービスのアイデアになりそうな内容を抽出してください。

重要: 日本市場向け + 海外市場向け の両方の視点で考えてください。
外貨を稼げるアイデアも積極的に抽出してください。

以下のJSON形式で出力してください（他のテキストは不要）:
[
  {"id": "一意の識別子（日付+キーワード）", "title": "アイデアのタイトル", "description": "アイデアの説明（100字以内）"}
]

アイデアが見つからない場合は空配列 [] を返してください。`,
    "あなたはアイデアスキャナーです。Notion MCPを使ってDiaryデータベースを読み、アプリ/サービスのアイデアを抽出します。日本市場と海外市場の両方を考慮します。JSON形式のみで回答してください。"
  );

  try {
    const jsonMatch = result.match(/\[[\s\S]*\]/);
    if (jsonMatch) return JSON.parse(jsonMatch[0]);
  } catch {
    console.log("[auto-dev] アイデア解析失敗");
  }
  return [];
}

/**
 * data/ideas.json からアイデアを読み取る（ゼロコスト）
 * Notionスキャンの代替。CLI対話や市場トレンドで追加されたアイデアを使う。
 */
function scanIdeasFromFile(): { id: string; title: string; description: string }[] {
  console.log("[auto-dev] アイデアファイルからスキャン中...");
  try {
    if (!existsSync(IDEAS_PATH)) {
      console.log("[auto-dev] data/ideas.json が見つかりません");
      return [];
    }
    const raw = readFileSync(IDEAS_PATH, "utf-8");
    const ideas = JSON.parse(raw) as { id: string; title: string; description: string; source?: string; addedAt?: string }[];
    console.log(`[auto-dev] ${ideas.length}件のアイデアを読み込み`);
    return ideas.map((i) => ({ id: i.id, title: i.title, description: i.description }));
  } catch (err) {
    console.error("[auto-dev] ideas.json 読み込みエラー:", err instanceof Error ? err.message : err);
    return [];
  }
}

/** アイデアからプロジェクトを自動作成（日英バイリンガル前提） */
function createProjectFromIdea(idea: { title: string; description: string }): string | null {
  console.log(`[auto-dev] プロジェクト作成: ${idea.title}`);

  const templatePath = join(process.cwd(), "data", "project-templates", "saas-app.json");
  if (!existsSync(templatePath)) return null;

  const template = JSON.parse(readFileSync(templatePath, "utf-8"));
  const projectId = `auto-${Date.now()}`;
  const projectDir = join(process.cwd(), "auto-projects", projectId);

  const project: Project = {
    id: projectId,
    name: idea.title,
    description: idea.description,
    templateId: "saas-app",
    projectDir,
    phases: template.phases.map((p: Record<string, unknown>, i: number) => ({
      ...p,
      status: i === 0 ? "active" : "locked",
      checklist: (p.checklist as Array<Record<string, unknown>>).map((c: Record<string, unknown>) => ({
        ...c,
        done: false,
      })),
    })),
    currentPhase: "problem-discovery",
    techStack: template.techStack,
    createdAt: new Date().toISOString(),
    // バイリンガル: 設計方針に日英対応を明記
    designPrinciples: [
      "日本語 + 英語のバイリンガル対応（UI・コンテンツ・投稿すべて）",
      "海外ユーザー（外貨獲得）を常に意識した設計",
      "i18n対応必須（ja/en）",
    ],
  };

  const projects = readProjects();
  projects.push(project);
  writeFileSync(PROJECTS_PATH, JSON.stringify(projects, null, 2), "utf-8");

  console.log(`[auto-dev] プロジェクト作成完了: ${projectId}`);
  return projectId;
}

/** フェーズを自動実行（スキル駆動 + バイリンガル対応）。成功時は新しいフェーズIDまたはtrueを返す */
async function executePhase(project: Project, projectState: ProjectState, state: AutoDevState): Promise<string | boolean> {
  const currentPhase = project.phases.find((p) => p.id === project.currentPhase);
  if (!currentPhase) return false;

  console.log(`[auto-dev] フェーズ実行: ${currentPhase.name.ja} (${project.name})`);

  // ライブステータス: フェーズ実行開始
  const nextPhase = project.phases[project.phases.findIndex((p) => p.id === project.currentPhase) + 1];
  updateLiveStatus(state, project.id, {
    action: `${currentPhase.name.ja}フェーズを実行中`,
    reason: currentPhase.skillIds?.length
      ? `${currentPhase.skillIds.join(" + ")}スキルで${currentPhase.description.ja.slice(0, 30)}`
      : currentPhase.methodology || currentPhase.description.ja.slice(0, 50),
    nextEvent: nextPhase
      ? `完了後 → ${nextPhase.name.ja}フェーズへ進みます`
      : "完了後 → 自動フェーズ終了（実装待ち）",
    updatedAt: new Date().toISOString(),
  });

  const claudeMd = generateClaudeMd(project);
  const phasePrompt = currentPhase.prompts?.[0]?.prompt || currentPhase.description.ja;

  // スキル駆動: フェーズに紐づくスキルを動的に読み込み
  const { prompt: skillPrompt, usedSkills } = getSkillPromptForPhase(
    project.currentPhase,
    currentPhase.description.ja,
    currentPhase.skillIds
  );

  // フェーズの出典（methodology）
  const methodology = (currentPhase as unknown as { methodology?: string }).methodology || "";

  // スキル使用ログ
  if (usedSkills.length > 0) {
    const skillNames = usedSkills.map((s) => `${s.name}(${s.score})`).join(", ");
    console.log(`[auto-dev] 使用スキル: ${skillNames}`);
  }

  // problem-discovery の場合はトレンド・世界情勢のコンテキストを追加
  const xTrendData = project.currentPhase === "problem-discovery" ? buildTrendContext() : "";
  const infoData = project.currentPhase === "problem-discovery" ? buildInfoContext() : "";
  const trendContext = project.currentPhase === "problem-discovery" ? `
## 現在の状況（トレンド考慮必須）
- 現在の日時: ${new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}
- 曜日: ${["日", "月", "火", "水", "木", "金", "土"][new Date().getDay()]}曜日
- 季節: ${getSeason()}
- 現在の世界情勢・トレンド・話題のニュースを考慮してリサーチすること
- タイミング（季節性・社会的イベント）が需要に影響するか検討すること
${xTrendData}
${infoData}` : "";

  const result = runClaude(
    `プロジェクト「${project.name}」の${currentPhase.name.ja}フェーズを実行してください。

## プロジェクト概要
${project.description}

## フェーズの理論的背景
${methodology ? `このフェーズは **${methodology}** に基づいています。この理論の手法を適用してください。` : ""}

## 重要な方針
- **日英バイリンガル対応**: 全てのアウトプットは日本語と英語の両方で作成すること
- **海外市場も考慮**: 日本だけでなく、海外ユーザーも獲得できる設計にすること
- **外貨獲得の視点**: 英語圏のユーザーにもリーチできるよう意識すること
- **スキル（ベストプラクティス）必須**: 以下のスキルを必ず適用すること（主観で判断しない）

${skillPrompt}
${trendContext}
## 現在のフェーズの作業内容
${phasePrompt}

## チェックリスト
${currentPhase.checklist.map((c, i) => `${i}. ${c.text.ja}`).join("\n")}

すべてのチェックリスト項目を作業し、各項目の結果を報告してください。

## 出力（JSON形式のみ。他のテキスト不要）
以下のJSON形式で出力してください。JSONの前後に説明文やマークダウンを付けないでください。
\`\`\`json
{
  "skills": [
    {
      "name": "スキル名",
      "author": "提唱者（人名 + 著書名）",
      "authorUrl": "提唱者の公式サイトや著書のURL",
      "why": "なぜこのスキルをこのフェーズで使うのか（1文）",
      "did": "具体的に何をしたか（1〜2文）",
      "found": "その結果わかったこと（1〜2文）"
    }
  ],
  "discovery": "このフェーズの核心的発見（1文）",
  "evidence": [
    {"text": "根拠1の説明", "url": "根拠のソースURL（あれば）"},
    {"text": "根拠2の説明", "url": ""},
    {"text": "根拠3の説明", "url": "根拠のソースURL（あれば）"}
  ],
  "decision": "なぜ次のフェーズに進むと判断したか（1文）",
  "nextAction": "次にやること（1文）"
}
\`\`\`
重要: evidence の各項目にはできる限りURLを付けてください（Reddit投稿、記事、公式サイト等）。URLがない場合は空文字でOK。`,
    claudeMd
  );

  if (!result) {
    console.log(`[auto-dev] フェーズ実行失敗: ${currentPhase.name.ja}`);
    // スキルログを記録（失敗時）
    projectState.phaseLogs.push({
      phaseId: project.currentPhase,
      usedSkills,
      methodology,
      executedAt: new Date().toISOString(),
      result: "fail",
    });
    // ライブステータス: 失敗
    updateLiveStatus(state, project.id, {
      action: `${currentPhase.name.ja}フェーズ実行失敗`,
      reason: "Claude CLIの応答がありませんでした",
      nextEvent: "次のサイクルでリトライします",
      updatedAt: new Date().toISOString(),
    });
    return false;
  }

  // スキルログを記録（成功時）
  projectState.phaseLogs.push({
    phaseId: project.currentPhase,
    usedSkills,
    methodology,
    executedAt: new Date().toISOString(),
    result: "success",
  });

  // 構造化JSON出力を試みる（フォールバック: テキスト保存）
  let notes: string;
  try {
    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      // バリデーション: 最低限 discovery フィールドがあるか
      if (parsed.discovery) {
        notes = jsonMatch[0]; // 構造化JSONをそのまま保存
      } else {
        notes = result.slice(0, 2000);
      }
    } else {
      notes = result.slice(0, 2000);
    }
  } catch {
    notes = result.slice(0, 2000); // JSON解析失敗: テキストとして保存
  }

  // ライブステータス: フェーズ完了
  updateLiveStatus(state, project.id, {
    action: `${currentPhase.name.ja}フェーズ完了`,
    reason: methodology || "フェーズの全チェックリストを完了",
    nextEvent: nextPhase
      ? `${nextPhase.name.ja}フェーズへ進みます`
      : "自動フェーズ終了 — 実装待ち",
    updatedAt: new Date().toISOString(),
  });
  // notes と allDone を1回のリクエストで送る（レースコンディション防止）
  const doneRes = await callApiAsync(`/api/projects/${project.id}/phase`, "PUT", { notes, allDone: true }) as { ok?: boolean; currentPhase?: string } | null;
  if (!doneRes?.ok) {
    console.log(`[auto-dev] phase API失敗(notes+allDone): ${JSON.stringify(doneRes)}`);
  }

  console.log(`[auto-dev] フェーズ完了: ${currentPhase.name.ja}`);
  // API応答のcurrentPhaseでstateを返す（呼び出し元で同期）
  return doneRes?.currentPhase || true;
}

/** 現在の季節を返す（JST基準） */
function getSeason(): string {
  const month = new Date().getMonth() + 1; // 1-12
  if (month >= 3 && month <= 5) return "春";
  if (month >= 6 && month <= 8) return "夏";
  if (month >= 9 && month <= 11) return "秋";
  return "冬";
}

/**
 * モックアップ HTML を4パターン生成し、スクリーンショットを撮る
 * 需要検証の投稿には必ずモックアップ画像を4枚付ける（バズの鉄則）
 */
async function generateMockupImages(project: Project): Promise<string[]> {
  const designPhase = project.phases.find((p) =>
    p.id === "solution-design" || p.id === "design"
  );
  const designNotes = designPhase?.notes || project.description;

  console.log(`[auto-dev] モックアップ4枚生成中: ${project.name}`);

  const patterns = [
    { type: "アプリのメイン画面", desc: "アプリの核心機能がひと目でわかるメイン画面" },
    { type: "機能ハイライト", desc: "主要な機能を3つピックアップして見せる画面" },
    { type: "Before-After", desc: "左半分にBefore（問題）、右半分にAfter（解決）を対比する画面" },
    { type: "ダッシュボード/成果画面", desc: "ユーザーの成果・データが可視化されたダッシュボード画面" },
  ];

  const imagePaths: string[] = [];

  for (const pattern of patterns) {
    const mockupHtml = runClaude(
      `以下のアプリの「${pattern.type}」モックアップをHTMLで作成してください。

アプリ名: ${project.name}
説明: ${project.description}
設計メモ: ${designNotes.slice(0, 500)}
画面の種類: ${pattern.desc}

ルール:
- iPhoneアプリ風のUI（390x844px想定）
- ダークテーマ（#0a0a0a背景、白文字）
- 実際のアプリに見えるリアルなデザイン（ワイヤーフレームNG）
- ヘッダー、メインコンテンツ、ボトムナビを含める
- インラインCSS（外部ファイル参照なし）
- HTMLコードのみ出力（説明文不要、\`\`\`も不要）`,
      "UI/UXデザイナーです。リアルなアプリモックアップをHTMLで作ります。HTMLコードのみ出力してください。"
    );

    if (!mockupHtml || mockupHtml.length < 100) {
      console.log(`[auto-dev] モックアップ生成失敗: ${pattern.type}`);
      continue;
    }

    // HTML保存 + スクリーンショット
    const mockupDir = join(process.cwd(), "auto-projects", project.id, "mockups");
    if (!existsSync(mockupDir)) {
      const { mkdirSync } = await import("fs");
      mkdirSync(mockupDir, { recursive: true });
    }

    const timestamp = Date.now();
    const htmlPath = join(mockupDir, `mockup-${pattern.type}-${timestamp}.html`);
    const pngPath = join(mockupDir, `mockup-${pattern.type}-${timestamp}.png`);

    const finalHtml = mockupHtml.trim().startsWith("<") ? mockupHtml : `<!DOCTYPE html><html><body>${mockupHtml}</body></html>`;
    writeFileSync(htmlPath, finalHtml, "utf-8");

    const ssResult = await callApiAsync("/api/screenshot", "POST", {
      htmlPath,
      outputPath: pngPath,
      width: 390,
      height: 844,
    }) as { ok?: boolean; path?: string } | null;

    if (!ssResult?.ok) {
      console.log(`[auto-dev] スクリーンショット失敗: ${pattern.type}`);
      continue;
    }

    // 品質チェック
    const validateResult = runClaude(
      `以下の画像ファイルを確認してください: ${pngPath}

この画像が「アプリのモックアップ」として適切かチェックしてください。

NGパターン（以下に該当したら "NG" と回答）:
- チュートリアルやオンボーディング画面が表示されている
- エラーメッセージやデバッグ情報が表示されている
- 空白や真っ白/真っ黒の画面
- ブラウザのUI（アドレスバー等）が映り込んでいる
- 明らかに壊れたレイアウト

回答は "OK" または "NG: 理由" のみ出力してください。`,
      "画像の品質チェッカーです。OK または NG: 理由 のみ出力してください。"
    );

    if (validateResult && validateResult.trim().startsWith("NG")) {
      console.log(`[auto-dev] モックアップ品質NG: ${pattern.type} — ${validateResult.trim()}`);
      continue;
    }

    imagePaths.push(pngPath);
    console.log(`[auto-dev] モックアップOK: ${pattern.type}`);
  }

  console.log(`[auto-dev] モックアップ生成完了: ${imagePaths.length}/4枚`);
  return imagePaths;
}

/**
 * 需要検証: X投稿（日英両方）— モックアップ画像4枚 + スキル駆動のバズ戦略
 * 1回の呼び出しで日本語1投稿 + 英語1投稿を行う
 */
async function postValidation(project: Project, projectState: ProjectState): Promise<ValidationPost[]> {
  console.log(`[auto-dev] 需要検証投稿: ${project.name}`);

  // 投稿時間帯チェック
  if (!isOptimalPostTime()) {
    console.log("[auto-dev] 最適投稿時間帯外 → 次サイクルに延期（平日20〜23時 / 土日13〜16時 JST）");
    projectState.pendingValidation = true;
    return [];
  }
  projectState.pendingValidation = false;

  // ① モックアップ画像を4枚生成（テキストだけの投稿は絶対にしない）
  const imagePaths = await generateMockupImages(project);
  if (imagePaths.length === 0) {
    console.log("[auto-dev] モックアップ画像なし — 投稿をスキップ（画像なし投稿は禁止）");
    return [];
  }

  // ② スキルを読み込んでプロンプトに注入
  const xSkill = loadSkillById("x-strategy");
  const bipSkill = loadSkillById("bip-posting");
  const demandSkill = loadSkillById("demand-validation");

  const skillContext = [
    xSkill ? `## X戦略スキル\n${xSkill.content}` : "",
    bipSkill ? `## BIP投稿スキル\n${bipSkill.content}` : "",
    demandSkill ? `## 需要検証スキル\n${demandSkill.content}` : "",
  ].filter(Boolean).join("\n\n---\n\n");

  const designPhase = project.phases.find((p) =>
    p.id === "solution-design" || p.id === "design"
  );
  const designNotes = designPhase?.notes || project.description;

  // ③ 日本語投稿文を生成（スキルのバズ戦略を反映）
  const jaPost = runClaude(
    `以下のアプリのX（Twitter）投稿文を1つ作成してください。

アプリ: ${project.name}
説明: ${project.description}
設計メモ: ${designNotes.slice(0, 500)}

${skillContext}

上記スキル（ベストプラクティス）を必ず適用して投稿文を作成してください。
特に以下を徹底すること:
- Cialdiniの6原則（社会的証明・希少性・権威など）を自然に織り込む
- 「AIが勝手に作ったんだけど」ストーリー
- 質問で終わる（「欲しい人いる？」「需要ある？」等）
- ハッシュタグ0〜1個
- 宣伝臭ゼロ
- モックアップ画像を${imagePaths.length}枚添付する前提
- 280文字以内
- 投稿文のみ出力（他のテキスト不要）`,
    "X投稿のプロです。上記スキルのバズ戦略を必ず適用します。投稿文のみ出力してください。"
  );

  // ④ 英語投稿文を生成（スキルのバズ戦略を反映）
  const enPost = runClaude(
    `Create a single X (Twitter) post about this app.

App: ${project.name}
Description: ${project.description}
Design notes: ${designNotes.slice(0, 500)}

${skillContext}

Apply the skills (best practices) above to create the post.
Key rules:
- Naturally weave in Cialdini's 6 principles (social proof, scarcity, authority, etc.)
- "AI built this on its own" narrative
- End with a question ("Would you use this?", "Is there demand?", etc.)
- 0-1 hashtags
- Zero promotional tone
- ${imagePaths.length} mockup images will be attached
- Under 280 characters
- Output ONLY the tweet text, nothing else`,
    "You are an expert at viral tweets. Apply the skills above. Output only the tweet text."
  );

  const newPosts: ValidationPost[] = [];
  const now = new Date().toISOString();

  // ⑤ 画像付き投稿ヘルパー（文字化けチェック付き + 複数画像対応）
  async function postTweet(text: string, lang: "ja" | "en") {
    if (isGarbled(text)) {
      console.log(`[auto-dev] ${lang}投稿を中止: 文字化け検出 → "${text.slice(0, 40)}"`);
      return;
    }
    if (lang === "ja" && !/[\u3000-\u9fff\uff00-\uffef]/.test(text)) {
      console.log(`[auto-dev] 日本語投稿を中止: 日本語文字がありません → "${text.slice(0, 40)}"`);
      return;
    }

    console.log(`[auto-dev] ${lang}投稿生成OK（画像${imagePaths.length}枚付き）: ${text.slice(0, 60)}`);
    // 画像付きで投稿（imagePath パラメータ — 最初の画像を使用）
    // TODO: Twitter APIが複数画像に対応したら imagePaths 配列を渡す
    const tweetResult = await callApiAsync("/api/twitter", "POST", {
      text,
      imagePath: imagePaths[0],
    }) as { id?: string; ok?: boolean } | null;

    if (tweetResult?.id) {
      newPosts.push({
        tweetId: tweetResult.id,
        lang,
        postedAt: now,
        likes: 0, replies: 0, impressions: 0, meaningfulReplies: 0,
        lastCheckedAt: now,
      });
      console.log(`[auto-dev] ${lang}投稿完了（画像付き） (ID: ${tweetResult.id})`);
    } else {
      console.log(`[auto-dev] ${lang}投稿失敗: API応答=${JSON.stringify(tweetResult)}`);
    }
  }

  if (jaPost) {
    await postTweet(jaPost, "ja");
  } else {
    console.log("[auto-dev] 日本語投稿文の生成失敗");
  }

  if (enPost) {
    await postTweet(enPost, "en");
  } else {
    console.log("[auto-dev] 英語投稿文の生成失敗");
  }

  projectState.validationPosts.push(...newPosts);
  return newPosts;
}

/** 投稿のメトリクスを更新 */
async function updatePostMetrics(projectState: ProjectState) {
  for (const post of projectState.validationPosts) {
    const metrics = await callApiAsync(`/api/twitter?tweetId=${post.tweetId}`) as {
      likes?: number;
      replies?: number;
      impressions?: number;
    } | null;

    if (metrics) {
      post.likes = metrics.likes || 0;
      post.replies = metrics.replies || 0;
      post.impressions = metrics.impressions || 0;
      post.lastCheckedAt = new Date().toISOString();
    }
  }
}

/**
 * 需要検証の判定（フォロワー60人規模）
 * 投稿が VALIDATION_POST_COUNT 以上溜まったら判定する
 */
async function evaluateDemand(projectState: ProjectState): Promise<"pass" | "fail" | "pending"> {
  if (projectState.validationPosts.length < VALIDATION_POST_COUNT) {
    return "pending"; // まだ投稿数が足りない
  }

  // メトリクスを最新化
  await updatePostMetrics(projectState);

  // 全投稿の合算
  const totalLikes = projectState.validationPosts.reduce((s, p) => s + p.likes, 0);
  const totalImpressions = projectState.validationPosts.reduce((s, p) => s + p.impressions, 0);
  const totalMeaningful = projectState.validationPosts.reduce((s, p) => s + p.meaningfulReplies, 0);

  console.log(`[auto-dev] 需要検証メトリクス: likes=${totalLikes}, impressions=${totalImpressions}, meaningfulReplies=${totalMeaningful}`);

  // 判定: いずれか1つでもpass
  if (totalLikes >= DEMAND_CRITERIA.minLikes) return "pass";
  if (totalMeaningful >= DEMAND_CRITERIA.minMeaningfulReplies) return "pass";
  if (totalImpressions >= DEMAND_CRITERIA.minImpressions && totalLikes >= 3) return "pass";

  return "fail";
}

/**
 * GhostFlow 自体の BIP（Build in Public）投稿
 * 1日1回、Git logから最近の変更を取得して投稿する
 */
async function postGhostFlowBIP() {
  console.log("[auto-dev] GhostFlow BIP投稿生成中...");

  // Git logから最近の変更を取得
  const gitResult = spawnSync("git", ["log", "--oneline", "-5", "--no-decorate"], {
    cwd: process.cwd(),
    encoding: "utf-8",
    timeout: 10000,
  });
  const recentCommits = gitResult.stdout?.trim() || "最近の変更なし";

  // スキルを読み込み
  const bipSkill = loadSkillById("bip-posting");
  const xSkill = loadSkillById("x-strategy");
  const skillContext = [
    bipSkill ? `## BIP投稿スキル\n${bipSkill.content}` : "",
    xSkill ? `## X戦略スキル\n${xSkill.content}` : "",
  ].filter(Boolean).join("\n\n---\n\n");

  // 日本語BIP投稿
  const jaPost = runClaude(
    `GhostFlowの開発進捗をXで投稿してください。

最近の変更（git log）:
${recentCommits}

GhostFlowとは: AIの分身（Ghost）が代わりに仕事をして収益を作る、AI開発 & タスク自動化OS。

${skillContext}

ルール:
- 「AIが勝手に開発を進めてる」ストーリー
- 具体的な機能名・技術名を含める
- 質問で終わる
- 280文字以内
- ハッシュタグ0〜1個
- 宣伝臭ゼロ
- 投稿文のみ出力`,
    "BIP（Build in Public）のプロです。投稿文のみ出力してください。"
  );

  if (jaPost && !isGarbled(jaPost)) {
    const result = await callApiAsync("/api/twitter", "POST", { text: jaPost }) as { id?: string } | null;
    if (result?.id) {
      console.log(`[auto-dev] GhostFlow BIP投稿完了 (ID: ${result.id})`);
    }
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// メインサイクル
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function cycle(targetProjectId?: string) {
  const state = loadState();

  // リセットチェック
  checkWeeklyReset(state);
  checkDailyReset(state);

  // 予算チェック（週間 + 日次）
  if (!hasBudget(state)) {
    const weeklyOver = state.weeklyCycleCount >= TOKEN_BUDGET.weeklyLimit;
    console.log(`[auto-dev] 予算上限（${weeklyOver ? "週間" : "日次"}）。待機中... 週間=${state.weeklyCycleCount}/${TOKEN_BUDGET.weeklyLimit}, 今日=${state.todayCycleCount}/${TOKEN_BUDGET.dailyLimit}`);
    // ライブステータス: 全プロジェクトに予算待機を通知
    for (const ps of state.activeProjects) {
      ps.liveStatus = {
        action: "トークン予算で待機中",
        reason: `${weeklyOver ? "週間" : "日次"}上限${weeklyOver ? TOKEN_BUDGET.weeklyLimit : TOKEN_BUDGET.dailyLimit}サイクルに到達`,
        nextEvent: weeklyOver ? "来週リセット後に再開" : "明日リセット後に再開",
        updatedAt: new Date().toISOString(),
      };
    }
    saveState(state);
    return;
  }

  state.totalCycles++;
  state.weeklyCycleCount++;
  state.todayCycleCount++;

  const boost = isBoostHour();
  const aggressive = shouldRunAggressively(state);
  console.log(`\n[auto-dev] === サイクル #${state.totalCycles} ===`);
  console.log(`[auto-dev] 予算: 週間${remainingBudget(state)}残, 今日${TOKEN_BUDGET.dailyLimit - state.todayCycleCount}残 | ${boost ? "ブースト時間帯" : "通常時間帯"} | ${aggressive ? "積極モード" : "通常ペース"}`);
  console.log(`[auto-dev] 並行プロジェクト: ${state.activeProjects.length}/${MAX_PARALLEL_PROJECTS}`);

  // メトリクス更新（1時間おき）
  const now = new Date();
  const lastRefresh = state.lastMetricsRefreshAt ? new Date(state.lastMetricsRefreshAt) : null;
  const hoursSinceRefresh = lastRefresh ? (now.getTime() - lastRefresh.getTime()) / (1000 * 60 * 60) : Infinity;

  if (hoursSinceRefresh >= 1) {
    console.log("[auto-dev] メトリクス更新中...");
    try {
      const prevMetrics = loadCachedMetrics();
      const currentMetrics = await collectAllMetrics();
      saveCachedMetrics(currentMetrics);

      const deltas = calcDelta(prevMetrics, currentMetrics);
      if (deltas.length > 0) {
        const message = formatDeltaNotification(deltas);
        await notifyMetricsChange(message);
        console.log(`[auto-dev] メトリクス変化通知: ${deltas.length}件`);
      } else {
        console.log("[auto-dev] メトリクス変化なし");
      }
      state.lastMetricsRefreshAt = now.toISOString();
    } catch (err) {
      console.error("[auto-dev] メトリクス更新エラー:", err instanceof Error ? err.message : err);
    }
  }

  // GhostFlow BIP投稿（1日1回）
  const today = new Date().toISOString().slice(0, 10);
  if (state.lastBipAt?.slice(0, 10) !== today && isOptimalPostTime()) {
    await postGhostFlowBIP();
    state.lastBipAt = new Date().toISOString();
  }

  // 情報収集（6時間おき）— HN + GitHub Trending からスキル/手法を自動検知
  try {
    await collectAllInfo(); // キャッシュ有効なら即return（コストゼロ）
  } catch (err) {
    console.error("[auto-dev] 情報収集エラー:", err instanceof Error ? err.message : err);
  }

  // トレンド分析（12時間おき）— Xのバズ投稿からアイデアを自動生成
  const lastTrend = state.lastTrendAnalysisAt ? new Date(state.lastTrendAnalysisAt) : null;
  const hoursSinceTrend = lastTrend ? (now.getTime() - lastTrend.getTime()) / (1000 * 60 * 60) : Infinity;
  if (hoursSinceTrend >= 12) {
    console.log("[auto-dev] トレンド分析実行（12時間経過）");
    try {
      const addedCount = await runTrendAnalysis();
      state.lastTrendAnalysisAt = new Date().toISOString();
      if (addedCount > 0) {
        console.log(`[auto-dev] トレンドから${addedCount}件のアイデアを自動追加`);
      }
    } catch (err) {
      console.error("[auto-dev] トレンド分析エラー:", err instanceof Error ? err.message : err);
    }
  }

  // 新しいアイデアをスキャンして並行プロジェクトを増やす
  if (state.activeProjects.length < MAX_PARALLEL_PROJECTS) {
    const ideas = scanIdeasFromFile();
    const newIdeas = ideas.filter((i) => !state.processedIdeas.includes(i.id));

    for (const idea of newIdeas) {
      if (state.activeProjects.length >= MAX_PARALLEL_PROJECTS) break;

      state.processedIdeas.push(idea.id);
      const projectId = createProjectFromIdea(idea);
      if (projectId) {
        state.activeProjects.push({
          projectId,
          currentPhase: "problem-discovery",
          validationPosts: [],
          loopCount: 0,
          phaseLogs: [],
        });
      }
    }
  }

  if (state.activeProjects.length === 0) {
    console.log("[auto-dev] アクティブプロジェクトなし。次のサイクルを待機...");
    saveState(state);
    return;
  }

  // 各プロジェクトを1つずつ進める（トークン節約: 1サイクルで1プロジェクト1フェーズ）
  // --project 指定時はそのプロジェクトを優先処理
  // ブースト時間帯 or 積極モードなら2プロジェクトまで進める
  const projectsToProcess = (boost || aggressive) ? 2 : 1;
  let toProcess: ProjectState[];
  if (targetProjectId) {
    const target = state.activeProjects.find((p) => p.projectId === targetProjectId);
    toProcess = target ? [target] : state.activeProjects.slice(0, 1);
  } else {
    toProcess = state.activeProjects.slice(0, projectsToProcess);
  }

  for (const ps of toProcess) {
    const projects = readProjects();
    const project = projects.find((p) => p.id === ps.projectId);

    if (!project) {
      state.activeProjects = state.activeProjects.filter((p) => p.projectId !== ps.projectId);
      continue;
    }

    const currentPhaseId = project.currentPhase;
    ps.currentPhase = currentPhaseId;

    // ━━━ 需要検証ガード: X投稿なしでbuild以降に進むことを禁止 ━━━
    const POST_BUILD_PHASES = ["build", "launch-measure"];
    if (POST_BUILD_PHASES.includes(currentPhaseId) && ps.validationPosts.length === 0) {
      console.log(`[auto-dev] ⛔ "${project.name}" — 需要検証の投稿が0件のためbuildに進めません`);
      console.log(`[auto-dev]    X投稿で需要が証明されるまでsolution-validationに戻します`);
      // solution-validationに戻す
      const fallbackRes = await callApiAsync(`/api/projects/${ps.projectId}/phase`, "PUT", {
        validationResult: "fail",
        advance: true,
      }) as { ok?: boolean; currentPhase?: string } | null;
      if (fallbackRes?.currentPhase) {
        ps.currentPhase = fallbackRes.currentPhase;
      } else {
        ps.currentPhase = "solution-validation";
      }
      ps.pendingValidation = true;
      updateLiveStatus(state, project.id, {
        action: "需要検証が未完了のためbuildを保留",
        reason: "X投稿による需要検証（最低4投稿）が完了していない。投稿時間帯に自動投稿します",
        nextEvent: "投稿時間帯（平日20〜23時/土日13〜16時）になったら自動でモックアップ生成→X投稿します",
        updatedAt: new Date().toISOString(),
      });
      continue;
    }

    // 自動対象外 → 完了（ユーザー参入待ち）
    if (!AUTO_PHASES.includes(currentPhaseId)) {
      console.log(`[auto-dev] "${project.name}" — 自動フェーズ完了！実装待ち`);
      // スキルログのサマリーを通知に含める
      const skillSummary = ps.phaseLogs
        .map((log) => `  ${log.phaseId}: ${log.usedSkills.map((s) => `${s.name}(${s.score})`).join(", ")} [${log.result}]`)
        .join("\n");
      notifyWorkflowResult(
        `需要検証パス！ "${project.name}" が実装待ちです\n\nスキル使用ログ:\n${skillSummary}`,
        "success",
        0
      );
      state.activeProjects = state.activeProjects.filter((p) => p.projectId !== ps.projectId);
      continue;
    }

    // 検証フェーズの特別処理（problem-validation, solution-validation）
    if (VALIDATION_PHASES.includes(currentPhaseId)) {
      // 投稿数が足りなければ追加投稿
      if (ps.validationPosts.length < VALIDATION_POST_COUNT) {
        // ライブステータス: 投稿時間帯チェック
        if (!isOptimalPostTime()) {
          const now = new Date();
          const jstHour = (now.getUTCHours() + 9) % 24;
          const dayOfWeek = now.getUTCDay();
          const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
          const targetTime = isWeekend ? "13:00〜16:00" : "20:00〜23:00";
          updateLiveStatus(state, project.id, {
            action: "投稿時間帯を待機中",
            reason: `バズの鉄則: ${isWeekend ? "土日" : "平日"}${targetTime}（JST）が最適。現在${jstHour}時`,
            nextEvent: `${targetTime}になったら自動投稿します（残り${VALIDATION_POST_COUNT - ps.validationPosts.length}投稿）`,
            updatedAt: new Date().toISOString(),
          });
        } else {
          updateLiveStatus(state, project.id, {
            action: "需要検証の投稿を準備中",
            reason: `モックアップ画像4枚 + バズ戦略（Cialdini 6原則）で投稿生成中`,
            nextEvent: `${VALIDATION_POST_COUNT - ps.validationPosts.length}投稿残り → 全て完了後にメトリクス判定`,
            updatedAt: new Date().toISOString(),
          });
        }
        await postValidation(project, ps);
        continue;
      }

      // ライブステータス: 判定中
      updateLiveStatus(state, project.id, {
        action: "需要検証の結果を収集中",
        reason: `${ps.validationPosts.length}投稿完了。メトリクス（いいね・リプ・インプレッション）を集計中`,
        nextEvent: `基準（${DEMAND_CRITERIA.minLikes}いいね or 意味あるリプ${DEMAND_CRITERIA.minMeaningfulReplies}件）を満たせばpass`,
        updatedAt: new Date().toISOString(),
      });

      // 判定
      const verdict = await evaluateDemand(ps);
      console.log(`[auto-dev] "${project.name}" 需要検証: ${verdict}`);

      if (verdict === "pending") {
        continue; // まだ投稿数不足
      } else if (verdict === "pass") {
        const passRes = await callApiAsync(`/api/projects/${ps.projectId}/phase`, "PUT", {
          validationResult: "pass",
          notes: `需要検証パス: likes=${ps.validationPosts.reduce((s, p) => s + p.likes, 0)}, posts=${ps.validationPosts.length}`,
          allDone: true,
        }) as { ok?: boolean; currentPhase?: string } | null;
        if (!passRes?.ok) {
          console.log(`[auto-dev] phase API失敗(pass): ${JSON.stringify(passRes)}`);
        }
        if (passRes?.currentPhase) {
          ps.currentPhase = passRes.currentPhase;
        }
        ps.validationPosts = []; // 次の検証フェーズ用にリセット
      } else {
        ps.loopCount++;
        if (ps.loopCount >= 3) {
          console.log(`[auto-dev] "${project.name}" — 3回失敗。断念して次へ`);
          state.activeProjects = state.activeProjects.filter((p) => p.projectId !== ps.projectId);
        } else {
          console.log(`[auto-dev] "${project.name}" — fail（${ps.loopCount}回目）。角度を変えてproblem-discoveryへ`);
          ps.validationPosts = []; // 投稿履歴リセット
          const failRes = await callApiAsync(`/api/projects/${ps.projectId}/phase`, "PUT", {
            validationResult: "fail",
            advance: true,
          }) as { ok?: boolean; currentPhase?: string } | null;
          if (!failRes?.ok) {
            console.log(`[auto-dev] phase API失敗(fail): ${JSON.stringify(failRes)}`);
          }
          if (failRes?.currentPhase) {
            ps.currentPhase = failRes.currentPhase;
          }
        }
      }
      continue;
    }

    // 通常フェーズの実行
    const phaseResult = await executePhase(project, ps, state);
    if (!phaseResult) {
      console.log(`[auto-dev] "${project.name}" フェーズ実行失敗。次のサイクルでリトライ`);
    } else if (typeof phaseResult === "string") {
      // API応答の新しいフェーズIDでstate同期
      ps.currentPhase = phaseResult;
    }
  }

  saveState(state);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 起動・CLI
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function parseArgs(): { projectId?: string; once?: boolean } {
  const args = process.argv.slice(2);
  const result: { projectId?: string; once?: boolean } = {};
  for (const arg of args) {
    if (arg.startsWith("--project=")) result.projectId = arg.replace("--project=", "");
    if (arg === "--once") result.once = true;
  }
  return result;
}

/** 既存プロジェクトを自動開発にアサイン */
async function runExistingProject(projectId: string, once: boolean) {
  const projects = readProjects();
  const project = projects.find((p) => p.id === projectId);

  if (!project) {
    console.error(`[auto-dev] プロジェクト "${projectId}" が見つかりません`);
    console.log("\n利用可能なプロジェクト:");
    for (const p of projects) {
      console.log(`  ${p.id}  — ${p.name} (${p.currentPhase})`);
    }
    process.exit(1);
  }

  console.log("╔══════════════════════════════════════════════════╗");
  console.log("║   GhostFlow Auto-Dev v3 — スキル駆動           ║");
  console.log("╚══════════════════════════════════════════════════╝");
  console.log(`[auto-dev] プロジェクト: ${project.name}`);
  console.log(`[auto-dev] 現在のフェーズ: ${project.currentPhase}`);
  console.log(`[auto-dev] モード: ${once ? "1回実行" : "デーモン（需要検証完了まで）"}`);

  // 状態にプロジェクトを追加（重複防止）
  const state = loadState();
  if (!state.activeProjects.find((p) => p.projectId === projectId)) {
    state.activeProjects.push({
      projectId,
      currentPhase: project.currentPhase,
      validationPosts: [],
      loopCount: 0,
      phaseLogs: [],
    });
    saveState(state);
  }

  if (once) {
    await cycle(projectId);
    console.log("[auto-dev] 1サイクル完了。終了します。");
    process.exit(0);
  } else {
    let running = true;
    while (running) {
      await cycle(projectId);
      const currentState = loadState();
      const stillActive = currentState.activeProjects.find((p) => p.projectId === projectId);
      if (!stillActive) {
        console.log("[auto-dev] プロジェクトの自動フェーズ完了。終了します。");
        running = false;
      } else {
        const interval = isBoostHour() ? TOKEN_BUDGET.boostCycleInterval : TOKEN_BUDGET.normalCycleInterval;
        console.log(`[auto-dev] 次のサイクルまで${interval}分待機...`);
        await new Promise((r) => setTimeout(r, interval * 60 * 1000));
      }
    }
    process.exit(0);
  }
}

async function start() {
  const { projectId, once } = parseArgs();

  if (projectId) {
    await runExistingProject(projectId, !!once);
    return;
  }

  console.log("╔══════════════════════════════════════════════════╗");
  console.log("║   GhostFlow Auto-Dev v3.0 — スキル駆動          ║");
  console.log("║   スキル自動適用 | バイリンガル | 週間予算管理    ║");
  console.log("╚══════════════════════════════════════════════════╝");
  console.log(`[auto-dev] フェーズ: ${AUTO_PHASES.join(" → ")}`);
  console.log(`[auto-dev] 通常: ${TOKEN_BUDGET.normalCycleInterval}分間隔 | ブースト: ${TOKEN_BUDGET.boostCycleInterval}分間隔`);
  console.log(`[auto-dev] ブースト時間帯: ${TOKEN_BUDGET.boostHours.start}:00〜${TOKEN_BUDGET.boostHours.end}:00 (JST)`);
  console.log(`[auto-dev] 週間予算: ${TOKEN_BUDGET.weeklyLimit}サイクル`);
  console.log(`[auto-dev] 並行プロジェクト上限: ${MAX_PARALLEL_PROJECTS}`);
  console.log(`[auto-dev] 既存プロジェクト: npm run auto-dev -- --project=ID`);

  // メインループ
  while (true) {
    await cycle();
    const interval = isBoostHour() ? TOKEN_BUDGET.boostCycleInterval : TOKEN_BUDGET.normalCycleInterval;

    // 積極モードならさらに短縮
    const state = loadState();
    const actualInterval = shouldRunAggressively(state) ? Math.floor(interval * 0.7) : interval;

    console.log(`[auto-dev] 次のサイクルまで${actualInterval}分待機...`);
    await new Promise((r) => setTimeout(r, actualInterval * 60 * 1000));
  }
}

start();
