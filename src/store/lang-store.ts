import { create } from "zustand";
import type { Lang } from "@/lib/i18n";

interface LangState {
  lang: Lang;
  toggle: () => void;
}

export const useLangStore = create<LangState>((set) => ({
  lang: "ja",
  toggle: () => set((s) => ({ lang: s.lang === "ja" ? "en" : "ja" })),
}));
