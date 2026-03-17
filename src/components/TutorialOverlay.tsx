"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useTutorialStore, TUTORIAL_STEPS } from "@/store/tutorial-store";
import type { Lang } from "@/lib/i18n";

export function TutorialOverlay({ lang }: { lang: Lang }) {
  const { active, step, next, finish } = useTutorialStore();
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const observerRef = useRef<MutationObserver | null>(null);

  const currentStep = active ? TUTORIAL_STEPS[step] : null;

  // ターゲット要素を見つけてRectを更新
  const findTarget = useCallback(() => {
    if (!currentStep || currentStep.type === "fullscreen" || !currentStep.target) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector(`[data-tutorial="${currentStep.target}"]`);
    if (el) {
      setTargetRect(el.getBoundingClientRect());
      // ポーリング停止
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    } else {
      setTargetRect(null);
    }
  }, [currentStep]);

  // ステップ変更時にターゲットを探す
  useEffect(() => {
    if (!active || !currentStep) return;

    // 前回のポーリングをクリア
    if (pollRef.current) clearInterval(pollRef.current);
    setTargetRect(null);

    if (currentStep.type === "spotlight" && currentStep.target) {
      // 要素が見つかるまでポーリング（ページ遷移待ち）
      findTarget();
      pollRef.current = setInterval(findTarget, 200);

      // リサイズ・スクロール対応
      const handleReposition = () => findTarget();
      window.addEventListener("resize", handleReposition);
      window.addEventListener("scroll", handleReposition, true);

      return () => {
        if (pollRef.current) clearInterval(pollRef.current);
        window.removeEventListener("resize", handleReposition);
        window.removeEventListener("scroll", handleReposition, true);
      };
    }
  }, [active, step, currentStep, findTarget]);

  // input タイプのステップ: 入力値を監視（「次へ」ボタン有効化用）
  const [inputReady, setInputReady] = useState(false);
  useEffect(() => {
    if (!active || !currentStep || currentStep.advance !== "input" || !currentStep.target) {
      setInputReady(false);
      return;
    }

    const wrapper = document.querySelector(`[data-tutorial="${currentStep.target}"]`);
    if (!wrapper) return;

    // input要素を探す（直接inputか、内部のinputか）
    const el = (wrapper.tagName === "INPUT" ? wrapper : wrapper.querySelector("input")) as HTMLInputElement | null;
    if (!el) return;

    // 初期値チェック
    setInputReady(el.value.length >= 2);

    const handler = () => {
      setInputReady(el.value.length >= 2);
    };
    el.addEventListener("input", handler);
    return () => el.removeEventListener("input", handler);
  }, [active, step, currentStep, targetRect]);

  // click タイプのステップ: ターゲットのクリックを監視
  useEffect(() => {
    if (!active || !currentStep || currentStep.advance !== "click" || !currentStep.target) return;

    const el = document.querySelector(`[data-tutorial="${currentStep.target}"]`);
    if (!el) return;

    const handler = () => {
      // 少し遅延させてクリックのイベントが先に処理されるようにする
      setTimeout(() => next(), 100);
    };
    el.addEventListener("click", handler);
    return () => el.removeEventListener("click", handler);
  }, [active, step, currentStep, next, targetRect]);

  // DOM変更の監視（モーダルが開いた時など）
  useEffect(() => {
    if (!active) return;

    observerRef.current = new MutationObserver(() => {
      if (currentStep?.type === "spotlight" && currentStep.target) {
        findTarget();
      }
    });

    observerRef.current.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => observerRef.current?.disconnect();
  }, [active, currentStep, findTarget]);

  if (!active || !currentStep) return null;

  // ── フルスクリーン型 ──
  if (currentStep.type === "fullscreen") {
    const isWelcome = currentStep.id === "welcome";
    const isComplete = currentStep.id === "complete";

    return (
      <div className="fixed inset-0 bg-bg z-[200] flex items-center justify-center">
        <div className="max-w-md w-full mx-4 animate-slide-up text-center">
          <h1 className="text-text text-[1.2rem] mb-4">
            {currentStep.title[lang]}
          </h1>
          <pre className="text-text-dim text-[0.85rem] leading-relaxed whitespace-pre-wrap mb-8 font-[inherit]">
            {currentStep.body[lang]}
          </pre>
          <div className="flex items-center justify-center gap-3">
            {isWelcome && (
              <button
                onClick={finish}
                className="px-4 py-2 border border-border text-text-dim hover:text-text transition-colors text-[0.85rem]"
              >
                {lang === "ja" ? "スキップ" : "Skip"}
              </button>
            )}
            <button
              onClick={() => {
                if (isComplete) {
                  finish();
                } else {
                  next();
                }
              }}
              className="px-6 py-2 bg-cyber text-bg hover:opacity-90 transition-opacity text-[0.85rem]"
            >
              {isWelcome
                ? lang === "ja" ? "チュートリアルを始める" : "Start Tutorial"
                : isComplete
                ? lang === "ja" ? "閉じる" : "Close"
                : lang === "ja" ? "次へ" : "Next"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── スポットライト型 ──
  if (!targetRect) {
    // ターゲット未発見 → ローディング
    return (
      <div className="fixed inset-0 bg-black/60 z-[200] flex items-center justify-center">
        <div className="text-text-dim text-[0.85rem]">
          {lang === "ja" ? "読み込み中..." : "Loading..."}
        </div>
      </div>
    );
  }

  const pad = 6;
  const top = targetRect.top - pad;
  const left = targetRect.left - pad;
  const right = targetRect.right + pad;
  const bottom = targetRect.bottom + pad;

  // clip-path で穴をあける（穴の部分だけクリック可能）
  const clipPath = `polygon(
    0% 0%, 0% 100%,
    ${left}px 100%, ${left}px ${top}px,
    ${right}px ${top}px, ${right}px ${bottom}px,
    ${left}px ${bottom}px, ${left}px 100%,
    100% 100%, 100% 0%
  )`;

  // ツールチップの位置計算
  const pos = currentStep.position || "bottom";
  let tooltipStyle: React.CSSProperties = { position: "fixed", zIndex: 202 };

  if (pos === "bottom") {
    tooltipStyle.top = bottom + 12;
    tooltipStyle.left = left;
  } else if (pos === "top") {
    tooltipStyle.bottom = window.innerHeight - top + 12;
    tooltipStyle.left = left;
  } else if (pos === "right") {
    tooltipStyle.top = top;
    tooltipStyle.left = right + 12;
  } else if (pos === "left") {
    tooltipStyle.top = top;
    tooltipStyle.right = window.innerWidth - left + 12;
  }

  return (
    <>
      {/* 暗いオーバーレイ（穴あき） */}
      <div
        className="fixed inset-0 z-[200] bg-black/75 transition-all duration-300"
        style={{ clipPath }}
      />

      {/* スポットライト枠 */}
      <div
        className="fixed z-[201] border-2 border-cyber rounded-sm pointer-events-none animate-pulse-border"
        style={{
          top: top,
          left: left,
          width: right - left,
          height: bottom - top,
        }}
      />

      {/* ツールチップ */}
      <div
        className="fixed z-[202] bg-surface border border-cyber p-4 max-w-xs animate-slide-up"
        style={tooltipStyle}
      >
        <h3 className="text-cyber text-[0.85rem] mb-1">
          {currentStep.title[lang]}
        </h3>
        <pre className="text-text-dim text-[0.8rem] leading-relaxed whitespace-pre-wrap font-[inherit] mb-3">
          {currentStep.body[lang]}
        </pre>
        {/* input ステップ: 入力後に「次へ」ボタンで進む */}
        {currentStep.advance === "input" && (
          <button
            onClick={next}
            disabled={!inputReady}
            className={`w-full mb-3 py-1.5 text-[0.8rem] border transition-colors ${
              inputReady
                ? "border-cyber text-cyber hover:bg-cyber hover:text-bg"
                : "border-border text-text-dim opacity-40 cursor-not-allowed"
            }`}
          >
            {lang === "ja" ? "入力できたら次へ →" : "Next →"}
          </button>
        )}

        <div className="flex items-center justify-between">
          <span className="text-text-dim text-[0.7rem]">
            {step} / {TUTORIAL_STEPS.length - 2}
          </span>
          <button
            onClick={finish}
            className="text-text-dim hover:text-text text-[0.75rem] transition-colors"
          >
            {lang === "ja" ? "スキップ" : "Skip"}
          </button>
        </div>
      </div>
    </>
  );
}
