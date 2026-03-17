# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a Vulnerability

セキュリティの脆弱性を発見した場合は、**公開 Issue を作成しないでください**。

代わりに、以下の方法で報告してください:

1. GitHub の [Security Advisories](https://github.com/tsurutatsuji/ghostflow/security/advisories/new) から非公開で報告
2. または、X (Twitter) の DM で [@ghostflow](https://x.com/ghostflow) に連絡

### 報告に含めてほしい情報

- 脆弱性の説明
- 再現手順
- 影響範囲の評価
- 可能であれば修正案

### 対応フロー

1. **48時間以内** に受領確認を返信します
2. **7日以内** に影響評価と修正計画を共有します
3. 修正完了後、セキュリティアドバイザリーを公開します

報告者には修正リリースのクレジットを記載します。

## Security Best Practices

GhostFlow を安全に使用するために:

- `.env.local` に API キーを保存し、**絶対にコミットしない**
- `AUTH_PASSWORD` を設定してアクセスを制限する
- 本番環境では HTTPS を使用する
- 定期的に `npm audit` で依存関係の脆弱性をチェックする
