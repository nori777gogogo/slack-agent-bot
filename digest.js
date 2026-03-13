const { WebClient } = require("@slack/web-api");
const { fetchUnreadEmails, categorizeEmails, extractSenderName } = require("./gmail");

/**
 * 日付をフォーマット（例: 2026年3月13日（金））
 */
function formatDate(date) {
  const days = ["日", "月", "火", "水", "木", "金", "土"];
  const d = new Date(date);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${days[d.getDay()]}）`;
}

/**
 * メールリンクを生成
 */
function getMailLink(id) {
  return `https://mail.google.com/mail/u/0/#inbox/${id}`;
}

/**
 * ダイジェストメッセージを生成
 */
function formatDigest(emails, categories) {
  const today = formatDate(new Date());
  const totalCount = emails.length;

  let msg = `━━━━━━━━━━━━━━━━━━
:mailbox_with_mail: _おはようございます！毎朝のメールダイジェスト_
:date: ${today}| 未読: ${totalCount}件
━━━━━━━━━━━━━━━━━━\n`;

  // 緊急・要対応
  if (categories.urgent.length > 0) {
    msg += `:red_circle: _緊急・要対応_\n`;
    for (const email of categories.urgent.slice(0, 5)) {
      const sender = extractSenderName(email.from);
      msg += `• ${email.subject}\n　→ ${sender}\n`;
    }
  }

  // イベント・リマインダー
  if (categories.events.length > 0) {
    msg += `:date: _イベント・リマインダー_\n`;
    for (const email of categories.events.slice(0, 5)) {
      const sender = extractSenderName(email.from);
      msg += `• ${email.subject}（${sender}）\n`;
    }
  }

  // ニュース・情報
  if (categories.news.length > 0) {
    msg += `:bar_chart: _ニュース・情報_\n`;
    for (const email of categories.news.slice(0, 5)) {
      msg += `• ${email.subject}\n`;
    }
  }

  // プロモーション
  if (categories.promotions.length > 0) {
    msg += `:mega: _プロモーション_\n`;
    for (const email of categories.promotions.slice(0, 3)) {
      msg += `• ${email.subject}\n`;
    }
  }

  // ソーシャル
  if (categories.social.length > 0) {
    msg += `:busts_in_silhouette: _ソーシャル_\n`;
    for (const email of categories.social.slice(0, 3)) {
      const sender = extractSenderName(email.from);
      msg += `• ${sender}: ${email.subject}\n`;
    }
  }

  // 全メール一覧
  msg += `-------------------------\n:clipboard: _全メール一覧_\n`;
  emails.slice(0, 20).forEach((email, i) => {
    const sender = extractSenderName(email.from);
    msg += `${i + 1}. _${email.subject}_\n　差出人: ${sender}\n　:link: <${getMailLink(email.id)}|メールを開く>\n`;
  });

  // アクション推奨
  msg += `━━━━━━━━━━━━━━━━━━
:zap: _今日のアクション推奨_\n`;
  let actionNum = 1;
  if (categories.urgent.length > 0) {
    msg += `${actionNum++}. :red_circle: 緊急メールを確認してください（${categories.urgent.length}件）\n`;
  }
  if (categories.events.length > 0) {
    msg += `${actionNum++}. :date: イベント・リマインダーを確認してください（${categories.events.length}件）\n`;
  }
  if (actionNum === 1) {
    msg += `1. :white_check_mark: 緊急のメールはありません\n`;
  }

  msg += `━━━━━━━━━━━━━━━━━━
:robot_face: _このダイジェストは毎朝8:00に自動送信されます_`;

  return msg;
}

/**
 * ダイジェストをSlackに送信
 */
async function sendDigest() {
  const channel = process.env.SLACK_CHANNEL || "#general";
  const mentionUserId = process.env.SLACK_MENTION_USER;

  console.log(`[${new Date().toISOString()}] ダイジェスト送信開始...`);

  const slack = new WebClient(process.env.SLACK_BOT_TOKEN);

  try {
    const emails = await fetchUnreadEmails();
    console.log(`取得したメール数: ${emails.length}`);

    if (emails.length === 0) {
      const noMailMsg = `:mailbox: おはようございます！\n今日の未読メールは0件です。`;
      await slack.chat.postMessage({ channel, text: noMailMsg });
      console.log("メールなし - 完了");
      return;
    }

    const categories = categorizeEmails(emails);
    let message = formatDigest(emails, categories);

    if (mentionUserId) {
      message = `<@${mentionUserId}> ${message}`;
    }

    await slack.chat.postMessage({ channel, text: message });
    console.log("ダイジェスト送信完了");
  } catch (error) {
    console.error("エラー:", error.message);
    await slack.chat.postMessage({
      channel,
      text: `:warning: メールダイジェストの送信に失敗しました: ${error.message}`,
    });
  }
}

module.exports = { sendDigest, formatDigest };
