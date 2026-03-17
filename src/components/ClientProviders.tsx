"use client";

import { useLangStore } from "@/store/lang-store";
import { TutorialOverlay } from "./TutorialOverlay";

export function ClientProviders({ children }: { children: React.ReactNode }) {
  const { lang } = useLangStore();

  return (
    <>
      {children}
      <TutorialOverlay lang={lang} />
    </>
  );
}
