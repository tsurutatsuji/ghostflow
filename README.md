<div align="center">

# GhostFlow

### 寝てる間にAIが10個ビジネスを試して、朝起きたら1個だけ残ってる。

**AI Cashflow OS — Your AI ghost that builds cashflow.**

[![Stars](https://img.shields.io/github/stars/tsurutatsuji/ghostflow?style=flat-square)](https://github.com/tsurutatsuji/ghostflow)
[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg?style=flat-square)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Claude Code](https://img.shields.io/badge/Claude_Code-Powered-blueviolet?style=flat-square)](https://claude.ai/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=flat-square&logo=docker)](#quick-start)
[![X](https://img.shields.io/badge/Follow-@ghostflow-000000?style=flat-square&logo=x)](https://x.com/ghostflow)

[Demo](#demo) · [Quick Start](#quick-start) · [Features](#features) · [Comparison](#comparison) · [Architecture](#architecture) · [Roadmap](#roadmap)

</div>

---

## Comparison

> **Why GhostFlow?** — 既存ツールの「ここが惜しい」を全部解決する。

| | **GhostFlow** | n8n | Zapier | Make | OpenClaw |
|---|:---:|:---:|:---:|:---:|:---:|
| 自然言語でWF生成 | **Yes** | No | No | No | Yes |
| スキル自動適用・自己改善 | **Yes** | No | No | No | No |
| Claude Code 統合 | **Yes** | No | No | No | Partial |
| チャットファースト UX | **Yes** | No | No | No | No |
| 収益テンプレート | **Yes** | No | No | No | No |
| 4種ノード (AI/HTTP/Code/Condition) | **Yes** | Yes | Limited | Yes | Limited |
| 価格 | **Free / OSS** | Free (self-host) | $20/mo~ | $9/mo~ | Free |

---

## Demo

<!-- TODO: 30秒デモ動画を撮影して差し替え -->

<div align="center">

> **Demo video coming soon** — チャットで「Xで稼ぎたい」と入力するだけで、WFが自動生成される様子をお見せします。

</div>

---

## Screenshots

<!-- TODO: 実際のスクリーンショットを撮影して差し替え -->

<div align="center">

| ダッシュボード | WFエディタ |
|:---:|:---:|
| *Coming Soon* | *Coming Soon* |

| チャット画面 | スキル管理 |
|:---:|:---:|
| *Coming Soon* | *Coming Soon* |

</div>

---

## Features

### Visual Workflow Builder
ドラッグ&ドロップでノードを配置・接続。DAG（有向非巡回グラフ）による並列実行で高速処理。

### 4 Node Types
| タイプ | 用途 | LLM使用 |
|--------|------|:-------:|
| **AI** | 文章生成・分析・判断 | Yes |
| **HTTP** | API呼び出し（REST / Webhook） | No |
| **Code** | TypeScript / JavaScript 実行 | No |
| **Condition** | 条件分岐（if / switch） | No |

### Skill Auto-Apply
`data/skills/*.md` にベストプラクティスを定義。AIノード実行時にコンテキストに合ったスキルが**自動選択**され、プロンプトに注入される。スキルは自己改善ループで常に最新化。

### Revenue Templates
すぐ使える収益化テンプレート:
- X (Twitter) 収益化パイプライン
- AIアプリ量産ワークフロー
- AIブログ自動投稿
- 需要検証 → 開発 → ローンチの全自動化

### Cron Scheduler
`node-cron` ベースのスケジューラで定期実行。WFごとにcron式を設定可能。

### Token Usage Control
LLMは**意思決定のみ**に使用。HTTP / Code / Condition ノードはLLM不要で実行。トークン消費を最小化するアーキテクチャ。

### Dashboard
実行統計・パイプライン可視化・メトリクスを一覧表示。全プロジェクトの進捗とスコアを比較。

### Best Practice Driven Development
全工程（Research → Requirements → Design → Demand Validation → Implementation → Testing → Deployment）にベストプラクティスを自動適用。JTBD、MoSCoW、スモークテスト等の確立された手法をスキルとして内蔵。

---

## Quick Start

### Prerequisites

| 必要なもの | バージョン | 備考 |
|-----------|-----------|------|
| Node.js | 18+ | [Download](https://nodejs.org/) |
| npm | 9+ | Node.js に同梱 |
| Claude Code CLI | Latest | `npm install -g @anthropic-ai/claude-code` |

### 30秒で起動

```bash
# 1. Clone
git clone https://github.com/tsurutatsuji/ghostflow.git
cd ghostflow

# 2. Install
npm install

# 3. Configure
cp .env.example .env.local
# .env.local を編集して API キーを設定

# 4. Start
npm run dev

# 5. Open
# http://localhost:3000
```

### Optional: Scheduler

```bash
# 別ターミナルで cron スケジューラを起動
npm run scheduler
```

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    GhostFlow                         │
│                                                     │
│  ┌─────────┐    ┌──────────────┐    ┌───────────┐  │
│  │  Chat UI │───→│  WF Generator │───→│  Skills   │  │
│  │  (自然   │    │  (自動生成)   │    │  (自動    │  │
│  │   言語)  │    │              │    │   適用)   │  │
│  └─────────┘    └──────┬───────┘    └─────┬─────┘  │
│                        │                  │         │
│                        ▼                  ▼         │
│              ┌──────────────────────────────┐       │
│              │      DAG Executor             │       │
│              │  ┌────┐ ┌────┐ ┌────┐ ┌────┐│       │
│              │  │ AI │ │HTTP│ │Code│ │Cond││       │
│              │  └────┘ └────┘ └────┘ └────┘│       │
│              └──────────────┬───────────────┘       │
│                             │                       │
│                             ▼                       │
│              ┌──────────────────────────────┐       │
│              │    Results + Self-Improve      │       │
│              │  (スキル自己改善ループ)         │       │
│              └──────────────────────────────┘       │
│                                                     │
└─────────────────────────────────────────────────────┘
```

### Execution Flow

```
チャット入力
    │
    ▼
WF自動生成（自然言語 → ノード構成）
    │
    ▼
スキル自動適用（コンテキストマッチ）
    │
    ▼
DAG並列実行（AI / HTTP / Code / Condition）
    │
    ▼
結果出力 + SSEリアルタイム通知
    │
    ▼
スキル自己改善（実行結果 → スキル更新）
```

### Design Principle

```
LLM = 意思決定のみ（AIノード）
API / Code = 実行（HTTP, Code, Condition ノード）
```

LLMは「考える」だけ。実行は決定論的なノードに任せる。これにより**トークン消費を最小化**しつつ、高い信頼性を実現。

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET/POST/PUT/DELETE` | `/api/workflows` | WF CRUD |
| `POST` | `/api/workflows/[id]/run` | WF実行（SSE） |
| `POST` | `/api/workflows/[id]/run-node` | 単一ノード実行 |
| `GET` | `/api/workflows/[id]/history` | 実行履歴 |
| `POST` | `/api/chat` | 自然言語 → WF生成（SSE） |
| `GET` | `/api/templates` | テンプレート一覧 |
| `GET/POST` | `/api/workflows/export` `/import` | エクスポート/インポート |
| `GET` | `/api/dashboard/stats` | 実行統計 |
| `GET/PUT` | `/api/settings` | 設定 |

---

## Roadmap

| Phase | Status | Description |
|-------|--------|-------------|
| **Phase 1: Core** | Done | WFビルダー + 4種ノード + DAG実行 + チャットUI |
| **Phase 2: Intelligence** | Done | スキル自動適用 + 収益テンプレート + cronスケジューラ |
| **Phase 3: Automation** | In Progress | 自動開発デーモン + 需要検証パイプライン + ダッシュボード |
| **Phase 4: Scale** | Planned | Docker対応 + マルチユーザー + プラグインシステム + API公開 |

---

## Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router)
- **Language**: [TypeScript 5](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/)
- **State**: [Zustand](https://zustand.docs.pmnd.rs/)
- **3D**: [React Three Fiber](https://r3f.docs.pmnd.rs/) + [Three.js](https://threejs.org/)
- **AI**: [Claude Code CLI](https://claude.ai/) (`claude -p`)
- **Scheduler**: [node-cron](https://github.com/node-cron/node-cron)
- **Animation**: [Framer Motion](https://www.framer.com/motion/)

---

## Project Structure

```
ghostflow/
├── src/
│   ├── app/              # Next.js App Router pages
│   │   └── api/          # API routes
│   ├── components/       # React components
│   ├── lib/              # Core logic
│   │   ├── claude-runner.ts    # Claude CLI spawn
│   │   ├── skill-loader.ts     # Skill auto-select
│   │   └── dag-executor.ts     # DAG parallel execution
│   ├── daemon/           # Background processes
│   │   ├── scheduler.ts        # Cron scheduler
│   │   └── auto-dev.ts         # Auto-dev daemon
│   └── stores/           # Zustand stores
├── data/
│   ├── workflows.json    # Workflow definitions
│   ├── history.json      # Execution history
│   └── skills/           # Skill definitions (*.md)
└── public/               # Static assets
```

---

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## License

[MIT](LICENSE)

---

<div align="center">

**GhostFlow** — Built with Claude Code

[Report Bug](https://github.com/tsurutatsuji/ghostflow/issues) · [Request Feature](https://github.com/tsurutatsuji/ghostflow/issues)

</div>
