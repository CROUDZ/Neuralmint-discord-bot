import {
  Client,
  Colors,
  EmbedBuilder,
  GatewayIntentBits,
  MessageFlags,
  REST,
  Routes,
} from "discord.js";
import {
  AUTOSCAN_ADDRESS_COOLDOWN_MS,
  AUTOSCAN_MAX_ADDRESSES_PER_MESSAGE,
  SMART_AUTOSCAN_TRIAL_MESSAGES,
} from "./src/constants.mjs";
import { env, validateRequiredEnv } from "./src/env.mjs";
import { buildSlashCommands } from "./src/commands.mjs";
import {
  addChannelId,
  createAutoscanStore,
} from "./src/autoscan-store.mjs";
import {
  autoscanStatusEmbed,
  buildDocsEmbedPages,
  buildScanEmbed,
  errorEmbed,
  successEmbed,
} from "./src/embeds.mjs";
import {
  apiErrorToMessage,
  extractAddresses,
  isPlausibleAddress,
  normalizeBotLanguage,
  normalizeAuditLanguage,
} from "./src/utils.mjs";
import {
  createNeuralMintApi,
  isMissingChainError,
} from "./src/neuralmint-api.mjs";
import { createSmartExtractor } from "./src/smart-extractor.mjs";
import { t } from "./src/i18n.mjs";

validateRequiredEnv();

const autoscanStore = await createAutoscanStore({
  defaultAuditLanguage: env.defaultBotLanguage,
  defaultBotLanguage: env.defaultBotLanguage,
});
const neuralmintApi = createNeuralMintApi({
  neuralmintUrl: env.neuralmintUrl,
  apiKey: env.neuralmintApiKey,
});
const smartExtractor = createSmartExtractor({
  apiKey: env.openAiApiKey,
  model: env.smartAutoscanModel,
});
const { commands } = buildSlashCommands();

const embedContext = {
  neuralmintUrl: env.neuralmintUrl,
  messageAutoscanEnabled: env.messageAutoscanEnabled,
  openAiConfigured: Boolean(env.openAiApiKey),
  smartAutoscanModel: env.smartAutoscanModel,
  botLanguage: env.defaultBotLanguage,
};

const autoscanCooldowns = new Map();
const autoscanEmptyContentWarnings = new Set();

await registerSlashCommands();

const client = new Client({
  intents: buildClientIntents(),
});

let intentShutdownStarted = false;

client.on("shardError", (error) => {
  if (handleDisallowedIntentError(error)) return;
  console.error("[discord] Shard error:", error?.message ?? error);
});

client.on("error", (error) => {
  if (handleDisallowedIntentError(error)) return;
  console.error("[discord] Client error:", error?.message ?? error);
});

client.once("clientReady", () => {
  console.log(`[discord] Logged in as ${client.user.tag}`);
  if (!env.messageAutoscanEnabled) {
    console.warn(
      "[autoscan] Message listener disabled. Set DISCORD_MESSAGE_AUTOSCAN=true only after enabling Message Content Intent in Discord Developer Portal.",
    );
  } else {
    console.log("[autoscan] Message listener active");
  }
  client.user.setActivity("NeuralMint · /scan <token>", { type: 3 });
});

client.on("guildCreate", async (guild) => {
  try {
    const granted = await autoscanStore.grantSmartTrialIfEligible(guild.id);
    if (granted) {
      console.log(
        `[autoscan] Granted ${SMART_AUTOSCAN_TRIAL_MESSAGES} smart auto-scan messages to guild ${guild.id}`,
      );
    }
  } catch (err) {
    console.error(
      "[autoscan] Failed to grant smart auto-scan trial:",
      err?.message ?? String(err),
    );
  }
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "autoscan") {
    await handleAutoscanCommand(interaction);
    return;
  }

  if (interaction.commandName === "docs") {
    await handleDocsCommand(interaction);
    return;
  }

  if (interaction.commandName === "language") {
    await handleLanguageCommand(interaction);
    return;
  }

  if (interaction.commandName === "scan") {
    await handleScanCommand(interaction);
  }
});

