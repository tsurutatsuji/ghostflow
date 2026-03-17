# Contributing to GhostFlow

GhostFlow への貢献に興味を持ってくれてありがとうございます！

## How to Contribute

### Bug Report

バグを見つけたら、[Issue](https://github.com/tsurutatsuji/ghostflow/issues/new?template=bug_report.md) を作成してください。

含めてほしい情報:
- 再現手順
- 期待する動作
- 実際の動作
- 環境情報（OS, Node.js バージョン等）

### Feature Request

新機能のアイデアがあれば、[Feature Request](https://github.com/tsurutatsuji/ghostflow/issues/new?template=feature_request.md) を作成してください。

### Pull Request

1. このリポジトリを Fork する
2. Feature branch を作成する (`git checkout -b feature/amazing-feature`)
3. 変更をコミットする (`git commit -m 'Add amazing feature'`)
4. Branch に Push する (`git push origin feature/amazing-feature`)
5. Pull Request を作成する

### PR のルール

- **1 PR = 1 機能/修正** — 複数の変更を1つのPRに混ぜない
- **テストを通す** — `npm run build` と `npm run lint` が通ることを確認
- **PR テンプレートに従う** — チェックリストを全て埋める
- **スクリーンショットを添付** — UI変更がある場合

## Development Setup

```bash
# 1. Fork & Clone
git clone https://github.com/YOUR_USERNAME/ghostflow.git
cd ghostflow

# 2. Install dependencies
npm install

# 3. Setup environment
cp .env.example .env.local
# Edit .env.local with your API keys

# 4. Start dev server
npm run dev
```

## Code Style

- TypeScript strict mode
- ESLint の設定に従う (`npm run lint`)
- コンポーネントは関数コンポーネント + Hooks
- State 管理は Zustand

## Commit Messages

[Conventional Commits](https://www.conventionalcommits.org/) に従ってください:

```
feat: add new node type
fix: resolve DAG execution order
docs: update README
refactor: simplify skill loader
```

## Questions?

質問があれば [Discussions](https://github.com/tsurutatsuji/ghostflow/discussions) で聞いてください。
