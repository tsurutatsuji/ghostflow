import { create } from "zustand";

export interface TutorialStep {
  id: string;
  type: "fullscreen" | "spotlight";
  target?: string;
  title: { ja: string; en: string };
  body: { ja: string; en: string };
  position?: "top" | "bottom" | "left" | "right";
  advance?: "click" | "input";
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "welcome",
    type: "fullscreen",
    title: { ja: "GhostFlow へようこそ", en: "Welcome to GhostFlow" },
    body: {
      ja: "実際に操作しながら使い方を学びましょう！\nアプリ開発の流れを体験できます。",
      en: "Learn by doing!\nExperience the app development flow.",
    },
  },
  {
    id: "click-new",
    type: "spotlight",
    target: "create-new-btn",
    title: { ja: "新規作成", en: "Create New" },
    body: { ja: "「+ 新規作成」を押してみましょう", en: "Click \"+ New\" to start" },
    position: "bottom",
    advance: "click",
  },
  {
    id: "click-app",
    type: "spotlight",
    target: "create-app-btn",
    title: { ja: "アプリを開発する", en: "Build an App" },
    body: { ja: "「アプリを開発する」を選びましょう", en: "Choose \"Build an App\"" },
    position: "right",
    advance: "click",
  },
  {
    id: "select-template",
    type: "spotlight",
    target: "template-card-0",
    title: { ja: "テンプレートを選ぶ", en: "Pick a Template" },
    body: { ja: "好きなテンプレートをクリックしてください", en: "Click any template you like" },
    position: "bottom",
    advance: "click",
  },
  {
    id: "fill-name",
    type: "spotlight",
    target: "project-name-input",
    title: { ja: "プロジェクト名", en: "Project Name" },
    body: { ja: "プロジェクト名を入力してください\n保存先は自動で設定されます", en: "Type a project name\nThe save location is auto-configured" },
    position: "bottom",
    advance: "input",
  },
  {
    id: "create-project",
    type: "spotlight",
    target: "create-project-btn",
    title: { ja: "プロジェクト作成", en: "Create Project" },
    body: {
      ja: "作成ボタンを押しましょう！\n（チュートリアル中はCLIは起動しません）",
      en: "Click create!\n(CLI won't launch during tutorial)",
    },
    position: "top",
    advance: "click",
  },
  {
    id: "copy-prompt",
    type: "spotlight",
    target: "copy-prompt-btn-0",
    title: { ja: "プロンプトをコピー", en: "Copy Prompt" },
    body: {
      ja: "このボタンでプロンプトをコピーして\nClaude Code に貼り付けます",
      en: "Copy this prompt and paste it\ninto Claude Code",
    },
    position: "left",
    advance: "click",
  },
  {
    id: "check-item",
    type: "spotlight",
    target: "checklist-item-0",
    title: { ja: "チェックリスト", en: "Checklist" },
    body: { ja: "完了したらチェックを入れます", en: "Check off completed items" },
    position: "right",
    advance: "click",
  },
  {
    id: "next-phase",
    type: "spotlight",
    target: "next-phase-btn",
    title: { ja: "次のフェーズへ", en: "Next Phase" },
    body: {
      ja: "チェックが終わったら次のフェーズへ進みます",
      en: "Advance to the next phase when ready",
    },
    position: "top",
    advance: "click",
  },
  {
    id: "complete",
    type: "fullscreen",
    title: { ja: "チュートリアル完了！", en: "Tutorial Complete!" },
    body: {
      ja: "これでGhostFlowの使い方は分かりましたね！\n\n実際にアプリを作ってみましょう。\n「+ 新規作成」→「アプリを開発する」から始められます。",
      en: "Now you know how to use GhostFlow!\n\nTry building a real app.\nStart from \"+ New\" → \"Build an App\".",
    },
  },
];

interface TutorialState {
  active: boolean;
  step: number;
  demoProjectId: string | null;
  start: () => void;
  next: () => void;
  finish: () => void;
  setDemoProjectId: (id: string) => void;
}

export const useTutorialStore = create<TutorialState>((set) => ({
  active: false,
  step: 0,
  demoProjectId: null,

  start: () => set({ active: true, step: 0 }),

  next: () =>
    set((state) => {
      const nextStep = state.step + 1;
      if (nextStep >= TUTORIAL_STEPS.length) {
        localStorage.setItem("ghostflow-onboarded", "1");
        return { active: false, step: 0, demoProjectId: null };
      }
      return { step: nextStep };
    }),

  finish: () => {
    localStorage.setItem("ghostflow-onboarded", "1");
    set({ active: false, step: 0, demoProjectId: null });
  },

  setDemoProjectId: (id: string) => set({ demoProjectId: id }),
}));