if (env.messageAutoscanEnabled) {
  client.on("messageCreate", async (message) => {
    if (message.author.bot || !message.guildId) return;

    const content = String(message.content ?? "");
    if (!content.trim()) {
      warnAutoscanEmptyContent(message);
      return;
    }

    const listeningMatch = getAutoscanListeningMatch(message);
    if (!listeningMatch) return;

    const addresses = extractAddresses(content);
    if (addresses.length === 0) {
      try {
        await runSmartAutoscanIfEligible(message, content);
      } catch (err) {
        console.error(
          "[autoscan] Failed to run smart auto-scan:",
          err?.message ?? String(err),
        );
      }
      return;
    }

    const scanTargets = addresses
      .filter((address) =>
        shouldAutoscanAddress(message.guildId, message.channelId, address),
      )
      .slice(0, AUTOSCAN_MAX_ADDRESSES_PER_MESSAGE);

    for (const address of scanTargets) {
      try {
        await runAutoscan(message, address);
        markAutoscanAddress(message.guildId, message.channelId, address);
      } catch (err) {
        console.error(
          "[autoscan] Failed to run scan:",
          err?.message ?? String(err),
        );
      }
    }
  });
}

try {
  await client.login(env.discordToken);
} catch (error) {
  if (!handleDisallowedIntentError(error)) {
    console.error("[discord] Failed to login:", error?.message ?? error);
    process.exit(1);
  }
}

async function registerSlashCommands() {
  const rest = new REST({ version: "10" }).setToken(env.discordToken);

  try {
    await rest.put(Routes.applicationCommands(env.discordClientId), {
      body: commands.map((command) => command.toJSON()),
    });
    console.log("[discord] Global slash commands registered");
  } catch (err) {
    console.error("[discord] Failed to register commands:", err.message);
    process.exit(1);
  }
}

function buildClientIntents() {
  const intents = [GatewayIntentBits.Guilds];
  if (env.messageAutoscanEnabled) {
    intents.push(
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    );
  }
  return intents;
}

function isDisallowedIntentError(error) {
  const message = String(error?.message ?? error ?? "");
  return /disallowed intents|privileged intents|required intents|4014/i.test(
    message,
  );
}

function handleDisallowedIntentError(error) {
  if (!isDisallowedIntentError(error) || intentShutdownStarted) return false;
  intentShutdownStarted = true;
  console.error(
    [
      "[discord] Message Content Intent is not enabled or not approved for this bot.",
      "Disable auto-scan with DISCORD_MESSAGE_AUTOSCAN=false, or enable Message Content Intent in Discord Developer Portal > Bot > Privileged Gateway Intents.",
      "After changing the portal setting, restart the bot process.",
    ].join("\n"),
  );
  client.destroy();
  process.exitCode = 1;
  setTimeout(() => process.exit(1), 100);
  return true;
}

function getGuildBotLanguage(guildId) {
  return guildId
    ? autoscanStore.getGuildConfig(guildId).botLanguage
    : env.defaultBotLanguage;
}

function getEmbedContext(guildId) {
  return {
    ...embedContext,
    botLanguage: getGuildBotLanguage(guildId),
  };
}

async function handleDocsCommand(interaction) {
  const section = interaction.options.getString("section") ?? "all";
  const config = interaction.guildId
    ? autoscanStore.getGuildConfig(interaction.guildId)
    : null;
  const pages = buildDocsEmbedPages(
    section,
    config,
    getEmbedContext(interaction.guildId),
  );

  await interaction.reply({
    embeds: pages[0],
    flags: MessageFlags.Ephemeral,
  });

  for (const page of pages.slice(1)) {
    await interaction.followUp({
      embeds: page,
      flags: MessageFlags.Ephemeral,
    });
  }
}

