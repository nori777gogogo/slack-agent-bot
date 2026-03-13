const { google } = require("googleapis");

/**
 * Gmail API クライアントを作成
 * 環境変数:
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN
 */
function createGmailClient() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );
  oauth2Client.setCredentials({
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
  });
  return google.gmail({ version: "v1", auth: oauth2Client });
}

/**
 * 過去24時間の未読メールを取得
 */
async function fetchUnreadEmails() {
  const gmail = createGmailClient();
  const oneDayAgo = Math.floor(Date.now() / 1000) - 86400;

  const res = await gmail.users.messages.list({
    userId: "me",
    q: `is:unread after:${oneDayAgo}`,
    maxResults: 50,
  });

  const messages = res.data.messages || [];
  const emails = [];

  for (const msg of messages) {
    const detail = await gmail.users.messages.get({
      userId: "me",
      id: msg.id,
      format: "metadata",
      metadataHeaders: ["From", "Subject", "Date"],
    });

    const headers = detail.data.payload.headers;
    const getHeader = (name) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ||
      "";

    emails.push({
      id: msg.id,
      from: getHeader("From"),
      subject: getHeader("Subject"),
      date: getHeader("Date"),
      snippet: detail.data.snippet,
      labelIds: detail.data.labelIds || [],
    });
  }

  return emails;
}

/**
 * メールをカテゴリに分類
 */
function categorizeEmails(emails) {
  const categories = {
    urgent: [], // 緊急・要対応
    events: [], // イベント・リマインダー
    news: [], // ニュース・情報
    promotions: [], // プロモーション
    social: [], // ソーシャル
  };

  const urgentKeywords = [
    "締切",
    "期限",
    "緊急",
    "重要",
    "至急",
    "残り",
    "deadline",
    "urgent",
    "申告",
  ];
  const eventKeywords = [
    "イベント",
    "開催",
    "予約",
    "リマインダー",
    "セミナー",
    "ホテル",
    "event",
    "reminder",
  ];
  const newsKeywords = [
    "ニュース",
    "新着",
    "速報",
    "更新",
    "Qiita",
    "TECH",
    "株式",
    "news",
  ];
  const socialKeywords = [
    "Instagram",
    "Facebook",
    "Twitter",
    "LinkedIn",
    "ストーリー",
    "知り合い",
    "OpenWork",
  ];

  for (const email of emails) {
    const text = `${email.from} ${email.subject} ${email.snippet}`.toLowerCase();
    const labels = email.labelIds.map((l) => l.toLowerCase());

    if (labels.includes("category_promotions")) {
      categories.promotions.push(email);
    } else if (labels.includes("category_social")) {
      categories.social.push(email);
    } else if (urgentKeywords.some((k) => text.includes(k.toLowerCase()))) {
      categories.urgent.push(email);
    } else if (eventKeywords.some((k) => text.includes(k.toLowerCase()))) {
      categories.events.push(email);
    } else if (newsKeywords.some((k) => text.includes(k.toLowerCase()))) {
      categories.news.push(email);
    } else if (socialKeywords.some((k) => text.includes(k.toLowerCase()))) {
      categories.social.push(email);
    } else {
      categories.news.push(email);
    }
  }

  return categories;
}

/**
 * 送信者名を抽出（"Name <email>" → "Name"）
 */
function extractSenderName(from) {
  const match = from.match(/^(.+?)\s*<.+>$/);
  return match ? match[1].replace(/"/g, "") : from.split("@")[0];
}

module.exports = {
  fetchUnreadEmails,
  categorizeEmails,
  extractSenderName,
};
