import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import matter from "gray-matter";

const SKILLS_DIR = path.join(process.cwd(), "data", "skills");
const PKG_PATH = path.join(process.cwd(), "package.json");

interface SkillItem {
  id: string;
  name: string;
  description: string;
  category?: string;
  phases?: string[];
  content: string;
  author?: string;
  authorUrl?: string;
  selectionMethod: string;
  selectionReason: string;
}

interface ToolItem {
  name: string;
  version: string;
  description: string;
  type: "dependency" | "devDependency";
  author: string;
  url: string;
  reason: string;
}

/** ツールの詳細情報（誰が作ったか・なぜ選んだか） */
const TOOL_META: Record<string, { description: string; author: string; url: string; reason: string }> = {
  "twitter-api-v2": {
    description: "X（Twitter）に投稿したり、いいね数を取得するためのツール",
    author: "PLMusic (@alkihis)",
    url: "https://github.com/PLhery/node-twitter-api-v2",
    reason: "需要検証やBIP投稿でXに自動投稿し、その反応（いいね・リプ・インプレッション）を自動取得するために使う",
  },
  "gray-matter": {
    description: "スキルファイルの設定情報を読み取るツール",
    author: "Jon Schlinkert (@jonschlinkert)",
    url: "https://github.com/jonschlinkert/gray-matter",
    reason: "各スキルの名前・カテゴリ・対象フェーズなどの設定をファイルから自動で読み取るために使う",
  },
  "wink-bm25-text-search": {
    description: "状況に合ったスキルを自動で選ぶエンジン",
    author: "wink.js team (@winkjs)",
    url: "https://github.com/winkjs/wink-bm25-text-search",
    reason: "「今のフェーズに一番合うスキルはどれか？」を自動判定する。テキストの関連度を計算して、最適なスキルを上位3件選ぶ",
  },
  "wink-nlp-utils": {
    description: "テキストを単語に分解する前処理ツール（スキル選択の補助）",
    author: "wink.js team (@winkjs)",
    url: "https://github.com/winkjs/wink-nlp-utils",
    reason: "スキル自動選択の精度を上げるために、文章を単語に分解して不要な言葉を除く前処理をする",
  },
  "playwright": {
    description: "自動でブラウザを開いてスクリーンショットを撮るツール",
    author: "Microsoft",
    url: "https://github.com/microsoft/playwright",
    reason: "アプリのモックアップ画像を自動生成するために使う。HTMLを書いて→自動でブラウザを開いて→PNG画像に変換する",
  },
  "zustand": {
    description: "画面の状態（どのタブを開いているか等）を管理するツール",
    author: "Daishi Kato (@dai-shi) / pmndrs",
    url: "https://github.com/pmndrs/zustand",
    reason: "画面上のデータ（ワークフロー一覧、プロジェクト情報、言語設定など）をシンプルに管理するために使う",
  },
  next: {
    description: "GhostFlowの土台となるWebアプリ構築フレームワーク",
    author: "Vercel (@vercel)",
    url: "https://github.com/vercel/next.js",
    reason: "画面表示とサーバー処理を1つのプロジェクトで作れるフレームワーク。GhostFlowの全ページとAPIがこれで動いている",
  },
  react: {
    description: "画面のパーツ（ボタン・リスト・フォーム等）を作るためのツール",
    author: "Meta (Facebook)",
    url: "https://github.com/facebook/react",
    reason: "世界で最も使われている画面構築ツール。Next.jsの中で動いている",
  },
  "react-dom": {
    description: "Reactで作ったパーツをブラウザに表示するためのツール",
    author: "Meta (Facebook)",
    url: "https://github.com/facebook/react",
    reason: "Reactの必須パーツ。これがないとブラウザに画面が表示されない",
  },
  "react-markdown": {
    description: "マークダウン記法（#見出し、**太字**等）をきれいに表示するツール",
    author: "Titus Wormer (@wooorm) / remarkjs",
    url: "https://github.com/remarkjs/react-markdown",
    reason: "スキルページでスキルの内容（マークダウン形式）をきれいに描画するために使う",
  },
  tailwindcss: {
    description: "画面のデザイン（色・サイズ・余白等）を簡単に設定するツール",
    author: "Adam Wathan (@adamwathan) / Tailwind Labs",
    url: "https://github.com/tailwindlabs/tailwindcss",
    reason: "短いクラス名を書くだけでデザインが完成する。GhostFlowのダーク画面・サイバーカラーもこれで設定している",
  },
  typescript: {
    description: "コードの間違いを事前に検出してくれるツール",
    author: "Microsoft",
    url: "https://github.com/microsoft/TypeScript",
    reason: "「この変数は数字なのに文字列を入れてる」みたいなミスを、実行前に自動で見つけてくれる。大きなファイルでも安心して編集できる",
  },
};

