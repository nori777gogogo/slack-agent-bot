const cron = require("node-cron");
const { sendDigest } = require("./digest");

// タイムゾーン設定（日本時間）
const TIMEZONE = "Asia/Tokyo";

// 毎朝8:00に実行
const SCHEDULE = "0 8 * * *";

console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("📧 メールダイジェスト スケジューラー起動");
console.log(`⏰ スケジュール: 毎日 8:00 (${TIMEZONE})`);
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

// 環境変数チェック
const requiredEnvs = [
  "SLACK_BOT_TOKEN",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_REFRESH_TOKEN",
];

const missingEnvs = requiredEnvs.filter((env) => !process.env[env]);
if (missingEnvs.length > 0) {
  console.error("❌ 必要な環境変数が設定されていません:");
  missingEnvs.forEach((env) => console.error(`   - ${env}`));
  process.exit(1);
}

console.log("✅ 環境変数チェック完了");
console.log(`📢 投稿先チャンネル: ${process.env.SLACK_CHANNEL || "#general"}`);
if (process.env.SLACK_MENTION_USER) {
  console.log(`👤 メンション先: <@${process.env.SLACK_MENTION_USER}>`);
}

// スケジュール登録
cron.schedule(
  SCHEDULE,
  async () => {
    console.log(`\n[${new Date().toISOString()}] スケジュール実行開始`);
    try {
      await sendDigest();
    } catch (error) {
      console.error("スケジュール実行エラー:", error);
    }
  },
  {
    timezone: TIMEZONE,
  }
);

console.log("\n🚀 スケジューラー稼働中... (Ctrl+C で停止)");

// 即時実行オプション
if (process.argv.includes("--now")) {
  console.log("\n⚡ 即時実行モード");
  sendDigest().catch(console.error);
}
