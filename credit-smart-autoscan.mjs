import { createAutoscanStore } from "./src/autoscan-store.mjs";

const guildId = String(process.argv[2] ?? "").trim();
const credits = Math.floor(Number(process.argv[3] ?? 0));

if (!/^\d{12,24}$/.test(guildId) || !Number.isFinite(credits) || credits <= 0) {
  console.error(
    "Usage: node discord-bot/credit-smart-autoscan.mjs <guildId> <credits>",
  );
  process.exit(1);
}

const store = await createAutoscanStore({ defaultAuditLanguage: "en" });
const guild = await store.addSmartCredits(guildId, credits);

console.log(
  `Added ${credits} smart auto-scan credits to guild ${guildId}. Balance: ${guild.smartCredits}`,
);
