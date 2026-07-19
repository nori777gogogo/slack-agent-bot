# slack-agent-bot

## email-digest.gs（毎朝のメールダイジェスト）

API不要でGmailの未読メール一覧をSlackに投稿し、スレッドでClaudeに自動メンションして要約を依頼するGASスクリプトです。Anthropic APIを一切呼ばないため課金は発生しません。

使い方:

- 設定エリアの `SLACK_BOT_TOKEN` と `CLAUDE_MENTION` を実際の値に差し替えてから使います。
- `CLAUDE_MENTION` は必ず文字列（`'<@Uxxxx>'` 形式）で書いてください。クォートを外すと `"claude is not defined"` エラーになります。
- `setDailyTrigger` を一度手動実行するとトリガー設定が完了し、毎朝8時に自動実行されます。
