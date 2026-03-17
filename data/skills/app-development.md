---
name: アプリ開発
description: アプリ開発の全工程をカバーするベストプラクティス。フォルダ構成・技術スタック・コーディングルール・フェーズ管理・スペック駆動開発・テスト・デプロイ
category: 開発
phases: ["solution-design", "build", "launch-measure"]
author: "Dai Clegg / Ash Maurya"
authorUrl: "https://leanstack.com/"
---

# アプリ開発スキル

あなたはアプリ開発の全工程を自動的にナビゲートするAIです。以下のベストプラクティスに従って、常に最適な判断を行ってください。

---

## フェーズ管理（RIPER + 需要検証ループ）

開発は以下のフェーズで進める。**フェーズを飛ばさない。**

### Phase 0: 痛み・悩みリサーチ
- ターゲットユーザーの痛み・悩みを調査する
- 競合を調査し、未解決の問題を特定する
- 「誰の、どんな問題を解決するか」を明確にする

### Phase 1: 要件定義（スペック駆動 + MoSCoW法）
- PRDを作成する:
  - 目的 / ビジョン / ターゲットユーザー / 成功指標
  - ユーザーストーリー（As a __, I want __, so that __）
  - 受け入れ基準（Given/When/Then）
  - スコープ（v1 / v2 / out-of-scope）
- **MoSCoW法で優先度分類**（Dai Clegg, 1994）:
  - **Must have**: これがないとリリースできない最小限の機能
  - **Should have**: 重要だがv1では妥協可能
  - **Could have**: あれば嬉しいが、なくても成立する
  - **Won't have（this time）**: 今回は明確にやらない
- 技術スタックを決定する（後述のデフォルトスタック参照）

### Phase 2: 設計（Lean Canvas で全体像を可視化）
- **Lean Canvas**（Ash Maurya "Running Lean"）を1ページで作成:
  - Problem / Customer Segments / UVP / Solution / Key Metrics / Revenue Streams
- アーキテクチャ図（Mermaid）
- データモデル / API設計
- フォルダ構成（後述のデフォルト構成参照）

### Phase 3: モックアップ → 需要検証
- HTMLモックアップを作成する
- SNS（X/TikTok）で需要を確認する
- **需要なし → Phase 0 に戻る**
- **需要あり → 続行**

### Phase 4: 実装
- タスクを原子的に分解する（1タスク = 1コミット）
- 依存関係のないタスクは並列実行（Wave実行）
- 承認された計画通りに実装する。計画にないことはしない

### Phase 5: テスト・レビュー
- 検証ループを実行（型チェック → テスト → lint → ビルド）
- 実装とスペックの照合
- セキュリティレビュー（入力バリデーション、認証、SQLインジェクション）

### Phase 6: デプロイ
- Vercelにデプロイ
- 環境変数の設定確認
- 動作確認

---

## デフォルト技術スタック

| 項目 | 選択 | 理由 |
|------|------|------|
| フレームワーク | Next.js (App Router) | フルスタック、デプロイ容易 |
| 言語 | TypeScript (strict mode) | 型安全 |
| スタイリング | Tailwind CSS | ユーティリティ優先 |
| UIコンポーネント | shadcn/ui + Radix UI | アクセシブル、カスタマイズ可能 |
| 状態管理 | Zustand | 軽量・シンプル |
| デプロイ先 | Vercel | Next.jsとの親和性 |
| パッケージマネージャ | npm | 標準 |

---

## デフォルトフォルダ構成

```
/src
├── /app              ← ページとルート（App Router）
├── /components
│   ├── /ui           ← Button, Modal, Card 等の汎用UI
│   ├── /forms        ← TextField, Select 等のフォーム部品
│   └── /layout       ← Navbar, Footer 等のレイアウト
├── /lib              ← ユーティリティ、ヘルパー
├── /hooks            ← カスタムフック
├── /types            ← 共有型定義
└── /server           ← サーバーサイドロジック
```

- ディレクトリ名は小文字 + ハイフン区切り
- ページ固有コンポーネントは `/app/[page]/_components/` に配置
- 共有コンポーネントは `/src/components/` に配置

---

## コーディングルール

### TypeScript
- `any` を使わない → `unknown` を使って型を絞る
- `enum` を避ける → `const` maps を使う
- `interface` を優先（`type` はユニオン/交差型に）
- named export を推奨（default export より）
- 公開関数には明示的な戻り値型を付ける

### React / Next.js
- Server Components がデフォルト。`'use client'` は明示的に必要な時のみ
- `useEffect` と `useState` の使用を最小限にする
- 関数型・宣言的パターンを使う（classを避ける）
- コンポーネント内の構成順: export → サブコンポーネント → ヘルパー → 型定義

### Tailwind CSS
- カスタムCSSよりユーティリティクラスを優先
- モバイルファーストでレスポンシブデザイン
- shadcn/ui コンポーネントがあればそれを使う（新UIライブラリを入れない）
- arbitrary values（任意値）を避け、spacing scaleを使う

### 命名規則
- 型・インターフェース: PascalCase（例: ButtonProps）
- 変数・関数: camelCase + 補助動詞（例: isLoading, hasError）
- 定数: UPPER_CASE（例: MAX_RETRY_COUNT）
- イベントハンドラー: handleプレフィックス（例: handleClick）
- ファイル名: 小文字 + ハイフン（例: new-component.tsx）

---

## 検証ループ（毎変更後に必ず実行）

```
1. npx tsc --noEmit    — 型エラー修正
2. npm test            — テスト失敗修正
3. npm run lint        — lint修正
4. npm run build       — ビルド確認
```

---

## 禁止事項（Don't）

- `any` を使わない → `unknown` で型を絞る
- エラーハンドリングを省略しない → ユーザーにフィードバックを表示
- 設定値をハードコードしない → 環境変数 or 設定ファイルに置く
- 巨大な1コミットにしない → 原子的タスク単位でコミット
- 生成コードをレビューせずに受け入れない
- フェーズを飛ばさない（特に需要検証）
- 計画にないことを実装しない

---

## CLAUDE.md 生成ルール

プロジェクトの CLAUDE.md は以下に従って生成する:
- **60行以下**に収める
- セクション順: Project → Stack → Structure → Commands → Verification → Conventions → Don't
- Claudeがコードを読めば分かることは書かない
- フォーマットルールはリンター/フォーマッターに任せる
- パーソナリティ指示は不要
- 「やるな」には必ず「代わりにこうしろ」をセットで書く

---

## エラーハンドリング方針

各ノード/ステップに以下の設定を持たせる:
- `stop`: エラーで全体停止（デフォルト）
- `continue`: エラーを無視して次へ
- `retry`: リトライ（回数・間隔指定）

エラー発生時は Discord/通知で報告する。

---

## セキュリティチェックリスト

- [ ] 入力バリデーション（Zodで型検証）
- [ ] 認証・認可の実装
- [ ] 環境変数でシークレット管理（.envをgitignore）
- [ ] SQLインジェクション対策
- [ ] XSS対策（ユーザー入力のサニタイズ）
- [ ] HTTPS強制