async function handleLanguageCommand(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({
      embeds: [
        errorEmbed(
          t(env.defaultBotLanguage, "serverOnlyTitle"),
          t(env.defaultBotLanguage, "serverOnlyDescription"),
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const language = normalizeBotLanguage(
    interaction.options.getString("value", true),
  );
  const current = autoscanStore.getGuildConfig(interaction.guildId);
  current.botLanguage = language;
  current.auditLanguage = language;
  await autoscanStore.setGuildConfig(interaction.guildId, current);

  await interaction.reply({
    embeds: [
      successEmbed(
        t(language, "languageUpdatedTitle"),
        t(language, "languageUpdatedDescription", { language }),
      ),
    ],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleScanCommand(interaction) {
  await interaction.deferReply();

  const botLanguage = getGuildBotLanguage(interaction.guildId);
  const tokenAddress = interaction.options.getString("token", true).trim();
  let chain = interaction.options.getString("chain") ?? null;
  const forceRescan = interaction.options.getBoolean("force") === true;
  const auditLanguage = normalizeAuditLanguage(
    interaction.options.getString("language") ?? botLanguage,
  );

  if (!isPlausibleAddress(tokenAddress)) {
    await interaction.editReply({
      embeds: [
        errorEmbed(
          t(botLanguage, "invalidAddressTitle"),
          t(botLanguage, "invalidAddressDescription"),
        ),
      ],
    });
    return;
  }

  try {
    if (!chain && !forceRescan) {
      try {
        const item = await neuralmintApi.scanToken(tokenAddress, null, {
          forceRescan: false,
          language: auditLanguage,
        });
        await interaction.editReply({
          embeds: [scanEmbed(item, interaction.guildId)],
        });
        return;
      } catch (err) {
        if (!isMissingChainError(err)) throw err;
      }
    }

    if (!chain) {
      chain = await neuralmintApi.detectChain(tokenAddress);
      if (!chain) {
        await interaction.editReply({
          embeds: [
            errorEmbed(
              t(botLanguage, "chainNotDetectedTitle"),
              t(botLanguage, "chainNotDetectedManual"),
            ),
          ],
        });
        return;
      }
    }

    const item = await neuralmintApi.scanToken(tokenAddress, chain, {
      forceRescan,
      language: auditLanguage,
    });
    await interaction.editReply({
      embeds: [scanEmbed(item, interaction.guildId)],
    });
  } catch (err) {
    await interaction.editReply({
      embeds: [errorEmbed(t(botLanguage, "scanFailedTitle"), apiErrorToMessage(err))],
    });
  }
}

async function handleAutoscanCommand(interaction) {
  const botLanguage = getGuildBotLanguage(interaction.guildId);

  if (!interaction.inGuild()) {
    await interaction.reply({
      embeds: [
        errorEmbed(
          t(botLanguage, "serverOnlyTitle"),
          t(botLanguage, "serverOnlyDescription"),
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const subcommand = interaction.options.getSubcommand();
  const guildId = interaction.guildId;
  const current = autoscanStore.getGuildConfig(guildId);

  if (subcommand === "status" || subcommand === "smart-status") {
    await interaction.reply({
      embeds: [autoscanStatusEmbed(current, getEmbedContext(guildId))],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (subcommand === "disable") {
    current.enabled = false;
    await autoscanStore.setGuildConfig(guildId, current);
    await replySuccess(
      interaction,
      t(botLanguage, "autoscanDisabledTitle"),
      t(botLanguage, "autoscanDisabledDescription"),
    );
    return;
  }

  if (subcommand === "language") {
    const language = normalizeBotLanguage(
      interaction.options.getString("value", true),
    );
    current.botLanguage = language;
    current.auditLanguage = language;
    await autoscanStore.setGuildConfig(guildId, current);
    await replySuccess(
      interaction,
      t(language, "languageUpdatedTitle"),
      t(language, "languageUpdatedDescription", { language }),
    );
    return;
  }

  if (subcommand === "smart-enable") {
    current.smartEnabled = true;
    await autoscanStore.setGuildConfig(guildId, current);
    const trialGranted = await autoscanStore.grantSmartTrialIfEligible(guildId);
    const updated = autoscanStore.getGuildConfig(guildId);
    await replySuccess(
      interaction,
      t(botLanguage, "smartAutoscanEnabledTitle"),
      [
        t(botLanguage, "smartAutoscanEnabledDescription"),
        trialGranted
          ? t(botLanguage, "smartAutoscanTrial", {
              credits: SMART_AUTOSCAN_TRIAL_MESSAGES,
            })
          : null,
        t(botLanguage, "smartAutoscanCredits", {
          credits: updated.smartCredits,
        }),
        env.openAiApiKey
          ? null
          : t(botLanguage, "smartAutoscanMissingKey"),
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return;
  }

  if (subcommand === "smart-disable") {
    current.smartEnabled = false;
    await autoscanStore.setGuildConfig(guildId, current);
    await replySuccess(
      interaction,
      t(botLanguage, "smartAutoscanDisabledTitle"),
      t(botLanguage, "smartAutoscanDisabledDescription"),
    );
    return;
  }

  const channel = getConfiguredChannel(interaction);
  if (!channel) {
    await interaction.reply({
      embeds: [
        errorEmbed(
          t(botLanguage, "channelRequiredTitle"),
          t(botLanguage, "channelRequiredDescription"),
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (subcommand === "enable") {
    current.enabled = true;
    addChannelId(current, channel.id);
    await autoscanStore.setGuildConfig(guildId, current);
    const channelLabel = formatChannelLabel(channel);
    const title = env.messageAutoscanEnabled
      ? t(botLanguage, "autoscanEnabledTitle")
      : t(botLanguage, "autoscanConfiguredTitle");
    const description = env.messageAutoscanEnabled
      ? t(botLanguage, "autoscanEnabledDescription", {
          channel: channelLabel,
        })
      : t(botLanguage, "autoscanConfiguredDescription", {
          channel: channelLabel,
        });
    await replySuccess(interaction, title, description);
    return;
  }

  if (subcommand === "add-channel") {
    addChannelId(current, channel.id);
    await autoscanStore.setGuildConfig(guildId, current);
    const channelLabel = formatChannelLabel(channel);
    const description = env.messageAutoscanEnabled
      ? t(botLanguage, "channelAddedDescription", { channel: channelLabel })
      : t(botLanguage, "channelSavedNoListener", { channel: channelLabel });
    await replySuccess(
      interaction,
      t(botLanguage, "channelAddedTitle"),
      description,
    );
    return;
  }

  if (subcommand === "remove-channel") {
    current.channelIds = current.channelIds.filter((id) => id !== channel.id);
    await autoscanStore.setGuildConfig(guildId, current);
    await replySuccess(
      interaction,
      t(botLanguage, "channelRemovedTitle"),
      t(botLanguage, "channelRemovedDescription", {
        channel: formatChannelLabel(channel),
      }),
    );
  }
}

async function replySuccess(interaction, title, description) {
  await interaction.reply({
    embeds: [successEmbed(title, description)],
    flags: MessageFlags.Ephemeral,
  });
}

async function runAutoscan(message, tokenAddress) {
  const guildConfig = autoscanStore.getGuildConfig(message.guildId);
  const botLanguage = guildConfig.botLanguage;
  const loading = await message.reply({
    embeds: [
      new EmbedBuilder()
        .setColor(Colors.Blue)
        .setTitle(t(botLanguage, "autoscanLoadingTitle"))
        .setDescription(
          t(botLanguage, "autoscanLoadingDescription", { tokenAddress }),
        )
        .setTimestamp(),
    ],
    allowedMentions: { repliedUser: false },
  });

  try {
    try {
      const item = await neuralmintApi.scanToken(tokenAddress, null, {
        forceRescan: false,
        language: botLanguage,
      });
      await loading.edit({ embeds: [scanEmbed(item, message.guildId)] });
      return;
    } catch (err) {
      if (!isMissingChainError(err)) throw err;
    }

    const chain = await neuralmintApi.detectChain(tokenAddress);
    if (!chain) {
      await loading.edit({
        embeds: [
          errorEmbed(
            t(botLanguage, "chainNotDetectedTitle"),
            t(botLanguage, "chainNotDetectedAutoscan", { tokenAddress }),
          ),
        ],
      });
      return;
    }

    const item = await neuralmintApi.scanToken(tokenAddress, chain, {
      forceRescan: false,
      language: botLanguage,
    });
    await loading.edit({ embeds: [scanEmbed(item, message.guildId)] });
  } catch (err) {
    await loading.edit({
      embeds: [
        errorEmbed(t(botLanguage, "autoscanFailedTitle"), apiErrorToMessage(err)),
      ],
    });
  }
}

async function runSmartAutoscanIfEligible(message, content) {
  const guildConfig = autoscanStore.getGuildConfig(message.guildId);
  const botLanguage = guildConfig.botLanguage;
  if (!guildConfig.smartEnabled || guildConfig.smartCredits <= 0) return;

  if (!env.openAiApiKey) {
    console.warn(
      "[autoscan] Smart auto-scan is enabled but OPENAI_API_KEY is not configured.",
    );
    return;
  }

  const extraction = await smartExtractor.extract(content);
  if (!extraction) return;

  await autoscanStore.consumeSmartCredit(message.guildId);

  if (!extraction.shouldScan || extraction.confidence < 0.65) return;

  const catalogItem =
    await neuralmintApi.findSmartAutoscanCatalogItem(extraction);
  if (!catalogItem) return;

  if (
    !shouldAutoscanAddress(
      message.guildId,
      message.channelId,
      catalogItem.contractAddress,
    )
  ) {
    return;
  }

  const loading = await message.reply({
    embeds: [
      new EmbedBuilder()
        .setColor(Colors.Blue)
        .setTitle(t(botLanguage, "smartAutoscanLoadingTitle"))
        .setDescription(
          t(botLanguage, "smartAutoscanLoadingDescription", {
            token:
              catalogItem.tokenName ?? extraction.name ?? catalogItem.tokenSymbol,
          }),
        )
        .setTimestamp(),
    ],
    allowedMentions: { repliedUser: false },
  });

  try {
    const item = await neuralmintApi.scanToken(
      catalogItem.contractAddress,
      catalogItem.chain,
      {
        forceRescan: false,
        language: extraction.language,
      },
    );
    await loading.edit({ embeds: [scanEmbed(item, message.guildId)] });
    markAutoscanAddress(message.guildId, message.channelId, item.contractAddress);
  } catch (err) {
    await loading.edit({
      embeds: [
        errorEmbed(
          t(botLanguage, "smartAutoscanFailedTitle"),
          apiErrorToMessage(err),
        ),
      ],
    });
  }
}

function scanEmbed(item, guildId) {
  return buildScanEmbed(item, getEmbedContext(guildId));
}

function getConfiguredChannel(interaction) {
  return interaction.options.getChannel("channel") ?? interaction.channel;
}

function formatChannelLabel(channel) {
  return channel?.toString?.() ?? `<#${channel?.id}>`;
}

function getAutoscanCandidateChannelIds(message) {
  return [
    ...new Set(
      [message.channelId, message.channel?.parentId].filter(
        (id) => typeof id === "string" && id.length > 0,
      ),
    ),
  ];
}

function getAutoscanListeningMatch(message) {
  const cfg = autoscanStore.getGuildConfig(message.guildId);
  if (!cfg.enabled) return null;

  const candidateChannelIds = getAutoscanCandidateChannelIds(message);
  const matchedChannelId = candidateChannelIds.find((channelId) =>
    cfg.channelIds.includes(channelId),
  );

  return matchedChannelId ? { matchedChannelId, candidateChannelIds } : null;
}

function warnAutoscanEmptyContent(message) {
  const key = `${message.guildId}:${message.channelId}`;
  if (autoscanEmptyContentWarnings.has(key)) return;
  autoscanEmptyContentWarnings.add(key);
  console.warn(
    [
      "[autoscan] Received a message event without readable content.",
      `guild=${message.guildId}`,
      `channel=${message.channelId}`,
      "Check Message Content Intent in the Discord Developer Portal and the bot channel permissions.",
    ].join(" "),
  );
}

function shouldAutoscanAddress(guildId, channelId, address) {
  const key = autoscanCooldownKey(guildId, channelId, address);
  const last = autoscanCooldowns.get(key);
  return !last || Date.now() - last >= AUTOSCAN_ADDRESS_COOLDOWN_MS;
}

function markAutoscanAddress(guildId, channelId, address) {
  autoscanCooldowns.set(
    autoscanCooldownKey(guildId, channelId, address),
    Date.now(),
  );
}

function autoscanCooldownKey(guildId, channelId, address) {
  return `${guildId}:${channelId}:${address.toLowerCase()}`;
}
