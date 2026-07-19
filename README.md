# slack-agent-bot

## apps-script/morning-email-digest.gs

未読メールの「差出人・件名・受信時刻」の一覧を毎朝Slackに投稿するGoogle Apps Script。
Anthropic APIは使いません（コストゼロ）。要約が欲しいときは投稿スレッドでSlack上のClaudeにメンションして依頼します。

使い方:
1. Apps Scriptプロジェクトにコードを貼り付ける
2. 設定エリアの `SLACK_BOT_TOKEN`（xoxb-...）を設定する
3. `setDailyTrigger` を1回実行して毎朝8時のトリガーを作る