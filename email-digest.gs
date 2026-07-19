// ===================================
// 設定エリア（ここだけ書き換えてください）
// ===================================
const SLACK_BOT_TOKEN   = 'xoxb-XXXX';                 // Slack Bot Token（chat:write 権限）
const SLACK_CHANNEL_ID  = 'C0ADMDP8E2E';               // 投稿先チャンネルID
const SLACK_WEBHOOK_URL  = '';                         // Bot Token を使う場合は空でOK
const GMAIL_SEARCH_QUERY = 'newer_than:1d -category:spam';

// Slack上でメールを要約してもらう Claude のメンション先（ユーザーID）。
// ★ここを文字列で囲まないと "claude is not defined" エラーになります。
const CLAUDE_MENTION = '<@U0ALFUA8JD7>';

// ============================================================
// メイン関数（トリガーで毎朝8時に実行）
// ============================================================
function sendMorningEmailDigest() {
  try {
    // Step1: 未読メールを取得
    const emails = getUnreadEmails();

    const today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy年M月d日（E）');
    const gmailCount  = emails.filter(e => e.label === ':e-mail:').length;
    const icloudCount = emails.filter(e => e.label === ':apple:').length;

    // Step2: ヘッダーを新規投稿（スレッドの親メッセージ）
    const header =
      `━━━━━━━━━━━━━━━━━━\n` +
      `*:mailbox_with_mail: 毎朝のメールダイジェスト*\n` +
      `:date: ${today} | 未読: ${emails.length}件（:e-mail: Gmail: ${gmailCount} ／ :apple: iCloud: ${icloudCount}）\n` +
      `━━━━━━━━━━━━━━━━━━`;

    const thread_ts = postToSlack(header, null);
    if (!thread_ts) return;

    // Step3: 未読0件はスレッドに通知して終了
    if (emails.length === 0) {
      postToSlack(`${CLAUDE_MENTION} 未読なし :tada:`, thread_ts);
      return;
    }

    // Step4: メール一覧をスレッドに投稿（GASのみで生成・API不要）
    const emailList = buildEmailList(emails);
    postToSlack(emailList, thread_ts);

    // Step5: Claudeに要約を自動で依頼（Slack上のClaudeが対応・API課金なし）
    const request =
      `${CLAUDE_MENTION}\n` +
      `この未読メール一覧を、スマホで読みやすいカテゴリ別サマリーに要約して。\n` +
      `・1行15文字以内 ・体言止め ・要対応/イベント/ニュース/プロモ/ソーシャルで分類`;
    postToSlack(request, thread_ts);

  } catch (e) {
    postToSlack(`${CLAUDE_MENTION} :warning: 取得失敗: ${e.message}`, null);
  }
}

// ============================================================
// Step1: Gmailから未読メールを取得
// ============================================================
function getUnreadEmails() {
  const threads = GmailApp.search(GMAIL_SEARCH_QUERY, 0, 50);
  const emails = [];

  threads.forEach(thread => {
    const messages = thread.getMessages();
    const latest = messages[messages.length - 1];

    emails.push({
      id:      latest.getId(),
      subject: latest.getSubject() || '(件名なし)',
      from:    cleanFrom(latest.getFrom()),
      to:      latest.getTo(),
      date:    Utilities.formatDate(latest.getDate(), 'Asia/Tokyo', 'M/d HH:mm'),
      link:    `https://mail.google.com/mail/#inbox/${latest.getId()}`,
      label:   detectAccountLabel(latest.getTo())
    });
  });

  return emails;
}

// ============================================================
// 差出人からサービス名/表示名だけを抜き出す（メアドは省略）
// ============================================================
function cleanFrom(from) {
  if (!from) return '';
  const m = from.match(/^"?([^"<]+?)"?\s*</);
  if (m) return m[1].trim();
  return from.replace(/<.*?>/g, '').trim();
}

// ============================================================
// アカウントラベルを判定（Gmail or iCloud）
// ============================================================
function detectAccountLabel(to) {
  if (!to) return ':postbox:';
  const t = to.toLowerCase();
  if (t.includes('@icloud.com') || t.includes('@me.com') || t.includes('@mac.com')) return ':apple:';
  if (t.includes('@gmail.com')) return ':e-mail:';
  return ':postbox:';
}

// ============================================================
// Step2: メール一覧をSlack用テキストに整形（API不要）
//   件名と差出人は別行にして折り返しを防ぐ
// ============================================================
function buildEmailList(emails) {
  const lines = emails.map((e, i) =>
    `${i + 1}. ${e.label} <${e.link}|${e.subject}>\n    ${e.from} ・ ${e.date}`
  );
  return `:clipboard: *未読メール一覧*\n\n` + lines.join('\n');
}

// ============================================================
// Slackに投稿（Bot Token優先 / Webhook fallback）
//   thread_ts が null → 新規投稿（tsを返す）
//   thread_ts がある → スレッド返信（nullを返す）
// ============================================================
function postToSlack(message, thread_ts) {
  if (SLACK_BOT_TOKEN) {
    const payload = { channel: SLACK_CHANNEL_ID, text: message };
    if (thread_ts) payload.thread_ts = thread_ts;

    const response = UrlFetchApp.fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + SLACK_BOT_TOKEN
      },
      payload: JSON.stringify(payload)
    });

    const result = JSON.parse(response.getContentText());
    if (!result.ok) throw new Error('Slack送信失敗: ' + result.error);
    return thread_ts ? null : result.ts;

  } else if (SLACK_WEBHOOK_URL) {
    UrlFetchApp.fetch(SLACK_WEBHOOK_URL, {
      method: 'POST',
      contentType: 'application/json',
      payload: JSON.stringify({ text: message })
    });
    return null;

  } else {
    throw new Error('SLACK_BOT_TOKEN または SLACK_WEBHOOK_URL を設定してください');
  }
}

// ============================================================
// トリガー設定用（最初に1回だけ手動実行してください）
// ============================================================
function setDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (trigger.getHandlerFunction() === 'sendMorningEmailDigest') {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger('sendMorningEmailDigest')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .create();

  Logger.log('毎朝8時のトリガーを設定しました');
}
