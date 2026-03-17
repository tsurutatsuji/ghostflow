---
name: エラーハンドリング
description: WF実行時・アプリ開発時のエラー対応のベストプラクティス
category: 開発
phases: ["build", "launch-measure"]
author: "GhostFlow Team"
authorUrl: ""
---

# エラーハンドリングスキル

## WFノードのエラー対応
- stop: エラーで全体停止（デフォルト、重要な処理向け）
- continue: エラーを無視して次へ（オプショナルな処理向け）
- retry: リトライ（API呼び出し等の一時的なエラー向け、最大3回）

## エラー発生時の手順
1. エラーメッセージを正確に読む
2. エラーの種類を特定する（型エラー/ランタイム/ネットワーク/権限）
3. 原因を特定してから修正する（推測で修正しない）
4. 修正後に副作用がないか確認する
5. 同じエラーを防ぐルールを記録する

## よくあるエラーパターンと対処
- `TypeError: Cannot read properties of undefined` → オプショナルチェイニング（?.）を使う
- `ECONNREFUSED` → API先が起動しているか確認、リトライ設定
- `Build Error` → npx tsc --noEmit で型エラーを先に修正
- `.next キャッシュ破損` → rm -rf .next && npm run build

## 通知
- エラーが発生したらDiscord Webhookで即座に通知する
- 通知にはエラー内容・発生箇所・タイムスタンプを含める
