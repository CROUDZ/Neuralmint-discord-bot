import { config } from "dotenv";
import { normalizeAuditLanguage, normalizeBotLanguage } from "./utils.mjs";

config({ path: new URL("../.env", import.meta.url).pathname });

export const env = {
  discordToken: process.env.DISCORD_TOKEN,
  discordClientId: process.env.DISCORD_CLIENT_ID,
  neuralmintUrl: (process.env.NEURALMINT_URL ?? "").replace(/\/$/, ""),
  neuralmintApiKey: process.env.NEURALMINT_API_KEY,
  messageAutoscanEnabled: process.env.DISCORD_MESSAGE_AUTOSCAN === "true",
  openAiApiKey: process.env.OPENAI_API_KEY,
  smartAutoscanModel:
    process.env.DISCORD_SMART_AUTOSCAN_MODEL || "gpt-5.4-mini",
  defaultScanLanguage: normalizeAuditLanguage(process.env.DISCORD_SCAN_LANGUAGE),
  defaultBotLanguage: normalizeBotLanguage(
    process.env.DISCORD_BOT_LANGUAGE ?? process.env.DISCORD_SCAN_LANGUAGE,
  ),
};

export function validateRequiredEnv() {
  const missing = [
    ["DISCORD_TOKEN", env.discordToken],
    ["DISCORD_CLIENT_ID", env.discordClientId],
    ["NEURALMINT_URL", env.neuralmintUrl],
    ["NEURALMINT_API_KEY", env.neuralmintApiKey],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0) {
    console.error(`[bot] Missing required env vars: ${missing.join(", ")}`);
    process.exit(1);
  }
}
