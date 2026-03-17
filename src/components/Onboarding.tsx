"use client";

import { useState } from "react";
import type { Lang } from "@/lib/i18n";

interface Step {
  title: { ja: string; en: string };
  body: { ja: string; en: string };
  visual: string; // ASCII art / emoji visual
}

const STEPS: Step[] = [
  {
    title: {
      ja: "GhostFlow へようこそ",
      en: "Welcome to GhostFlow",
    },
    body: {
      ja: "GhostFlow は、非エンジニアでもアプリが作れる AI 開発プラットフォームです。\n\n2つのモードがあります：\n\n  1. アプリ開発 — テンプレートを選ぶだけ\n  2. タスク自動化 — ワークフローを組む",
      en: "GhostFlow is an AI development platform where anyone can build apps.\n\nTwo modes:\n\n  1. App Development — just pick a template\n  2. Task Automation — build a workflow",
    },
    visual: "[ App Dev ]  +  [ Automation ]",
  },
  {
    title: {
      ja: "アプリ開発モード",
      en: "App Development Mode",
    },
    body: {
      ja: "テンプレートを選んで、ガイドに沿って進めるだけ。\n\n  1. テンプレートを選ぶ（SaaS / LP / Chrome拡張 / チャットボット）\n  2. 各フェーズのプロンプトをコピーして Claude Code に貼る\n  3. チェックリストを消化したら次のフェーズへ\n  4. 6フェーズでアプリ完成！\n\nプログラミングの知識は不要です。",
      en: "Pick a template and follow the guide.\n\n  1. Choose a template (SaaS / LP / Chrome Extension / Chatbot)\n  2. Copy prompts and paste into Claude Code\n  3. Complete the checklist, move to next phase\n  4. 6 phases and your app is done!\n\nNo coding knowledge needed.",
    },
    visual: "要件定義 → 設計 → UI → 実装 → テスト → デプロイ",
  },
  {
    title: {
      ja: "タスク自動化モード",
      en: "Task Automation Mode",
    },
    body: {
      ja: "ワークフローを組んで、AIが自動でタスクを実行します。\n\n  1. ステップを追加してプロンプトを書く\n  2. {{prev}} で前のステップの結果を受け渡し\n  3. 「▶ 実行」で全ステップを自動実行\n  4. スケジュール設定で定期実行も可能\n\nAI / HTTP / Code / Condition の4タイプで\nトークンを節約しながら自動化できます。",
      en: "Build a workflow and let AI execute tasks automatically.\n\n  1. Add steps and write prompts\n  2. Use {{prev}} to pass results between steps\n  3. Hit \"▶ run\" to auto-execute all steps\n  4. Schedule for periodic execution\n\n4 node types (AI / HTTP / Code / Condition)\nto automate while saving tokens.",
    },
    visual: "[ Step 1 ] → [ Step 2 ] → [ Step 3 ] → Done!",
  },
  {
    title: {
      ja: "さあ、始めましょう",
      en: "Let's get started",
    },
    body: {
      ja: "「+ 新規作成」ボタンから始められます。\n\nまずはアプリ開発を試してみましょう！\nテンプレートを選ぶだけで、\nAIがあなたの代わりにアプリを作ってくれます。",
      en: "Start from the \"+ New\" button.\n\nTry app development first!\nJust pick a template and\nAI will build your app for you.",
    },
    visual: "[ + 新規作成 ] → 選ぶだけ → 完成",
  },
];

export function Onboarding({
  lang,
  onFinish,
}: {
  lang: Lang;
  onFinish: () => void;
}) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 bg-bg z-[100] flex items-center justify-center">
      <div className="max-w-lg w-full mx-4">
        {/* Progress dots */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`w-2 h-2 rounded-full transition-colors ${
                i === step ? "bg-cyber" : i < step ? "bg-success" : "bg-border"
              }`}
            />
          ))}
        </div>

        {/* Card */}
        <div key={step} className="animate-slide-up">
          {/* Visual */}
          <div className="text-center mb-6">
            <div className="inline-block px-4 py-2 border border-border text-text-dim text-[0.8rem]">
              {current.visual}
            </div>
          </div>

          {/* Title */}
          <h1 className="text-text text-[1.1rem] text-center mb-4">
            {current.title[lang]}
          </h1>

          {/* Body */}
          <pre className="text-text-dim text-[0.85rem] leading-relaxed whitespace-pre-wrap text-center mb-8 font-[inherit]">
            {current.body[lang]}
          </pre>
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-between">
          <button
            onClick={onFinish}
            className="text-text-dim hover:text-text transition-colors text-[0.85rem]"
          >
            {lang === "ja" ? "スキップ" : "Skip"}
          </button>

          <div className="flex gap-3">
            {step > 0 && (
              <button
                onClick={() => setStep(step - 1)}
                className="px-4 py-2 border border-border text-text-dim hover:text-text transition-colors text-[0.85rem]"
              >
                {lang === "ja" ? "← 戻る" : "← Back"}
              </button>
            )}
            <button
              onClick={() => {
                if (isLast) {
                  onFinish();
                } else {
                  setStep(step + 1);
                }
              }}
              className={`px-5 py-2 text-[0.85rem] transition-colors ${
                isLast
                  ? "bg-cyber text-bg hover:opacity-90"
                  : "border border-cyber text-cyber hover:bg-cyber hover:text-bg"
              }`}
            >
              {isLast
                ? lang === "ja"
                  ? "始める"
                  : "Get Started"
                : lang === "ja"
                ? "次へ →"
                : "Next →"}
            </button>
          </div>
        </div>

        {/* Step counter */}
        <div className="text-center mt-6 text-text-dim text-[0.75rem]">
          {step + 1} / {STEPS.length}
        </div>
      </div>
    </div>
  );
}
