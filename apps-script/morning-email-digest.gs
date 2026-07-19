// ============================================================
// 毎朝のメールダイジェスト（Claude API不要版）
// ------------------------------------------------------------
// 未読メールの「差出人・件名・受信時刻」の一覧をSlackに投稿するだけ。
// 要約が欲しいときは、投稿されたスレッドでSlack上のClaudeにメンションして依頼する。
// （Anthropic APIキーは不要 / コストゼロ）
// ============================================================

// ===================================
// 設定エリア（ここだけ書き換えてください）
// ===================================
const SLACK_BOT_TOKEN    = 'ここに再発行したxoxb-トークンを貼る';
const SLACK_CHANNEL_ID   = 'C0ADMDP8E2E';
const SLACK_WEBHOOK_URL   = '';            // Bot Tokenが使えない場合の予備（任意 / スレッド返信不可）
const GMAIL_SEARCH_QUERY  = 'newer_than:1d -category:spam';
const SLACK_MENTION       = '<@U0AE0BGNE6M>'; // 要約を頼みたい相手（Slack上のClaude等）
const AUTO_MENTION_CLAUDE = false;         // true にすると毎朝、上のメンション宛に自動で要約を依頼する

// ============================================================
// メイン関数（トリガーで毎朝8時に実行）
// ============================================================
function sendMorningEmailDigest() {
  try {
    // Step1: メールを取得
    const emails = getUnreadEmails();

    const today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy年M月d日（E）');
    const gmailCount  = emails.filter(e => e.label === ':e-mail:').length;
    const icloudCount = emails.filter(e => e.label === ':apple:').length;

    // Step2: ヘッダーを新規投稿（スレッドの親になる）
    const header =
      `━━━━━━━━━━━━━━━━━━\n` +
      `*:mailbox_with_mail: 毎朝のメールダイジェスト*\n` +
      `:date: ${today} | 未読: ${emails.length}件（:e-mail: Gmail: ${gmailCount} ／ :apple: iCloud: ${icloudCount}）\n` +
      `━━━━━━━━━━━━━━━━━━`;

    const thread_ts = postToSlack(header, null);
    if (!thread_ts) return;

    // Step3: 未読0件はスレッドに通知して終了
    if (emails.length === 0) {
      postToSlack(`未読なし :tada:`, thread_ts);
      return;
    }

    // Step4: メール一覧をスレッドに投稿（APIなし・GASだけで整形）
    const emailList = generateEmailList(emails);
    postToSlack(emailList, thread_ts);

    // Step5: 要約の頼み方を案内（必要な日だけ手動でClaudeにメンション）
    if (AUTO_MENTION_CLAUDE) {
      postToSlack(`${SLACK_MENTION} この一覧を要約してください。`, thread_ts);
    } else {
      postToSlack(
        `:speech_balloon: 要約が欲しいときは、このスレッドで ${SLACK_MENTION} に「要約して」とメンションしてください。`,
        thread_ts
      );
    }

  } catch (e) {
    postToSlack(`:warning: 取得失敗: ${e.message}`, null);
  }
}

// ============================================================
// Step1: Gmailからメールを取得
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
      from:    latest.getFrom(),
      to:      latest.getTo(),
      date:    Utilities.formatDate(latest.getDate(), 'Asia/Tokyo', 'M/d HH:mm'),
      link:    `https://mail.google.com/mail/#inbox/${latest.getId()}`,
      label:   detectAccountLabel(latest.getTo())
    });
  });

  return emails;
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
// メール一覧を生成（Claude API不要 / GASだけで整形）
// 差出人・件名・受信時刻を1件ずつ並べるだけ
// ============================================================
function generateEmailList(emails) {
  const lines = [':clipboard: *未読メール一覧*', ''];

  emails.forEach((e, i) => {
    lines.push(`${i + 1}. <${e.link}|${truncate(e.subject, 30)}>`);
    lines.push(`   ${e.label} ${extractSenderName(e.from)} ・ ${e.date}`);
  });

  return lines.join('\n');
}

// 差出人の表示名を抽出（"名前 <addr>" → 名前 / addrのみなら addr）
function extractSenderName(from) {
  if (!from) return '(差出人不明)';
  const m = from.match(/^\s*"?([^"<]+?)"?\s*<[^>]*>\s*$/);
  return truncate((m ? m[1] : from).trim(), 24);
}

// 文字列を指定長で丸める
function truncate(str, max) {
  str = (str || '').replace(/\s+/g, ' ').trim();
  return str.length > max ? str.substring(0, max - 1) + '…' : str;
}

// ============================================================
// Slackに投稿（Bot Token優先 / Webhook fallback）
// thread_ts が null → 新規投稿（tsを返す）
// thread_ts がある → スレッド返信
// ============================================================
function postToSlack(message, thread_ts) {
  if (SLACK_BOT_TOKEN && SLACK_BOT_TOKEN.indexOf('xoxb-') === 0) {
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

  Logger.log(':white_check_mark: 毎朝8時のトリガーを設定しました');
}
