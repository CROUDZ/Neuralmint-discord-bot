import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SMART_AUTOSCAN_TRIAL_MESSAGES } from "./constants.mjs";
import { normalizeAuditLanguage, normalizeBotLanguage } from "./utils.mjs";

const CONFIG_PATH = new URL("../autoscan-config.json", import.meta.url);
const BOT_DIR = dirname(fileURLToPath(CONFIG_PATH));

export async function createAutoscanStore({
  defaultAuditLanguage = "en",
  defaultBotLanguage = defaultAuditLanguage,
} = {}) {
  const config = await loadAutoscanConfig();
  return new AutoscanStore(
    config,
    normalizeAuditLanguage(defaultAuditLanguage),
    normalizeBotLanguage(defaultBotLanguage),
  );
}

export class AutoscanStore {
  constructor(config, defaultAuditLanguage, defaultBotLanguage) {
    this.config = config;
    this.defaultAuditLanguage = defaultAuditLanguage;
    this.defaultBotLanguage = defaultBotLanguage;
  }

  defaultGuildConfig() {
    return {
      enabled: false,
      channelIds: [],
      smartEnabled: false,
      smartCredits: 0,
      auditLanguage: this.defaultAuditLanguage,
      botLanguage: this.defaultBotLanguage,
    };
  }

  getGuildConfig(guildId) {
    return normalizeGuildConfig(
      this.config.guilds[guildId] ?? this.defaultGuildConfig(),
      this.defaultAuditLanguage,
      this.defaultBotLanguage,
    );
  }

  async setGuildConfig(guildId, guildConfig) {
    this.config.guilds[guildId] = normalizeGuildConfig(
      guildConfig,
      this.defaultAuditLanguage,
      this.defaultBotLanguage,
    );
    await this.save();
  }

  async addSmartCredits(guildId, credits) {
    const current = this.getGuildConfig(guildId);
    current.smartCredits += Math.max(0, Math.floor(Number(credits) || 0));
    await this.setGuildConfig(guildId, current);
    return current;
  }

  async grantSmartTrialIfEligible(guildId) {
    if (!Array.isArray(this.config.smartTrialGuildIds)) {
      this.config.smartTrialGuildIds = [];
    }

    if (this.config.smartTrialGuildIds.includes(guildId)) return false;

    const current = this.getGuildConfig(guildId);
    current.smartCredits += SMART_AUTOSCAN_TRIAL_MESSAGES;
    this.config.guilds[guildId] = current;
    this.config.smartTrialGuildIds.push(guildId);
    await this.save();
    return true;
  }

  async consumeSmartCredit(guildId) {
    const current = this.getGuildConfig(guildId);
    if (current.smartCredits <= 0) return false;
    current.smartCredits -= 1;
    await this.setGuildConfig(guildId, current);
    return true;
  }

  async save() {
    await mkdir(BOT_DIR, { recursive: true });
    await writeFile(
      CONFIG_PATH,
      JSON.stringify(this.config, null, 2) + "\n",
      "utf8",
    );
    await chmod(CONFIG_PATH, 0o600);
  }
}

export function addChannelId(guildConfig, channelId) {
  guildConfig.channelIds = [...new Set([...guildConfig.channelIds, channelId])];
}

export function normalizeGuildConfig(
  value,
  defaultAuditLanguage = "en",
  defaultBotLanguage = defaultAuditLanguage,
) {
  return {
    enabled: Boolean(value?.enabled),
    channelIds: Array.isArray(value?.channelIds)
      ? [...new Set(value.channelIds.filter(Boolean))]
      : [],
    smartEnabled: Boolean(value?.smartEnabled),
    smartCredits: Math.max(0, Math.floor(Number(value?.smartCredits) || 0)),
    auditLanguage: normalizeAuditLanguage(
      value?.auditLanguage ?? defaultAuditLanguage,
    ),
    botLanguage: normalizeBotLanguage(value?.botLanguage ?? defaultBotLanguage),
  };
}

async function loadAutoscanConfig() {
  try {
    const raw = await readFile(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return {
      guilds:
        parsed.guilds && typeof parsed.guilds === "object" ? parsed.guilds : {},
      smartTrialGuildIds: Array.isArray(parsed.smartTrialGuildIds)
        ? parsed.smartTrialGuildIds.filter((id) => typeof id === "string")
        : [],
    };
  } catch (err) {
    if (err?.code !== "ENOENT") {
      console.warn(
        "[autoscan] Failed to read config, starting with empty config:",
        err.message,
      );
    }
    return { guilds: {}, smartTrialGuildIds: [] };
  }
}
