/** 新6フェーズ */
export type NewPhaseId =
  | "problem-discovery"
  | "problem-validation"
  | "solution-design"
  | "solution-validation"
  | "build"
  | "launch-measure";

/** 旧8フェーズ（後方互換） */
export type LegacyPhaseId =
  | "research"
  | "requirements"
  | "design"
  | "demand-validation"
  | "ui"
  | "implementation"
  | "testing"
  | "deployment";

/** 標準フェーズID（新旧両対応） */
export type StandardPhaseId = NewPhaseId | LegacyPhaseId;

/** カスタムフェーズも受け入れる */
export type PhaseId = StandardPhaseId | (string & {});

export type PhaseStatus = "locked" | "active" | "completed";

export interface Phase {
  id: PhaseId;
  name: { ja: string; en: string };
  description: { ja: string; en: string };
  status: PhaseStatus;
  prompts: { description: string; prompt: string }[];
  checklist: { text: { ja: string; en: string }; reason?: { ja: string; en?: string }; done: boolean }[];
  claudeMdSection: string;
  /** 出典・理論（例: "Eric Ries 'The Lean Startup'"） */
  methodology?: string;
  /** 出典URL */
  methodologyUrl?: string;
  /** なぜこの手順か（理論的根拠） */
  methodologyReason?: string;
  notes?: string;
  completedAt?: string;
  /** 検証失敗時に戻るフェーズ（ループ構造） */
  loopBackTo?: PhaseId;
  /** 検証結果（demand-validation用） */
  validationResult?: "pass" | "fail" | "pending";
  /** このフェーズに紐づくスキルID */
  skillIds?: string[];
  /** セーブポイント: 中断時の進捗状態 */
  checkpoint?: {
    savedAt: string;
    summary: string;
    artifacts?: string[];  // 生成物のパス
  };
}

export interface Project {
  id: string;
  name: string;
  description: string;
  templateId?: string;
  projectDir: string;
  phases: Phase[];
  currentPhase: PhaseId;
  techStack?: string;
  createdAt: string;
  updatedAt?: string;
  /** ターゲットユーザー */
  targetUser?: string;
  /** ユーザーの痛み・課題 */
  painPoints?: string[];
  /** 競合との差別化ポイント */
  differentiation?: string;
  /** やらないことリスト */
  doNotList?: string[];
  /** 設計方針 */
  designPrinciples?: string[];
}

export interface ProjectTemplate {
  id: string;
  name: { ja: string; en: string };
  description: { ja: string; en: string };
  category: string;
  techStack: string;
  icon: string;
  phases: Phase[];
}
