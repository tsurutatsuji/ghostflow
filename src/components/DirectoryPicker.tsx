"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";

interface BrowseResult {
  current: string;
  parent: string | null;
  dirs: string[];
  error?: string;
}

export function DirectoryPicker({
  lang,
  value,
  onChange,
  onClose,
}: {
  lang: Lang;
  value: string;
  onChange: (path: string) => void;
  onClose: () => void;
}) {
  const ja = lang === "ja";
  const [browsePath, setBrowsePath] = useState(value || "");
  const [result, setResult] = useState<BrowseResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const browse = async (path?: string) => {
    setLoading(true);
    try {
      const url = path
        ? `/api/browse-dirs?path=${encodeURIComponent(path)}`
        : "/api/browse-dirs";
      const res = await fetch(url);
      const data = await res.json();
      setResult(data);
      setBrowsePath(data.current || "");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    browse(value || undefined);
  }, []);

  const handleSelect = () => {
    const finalPath = newFolderName
      ? `${browsePath}\\${newFolderName}`
      : browsePath;
    onChange(finalPath);
    onClose();
  };

  const handleNavigate = (dir: string) => {
    const newPath = `${browsePath}\\${dir}`;
    browse(newPath);
    setNewFolderName("");
  };

  // Windows ドライブ一覧
  const drives = ["C:", "D:", "E:", "F:"];

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[100]" onClick={onClose}>
      <div
        className="bg-surface border border-border max-w-lg w-full mx-4 max-h-[70vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h3 className="text-text text-[0.9rem]">
            {ja ? "フォルダを選択" : "Select Folder"}
          </h3>
          <button onClick={onClose} className="text-text-dim hover:text-text text-lg">x</button>
        </div>

        {/* 現在のパス */}
        <div className="px-4 py-2 border-b border-border">
          <div className="text-text-dim text-[0.75rem] mb-1">
            {ja ? "現在のパス" : "Current path"}
          </div>
          <div className="text-text text-[0.8rem] font-mono break-all">
            {browsePath || "..."}
          </div>
        </div>

        {/* ドライブ選択 */}
        <div className="px-4 py-2 border-b border-border flex gap-2">
          {drives.map((d) => (
            <button
              key={d}
              onClick={() => browse(`${d}\\`)}
              className={`px-2 py-1 text-[0.75rem] border transition-colors ${
                browsePath.startsWith(d)
                  ? "border-cyber text-cyber"
                  : "border-border text-text-dim hover:text-text"
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        {/* ディレクトリ一覧 */}
        <div className="flex-1 overflow-y-auto px-4 py-2 min-h-[200px]">
          {loading ? (
            <div className="text-text-dim text-[0.8rem] py-4 text-center">
              {ja ? "読み込み中..." : "Loading..."}
            </div>
          ) : result?.error ? (
            <div className="text-error text-[0.8rem] py-4 text-center">
              {result.error}
            </div>
          ) : (
            <>
              {/* 親ディレクトリ */}
              {result?.parent && (
                <button
                  onClick={() => browse(result.parent!)}
                  className="w-full text-left px-2 py-1.5 text-text-dim hover:text-cyber hover:bg-surface-hover transition-colors text-[0.8rem] border-b border-border"
                >
                  ..  {ja ? "（上へ）" : "(up)"}
                </button>
              )}

              {/* フォルダ一覧 */}
              {result?.dirs.length === 0 && (
                <div className="text-text-dim text-[0.8rem] py-4 text-center">
                  {ja ? "サブフォルダなし" : "No subfolders"}
                </div>
              )}
              {result?.dirs.map((dir) => (
                <button
                  key={dir}
                  onClick={() => handleNavigate(dir)}
                  className="w-full text-left px-2 py-1.5 text-text hover:text-cyber hover:bg-surface-hover transition-colors text-[0.8rem] border-b border-border flex items-center gap-2"
                >
                  <span className="text-text-dim text-[0.7rem]">{ja ? "\u{1F4C1}" : "\u{1F4C1}"}</span>
                  {dir}
                </button>
              ))}
            </>
          )}
        </div>

        {/* 新規フォルダ名 */}
        <div className="px-4 py-2 border-t border-border">
          <div className="text-text-dim text-[0.75rem] mb-1">
            {ja ? "新しいフォルダ名（ここに作成されます）" : "New folder name (will be created here)"}
          </div>
          <input
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            className="w-full bg-bg border border-border px-2 py-1.5 text-text text-[0.8rem] focus:border-cyber focus:outline-none font-mono"
            placeholder={ja ? "例: my-app" : "e.g. my-app"}
          />
        </div>

        {/* 選択ボタン */}
        <div className="px-4 py-3 border-t border-border flex gap-3 justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-border text-text-dim hover:text-text transition-colors text-[0.85rem]"
          >
            {ja ? "キャンセル" : "Cancel"}
          </button>
          <button
            onClick={handleSelect}
            className="px-4 py-2 bg-cyber text-bg hover:opacity-90 transition-opacity text-[0.85rem]"
          >
            {ja ? "このフォルダを選択" : "Select this folder"}
          </button>
        </div>
      </div>
    </div>
  );
}
