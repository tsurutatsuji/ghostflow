---
name: スタンダード構成
description: 8フェーズのフルプロセス（research→requirements→design→demand-validation→ui→implementation→testing→deployment）
category: フェーズ構成
type: phase-config
author: "Marty Cagan"
authorUrl: "https://www.svpg.com/"
---

# スタンダード8フェーズ構成

全工程を網羅する標準的なアプリ開発プロセス。
需要検証ループ付きで、失敗したらニーズ調査に戻る。

## フェーズ順序

1. **research** — ニーズ調査（課題・欲求・トレンド）
2. **requirements** — 要件定義
3. **design** — 設計（DB・API・画面設計）
4. **demand-validation** — 需要検証（モックアップ→SNS→反応測定）
5. **ui** — UI実装
6. **implementation** — 機能実装
7. **testing** — テスト
8. **deployment** — デプロイ

## ループ構造

- demand-validation で fail → research に戻る
- 需要が証明されるまで繰り返す

## 推奨ケース

- 本格的なSaaSアプリ
- 長期プロジェクト
- 品質が重要なプロダクト