/** スキルの選択方法の説明 */
function getSkillSelectionInfo(skill: { id: string; phases?: string[]; category?: string }): { method: string; reason: string } {
  // フェーズ指定があるスキル → フェーズマッチング
  if (skill.phases && skill.phases.length > 0) {
    return {
      method: "フェーズマッチング + BM25スコア",
      reason: `このスキルは [${skill.phases.join(", ")}] フェーズで有効と定義されている。該当フェーズの実行時に、プロンプト内容とスキルの説明文をBM25（テキスト類似度アルゴリズム）でスコアリングし、上位3件が自動選択される。スキルの成功率（過去の使用実績）も加味される`,
    };
  }
  // フェーズ指定なし → BM25のみ
  return {
    method: "BM25自動選択（全フェーズ対象）",
    reason: "特定フェーズの制限なし。全てのフェーズで候補になる。実行時のプロンプト内容とスキルの説明文をBM25でスコアリングし、関連性が高ければ自動選択される",
  };
}

/** GET /api/skills — スキル一覧 + インストール済みツール一覧 */
export async function GET() {
  // ── スキル読み込み ──
  const skills: SkillItem[] = [];
  if (fs.existsSync(SKILLS_DIR)) {
    const files = fs.readdirSync(SKILLS_DIR).filter((f) => f.endsWith(".md"));
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(SKILLS_DIR, file), "utf-8");
        const { data, content } = matter(raw);
        const id = path.basename(file, ".md");
        const selection = getSkillSelectionInfo({
          id,
          phases: Array.isArray(data.phases) ? data.phases : undefined,
          category: data.category,
        });
        skills.push({
          id,
          name: data.name || id,
          description: data.description || "",
          category: data.category,
          phases: Array.isArray(data.phases) ? data.phases : undefined,
          content: content.trim(),
          author: data.author,
          authorUrl: data.authorUrl,
          selectionMethod: selection.method,
          selectionReason: selection.reason,
        });
      } catch {
        // スキップ
      }
    }
  }

  // ── インストール済みツール（package.json から） ──
  const tools: ToolItem[] = [];
  try {
    const pkg = JSON.parse(fs.readFileSync(PKG_PATH, "utf-8"));

    for (const [name, version] of Object.entries(pkg.dependencies || {})) {
      const meta = TOOL_META[name];
      tools.push({
        name,
        version: String(version),
        description: meta?.description || "",
        type: "dependency",
        author: meta?.author || "",
        url: meta?.url || `https://www.npmjs.com/package/${name}`,
        reason: meta?.reason || "",
      });
    }
    for (const [name, version] of Object.entries(pkg.devDependencies || {})) {
      const meta = TOOL_META[name];
      tools.push({
        name,
        version: String(version),
        description: meta?.description || "",
        type: "devDependency",
        author: meta?.author || "",
        url: meta?.url || `https://www.npmjs.com/package/${name}`,
        reason: meta?.reason || "",
      });
    }
  } catch {
    // package.json 読み込みエラー
  }

  return NextResponse.json({ skills, tools });
}
