"use client";

import { useState } from "react";

interface CronPickerProps {
  value: string;
  onChange: (cron: string) => void;
  lang: "ja" | "en";
}

const PRESETS: { label: { ja: string; en: string }; cron: string }[] = [
  { label: { ja: "毎時", en: "Every hour" }, cron: "0 * * * *" },
  { label: { ja: "毎日 9:00", en: "Daily 9:00" }, cron: "0 9 * * *" },
  { label: { ja: "毎日 21:00", en: "Daily 21:00" }, cron: "0 21 * * *" },
  { label: { ja: "6時間おき", en: "Every 6 hours" }, cron: "0 */6 * * *" },
  { label: { ja: "平日 9:00", en: "Weekdays 9:00" }, cron: "0 9 * * 1-5" },
  { label: { ja: "毎週月曜 9:00", en: "Monday 9:00" }, cron: "0 9 * * 1" },
];

export default function CronPicker({ value, onChange, lang }: CronPickerProps) {
  const [custom, setCustom] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.cron}
            onClick={() => {
              onChange(p.cron);
              setCustom(false);
            }}
            className={`px-3 py-1.5 border text-[0.8rem] transition-colors ${
              value === p.cron && !custom
                ? "border-cyber text-cyber"
                : "border-border text-text-dim hover:text-text"
            }`}
          >
            {p.label[lang]}
          </button>
        ))}
        <button
          onClick={() => setCustom(true)}
          className={`px-3 py-1.5 border text-[0.8rem] transition-colors ${
            custom
              ? "border-cyber text-cyber"
              : "border-border text-text-dim hover:text-text"
          }`}
        >
          {lang === "ja" ? "カスタム" : "Custom"}
        </button>
      </div>

      {custom && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0 9 * * *"
          className="w-full bg-surface border border-border px-3 py-2 text-text text-[0.85rem] placeholder:text-text-dim focus:outline-none focus:border-cyber"
        />
      )}

      {value && (
        <div className="text-text-dim text-[0.8rem]">
          cron: <span className="text-cyber">{value}</span>
        </div>
      )}
    </div>
  );
}
