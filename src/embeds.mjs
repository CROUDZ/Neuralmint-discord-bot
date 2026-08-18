import { Colors, EmbedBuilder } from "discord.js";
import {
  AUTOSCAN_MAX_ADDRESSES_PER_MESSAGE,
  VALID_CHAINS,
} from "./constants.mjs";
import {
  capitalize,
  categoryRank,
  flag,
  fmtNumber,
  fmtUsd,
  riskEmoji,
  scoreColor,
  scoreEmoji,
} from "./utils.mjs";

export function buildScanEmbed(item, context) {
  const { neuralmintUrl } = context;
  const text = embedCopy(context);
  const score = Math.round(item.score ?? 0);
  const full = item.fullAudit ?? {};

  const embed = new EmbedBuilder()
    .setColor(scoreColor(score))
    .setTitle(
      `${item.tokenName ?? text.unknownToken} · ${item.tokenSymbol ?? "?"}`,
    )
    .setDescription(`${scoreEmoji(score)} ${text.safetyScore}: **${score} / 100**`)
    .setTimestamp(item.analyzedAt ? new Date(item.analyzedAt) : undefined)
    .setFooter({ text: "NeuralMint Rug Scanner" });

  embed.addFields({
    name: text.contract,
    value: `\`${item.contractAddress}\``,
    inline: false,
  });

  const aiSummary = scanAiSummary(full);
  if (aiSummary) {
    embed.addFields({
      name: text.aiSummary,
      value: truncateDiscordField(aiSummary, 1024),
      inline: false,
    });
  }

  embed.addFields(
    { name: text.chain, value: capitalize(item.chain ?? "?"), inline: true },
    { name: text.verdict, value: item.recommendation ?? "N/A", inline: true },
    {
      name: text.lossRisk24h,
      value:
        item.simulatedLoss24h !== undefined
          ? `${item.simulatedLoss24h.toFixed(1)}%`
          : "N/A",
      inline: true,
    },
  );

  if (full.contractAnalysis) {
    const ca = full.contractAnalysis;
    const buyTax = ca.maxTaxBuy ?? 0;
    const sellTax = ca.maxTaxSell ?? 0;
    embed.addFields({
      name: text.contractFlags,
      value: [
        flag(ca.isHoneypot, text.honeypotDetected, text.noHoneypot),
        flag(ca.hasMintFunction, text.hasMint, text.noMint),
        flag(ca.hasBlacklistFunction, text.hasBlacklist, text.noBlacklist),
        flag(!ca.isVerified, text.unverifiedSource, text.verifiedSource),
        flag(ca.hasHiddenOwner, text.hiddenOwner, text.noHiddenOwner),
        buyTax > 0 || sellTax > 0
          ? `💸 ${text.tax}: buy ${buyTax}% / sell ${sellTax}%`
          : text.noTaxes,
      ].join("\n"),
      inline: false,
    });
  }

  if (full.liquidityInfo) {
    const liq = full.liquidityInfo;
    const parts = [`$${fmtUsd(liq.totalLiquidityUsd)}`];
    parts.push(liq.isLocked ? text.locked : text.unlocked);
    if (liq.lpTokenBurned) parts.push(text.lpBurned);
    embed.addFields({
      name: text.liquidity,
      value: parts.join(" · "),
      inline: true,
    });
  }

  if (full.holderAnalysis) {
    const ha = full.holderAnalysis;
    embed.addFields({
      name: text.holders,
      value: `${fmtNumber(ha.totalHolders)} · ${text.top10}: ${(ha.top10Percent ?? 0).toFixed(1)}%`,
      inline: true,
    });
  }

  if (full.marketMetrics) {
    const mm = full.marketMetrics;
    embed.addFields({
      name: text.market,
      value: [
        mm.marketCapUsd ? `Cap: $${fmtUsd(mm.marketCapUsd)}` : null,
        mm.totalVolume24hUsd
          ? `Vol 24h: $${fmtUsd(mm.totalVolume24hUsd)}`
          : null,
        mm.avgPriceChange24h !== undefined
          ? `Δ24h: ${mm.avgPriceChange24h >= 0 ? "+" : ""}${mm.avgPriceChange24h.toFixed(2)}%`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
      inline: false,
    });
  }

  if (Array.isArray(full.risks) && full.risks.length > 0) {
    const sorted = [...full.risks].sort(
      (a, b) => categoryRank(a.category) - categoryRank(b.category),
    );
    const displayed = sorted
      .slice(0, 3)
      .map((risk) => `${riskEmoji(risk.category)} **${risk.title}**`);
    embed.addFields({
      name: `${text.topRisks} (${full.risks.length} ${text.total})`,
      value: displayed.join("\n"),
      inline: false,
    });
  }

  embed.setURL(`${neuralmintUrl}/rug-scanner?address=${item.contractAddress}`);

  return embed;
}

export function errorEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(Colors.Red)
    .setTitle(`❌ ${title}`)
    .setDescription(description)
    .setTimestamp();
}

export function successEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(Colors.Green)
    .setTitle(`✅ ${title}`)
    .setDescription(description)
    .setTimestamp();
}

export function autoscanStatusEmbed(config, context) {
  const text = embedCopy(context);
  const channels =
    config.channelIds.length > 0
      ? config.channelIds.map((id) => `<#${id}>`).join("\n")
      : text.noChannelsConfigured;

  return new EmbedBuilder()
    .setColor(config.enabled ? Colors.Green : Colors.Grey)
    .setTitle("NeuralMint Auto-scan")
    .setDescription(
      config.enabled
        ? text.autoscansEnabled
        : text.autoscansDisabled,
    )
    .addFields(
      {
        name: text.status,
        value: config.enabled ? text.enabled : text.disabled,
        inline: true,
      },
      {
        name: text.messageListener,
        value: context.messageAutoscanEnabled
          ? text.active
          : text.inactiveEnvDisabled,
        inline: true,
      },
      {
        name: text.smartAutoscan,
        value: config.smartEnabled ? text.enabled : text.disabled,
        inline: true,
      },
      {
        name: text.aiMessageCredits,
        value: `${config.smartCredits}`,
        inline: true,
      },
      {
        name: text.aiExtractor,
        value: context.openAiConfigured
          ? `${context.smartAutoscanModel}`
          : "Missing OPENAI_API_KEY",
        inline: true,
      },
      {
        name: text.defaultScanLanguage,
        value: config.botLanguage ?? context.botLanguage ?? "en",
        inline: true,
      },
      {
        name: text.botLanguage,
        value: config.botLanguage ?? context.botLanguage ?? "en",
        inline: true,
      },
      { name: text.channels, value: channels, inline: false },
    )
    .setTimestamp();
}

function embedLanguage(context) {
  return context?.botLanguage === "fr" ? "fr" : "en";
}

function embedCopy(context) {
  return EMBED_COPY[embedLanguage(context)];
}

const EMBED_COPY = {
  en: {
    unknownToken: "Unknown Token",
    safetyScore: "Safety score",
    contract: "Contract",
    aiSummary: "AI Summary",
    chain: "Chain",
    verdict: "Verdict",
    lossRisk24h: "24h Loss Risk",
    contractFlags: "Contract Flags",
    honeypotDetected: "🚨 Honeypot detected",
    noHoneypot: "✅ No honeypot",
    hasMint: "⚠️ Has mint function",
    noMint: "✅ No mint",
    hasBlacklist: "⚠️ Has blacklist",
    noBlacklist: "✅ No blacklist",
    unverifiedSource: "⚠️ Unverified source",
    verifiedSource: "✅ Verified source",
    hiddenOwner: "🚨 Hidden owner",
    noHiddenOwner: "✅ No hidden owner",
    tax: "Tax",
    noTaxes: "✅ No taxes detected",
    locked: "🔒 Locked",
    unlocked: "⚠️ Unlocked",
    lpBurned: "🔥 LP burned",
    liquidity: "Liquidity",
    holders: "Holders",
    top10: "Top 10",
    market: "Market",
    topRisks: "Top Risks",
    total: "total",
    noChannelsConfigured: "No channels configured.",
    autoscansEnabled: "Automatic scans are enabled.",
    autoscansDisabled: "Automatic scans are disabled.",
    status: "Status",
    enabled: "Enabled",
    disabled: "Disabled",
    messageListener: "Message Listener",
    active: "Active",
    inactiveEnvDisabled: "Inactive: process env disabled",
    smartAutoscan: "Smart Auto-scan",
    aiMessageCredits: "AI Message Credits",
    aiExtractor: "AI Extractor",
    auditLanguage: "Audit Language",
    defaultScanLanguage: "Default Scan Language",
    botLanguage: "Bot Language",
    channels: "Channels",
  },
  fr: {
    unknownToken: "Token inconnu",
    safetyScore: "Score de sécurité",
    contract: "Contrat",
    aiSummary: "Résumé IA",
    chain: "Blockchain",
    verdict: "Verdict",
    lossRisk24h: "Risque de perte 24h",
    contractFlags: "Signaux du contrat",
    honeypotDetected: "🚨 Honeypot détecté",
    noHoneypot: "✅ Aucun honeypot",
    hasMint: "⚠️ Fonction de mint présente",
    noMint: "✅ Aucun mint",
    hasBlacklist: "⚠️ Blacklist présente",
    noBlacklist: "✅ Aucune blacklist",
    unverifiedSource: "⚠️ Source non vérifiée",
    verifiedSource: "✅ Source vérifiée",
    hiddenOwner: "🚨 Owner caché",
    noHiddenOwner: "✅ Aucun owner caché",
    tax: "Taxe",
    noTaxes: "✅ Aucune taxe détectée",
    locked: "🔒 Verrouillée",
    unlocked: "⚠️ Non verrouillée",
    lpBurned: "🔥 LP brûlée",
    liquidity: "Liquidité",
    holders: "Holders",
    top10: "Top 10",
    market: "Marché",
    topRisks: "Risques principaux",
    total: "au total",
    noChannelsConfigured: "Aucun salon configuré.",
    autoscansEnabled: "Les scans automatiques sont activés.",
    autoscansDisabled: "Les scans automatiques sont désactivés.",
    status: "Statut",
    enabled: "Activé",
    disabled: "Désactivé",
    messageListener: "Écoute des messages",
    active: "Active",
    inactiveEnvDisabled: "Inactive : variable d'environnement désactivée",
    smartAutoscan: "Smart auto-scan",
    aiMessageCredits: "Crédits messages IA",
    aiExtractor: "Extracteur IA",
    auditLanguage: "Langue des audits",
    defaultScanLanguage: "Langue des scans par défaut",
    botLanguage: "Langue du bot",
    channels: "Salons",
  },
};

export function buildDocsEmbedPages(section, config, context) {
  return chunkDiscordEmbeds(buildDocsEmbeds(section, config, context));
}

function buildDocsEmbeds(section, config, context) {
  const requested = String(section ?? "all").toLowerCase();
  const sections = {
    scan: docsScanEmbed(config, context),
    autoscan: docsAutoscanEmbed(config, context),
    smart: docsSmartAutoscanEmbed(config, context),
    config: docsConfigEmbed(config, context),
    troubleshooting: docsTroubleshootingEmbed(context),
    privacy: docsPrivacyEmbed(context),
  };

  if (requested !== "all" && sections[requested]) {
    return [docsIntroEmbed(context), sections[requested]];
  }

  return [
    docsIntroEmbed(context),
    sections.scan,
    sections.autoscan,
    sections.smart,
    sections.config,
    sections.troubleshooting,
    sections.privacy,
  ];
}

function chunkDiscordEmbeds(embeds) {
  const pages = [];
  let current = [];
  let currentLength = 0;
  const maxMessageEmbedLength = 5_500;
  const maxEmbedsPerMessage = 10;

  for (const embed of embeds) {
    const embedLength = discordEmbedLength(embed);
    const wouldExceedLength =
      current.length > 0 &&
      currentLength + embedLength > maxMessageEmbedLength;
    const wouldExceedCount = current.length >= maxEmbedsPerMessage;

    if (wouldExceedLength || wouldExceedCount) {
      pages.push(current);
      current = [];
      currentLength = 0;
    }

    current.push(embed);
    currentLength += embedLength;
  }

  if (current.length > 0) pages.push(current);
  return pages.length > 0 ? pages : [[docsIntroEmbed({ botLanguage: "en" })]];
}

function discordEmbedLength(embed) {
  const data = embed.toJSON();
  let total = 0;

  total += String(data.title ?? "").length;
  total += String(data.description ?? "").length;
  total += String(data.footer?.text ?? "").length;
  total += String(data.author?.name ?? "").length;

  for (const field of data.fields ?? []) {
    total += String(field.name ?? "").length;
    total += String(field.value ?? "").length;
  }

  return total;
}

function docsIntroEmbed(context) {
  const fr = embedLanguage(context) === "fr";
  return new EmbedBuilder()
    .setColor(Colors.Blue)
    .setTitle(
      fr
        ? "Bot NeuralMint Rug Scanner · Documentation"
        : "NeuralMint Rug Scanner Bot · Documentation",
    )
    .setDescription(
      fr
        ? [
            "Ce bot scanne les cryptos avec le Rug Scanner NeuralMint et peut surveiller automatiquement les messages du serveur.",
            "Utilise `/docs section:<section>` pour ouvrir un seul sujet.",
          ].join("\n")
        : [
            "This bot scans crypto tokens with the NeuralMint Rug Scanner and can monitor server messages automatically.",
            "Use `/docs section:<section>` to open one topic only.",
          ].join("\n"),
    )
    .addFields(
      {
        name: fr ? "Commandes principales" : "Main Commands",
        value: fr
          ? [
              "`/scan` — scanne une adresse de token.",
              "`/autoscan` — configure les scans automatiques du serveur.",
              "`/language` — configure la langue du bot pour ce serveur.",
              "`/docs` — affiche cette documentation.",
            ].join("\n")
          : [
              "`/scan` — scan one token address.",
              "`/autoscan` — configure automatic scans for a server.",
              "`/language` — configure the bot language for this server.",
              "`/docs` — show this documentation.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Blockchains supportées" : "Supported Chains",
        value: VALID_CHAINS.map(capitalize).join(", "),
        inline: false,
      },
    )
    .setTimestamp();
}

function docsScanEmbed(config, context) {
  const fr = embedLanguage(context) === "fr";
  return new EmbedBuilder()
    .setColor(Colors.Green)
    .setTitle(fr ? "/scan · Scan manuel" : "/scan · Manual Token Scan")
    .setDescription(
      fr
        ? "Utilise cette commande quand tu as déjà une adresse de token."
        : "Use this command when you already have a token address.",
    )
    .addFields(
      {
        name: fr ? "Syntaxe" : "Syntax",
        value:
          "`/scan token:<address> chain:<optional> force:<true|false> language:<fr|en>`",
        inline: false,
      },
      {
        name: fr ? "Paramètres" : "Parameters",
        value: fr
          ? [
              "`token` — obligatoire. Contrat EVM `0x...` ou adresse Solana.",
              "`chain` — optionnel. À utiliser si la détection automatique échoue.",
              "`force` — optionnel. `true` force un nouveau scan au lieu d'utiliser le catalogue.",
              "`language` — optionnel. `fr` ou `en` pour le texte de l'audit.",
            ].join("\n")
          : [
              "`token` — required. EVM `0x...` contract or Solana address.",
              "`chain` — optional. Use it when auto-detection fails.",
              "`force` — optional. `true` forces a fresh scan instead of using the catalog.",
              "`language` — optional. `fr` or `en` for the audit text.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Comportement par défaut" : "Default Behavior",
        value: fr
          ? [
              "Sans `force:true`, le bot demande d'abord à l'API d'utiliser le catalogue si possible.",
              "Si le token existe déjà dans le catalogue, la réponse doit être rapide.",
              "Si la blockchain manque et que le catalogue ne répond pas, le bot tente une détection de chain.",
            ].join("\n")
          : [
              "Without `force:true`, the bot asks the API for `catalog-if-available` first.",
              "If the token already exists in the catalog, the answer should be fast.",
              "If the chain is missing and the catalog cannot answer, the bot tries chain detection.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Exemples" : "Examples",
        value: [
          "`/scan token:0x... language:fr`",
          "`/scan token:0x... chain:base language:fr`",
          "`/scan token:... force:true language:en`",
        ].join("\n"),
        inline: false,
      },
      {
        name: fr
          ? "Langue par défaut du serveur"
          : "Current Server Default Language",
        value: config ? `\`${config.botLanguage}\`` : "`en`",
        inline: true,
      },
    );
}

function docsAutoscanEmbed(config, context) {
  const fr = embedLanguage(context) === "fr";
  return new EmbedBuilder()
    .setColor(Colors.Blue)
    .setTitle(
      fr
        ? "/autoscan · Scan automatique d'adresses"
        : "/autoscan · Automatic Address Scan",
    )
    .setDescription(
      fr
        ? "L'auto-scan écoute les salons configurés et scanne les adresses de token envoyées par les utilisateurs."
        : "Auto-scan listens to configured server channels and scans token addresses posted by users.",
    )
    .addFields(
      {
        name: fr ? "Commandes admin" : "Admin Commands",
        value: fr
          ? [
              "`/autoscan enable channel:<optional>` — active l'écoute d'un salon.",
              "`/autoscan add-channel channel:<optional>` — ajoute un salon.",
              "`/autoscan remove-channel channel:<optional>` — retire un salon.",
              "`/autoscan disable` — désactive l'auto-scan du serveur.",
              "`/autoscan status` — affiche la configuration actuelle.",
              "`/language value:<fr|en>` — langue du bot, des scans manuels et de l'auto-scan classique.",
            ].join("\n")
          : [
              "`/autoscan enable channel:<optional>` — enable and listen to one channel.",
              "`/autoscan add-channel channel:<optional>` — add another channel.",
              "`/autoscan remove-channel channel:<optional>` — remove a channel.",
              "`/autoscan disable` — disable auto-scan for the server.",
              "`/autoscan status` — show current configuration.",
              "`/language value:<fr|en>` — bot, manual scan and regular auto-scan language.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Fonctionnement" : "How It Works",
        value: fr
          ? [
              "L'auto-scan classique passe en premier et cherche uniquement des adresses directes.",
              "Il supporte les adresses EVM et les adresses Solana base58.",
              `Il scanne jusqu'à ${AUTOSCAN_MAX_ADDRESSES_PER_MESSAGE} adresses par message.`,
              "Un cooldown évite les scans répétés de la même adresse dans le même salon.",
            ].join("\n")
          : [
              "The normal auto-scan runs first and only looks for direct token addresses.",
              "It supports EVM addresses and Solana base58 addresses.",
              `It scans up to ${AUTOSCAN_MAX_ADDRESSES_PER_MESSAGE} addresses per message.`,
              "A cooldown prevents repeated scans of the same address in the same channel.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Statut actuel" : "Current Status",
        value: config
          ? [
              `${fr ? "Statut" : "Status"}: ${config.enabled ? (fr ? "activé" : "enabled") : fr ? "désactivé" : "disabled"}`,
              `${fr ? "Salons" : "Channels"}: ${config.channelIds.length}`,
              `${fr ? "Langue du bot" : "Bot language"}: ${config.botLanguage}`,
            ].join("\n")
          : fr
            ? "Disponible uniquement dans un serveur."
            : "Available only inside a server.",
        inline: false,
      },
    );
}

function docsSmartAutoscanEmbed(config, context) {
  const fr = embedLanguage(context) === "fr";
  return new EmbedBuilder()
    .setColor(Colors.Purple)
    .setTitle(
      fr
        ? "/autoscan smart-enable · Auto-scan assisté par IA"
        : "/autoscan smart-enable · AI-Assisted Auto-scan",
    )
    .setDescription(
      fr
        ? "Le smart auto-scan est un fallback pour les messages qui mentionnent une crypto par son nom au lieu d'envoyer une adresse."
        : "Smart auto-scan is a fallback for messages that mention a crypto by name instead of posting an address.",
    )
    .addFields(
      {
        name: fr ? "Ordre d'exécution" : "Order of Execution",
        value: fr
          ? [
              "1. Le détecteur d'adresses classique passe en premier.",
              "2. Si aucune adresse n'est trouvée, l'extracteur IA analyse le message.",
              "3. Si un token précis est extrait, le bot cherche dans le catalogue NeuralMint.",
              "4. Si une correspondance fiable existe, le bot répond avec le scan.",
            ].join("\n")
          : [
              "1. The normal address detector runs first.",
              "2. If no address is found, the AI extractor analyzes the message.",
              "3. If it extracts a specific token, the bot searches the NeuralMint catalog.",
              "4. If a reliable catalog match exists, the bot replies with the scan.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Commandes" : "Commands",
        value: fr
          ? [
              "`/autoscan smart-enable` — active le fallback IA.",
              "`/autoscan smart-disable` — le désactive.",
              "`/autoscan smart-status` — affiche crédits, modèle, langues et salons.",
            ].join("\n")
          : [
              "`/autoscan smart-enable` — enable the AI fallback.",
              "`/autoscan smart-disable` — disable it.",
              "`/autoscan smart-status` — show credits, model, language and channels.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Langue" : "Language",
        value:
          fr
            ? "Le smart auto-scan détecte automatiquement la langue du message. Les messages français utilisent `fr`; le reste passe par défaut en `en`."
            : "Smart auto-scan detects the message language automatically. French messages use `fr`; everything else defaults to `en`.",
        inline: false,
      },
      {
        name: fr ? "Crédits" : "Credits",
        value: config
          ? [
              `Smart auto-scan: ${config.smartEnabled ? (fr ? "activé" : "enabled") : fr ? "désactivé" : "disabled"}`,
              `${fr ? "Crédits messages IA" : "AI message credits"}: ${config.smartCredits}`,
            ].join("\n")
          : fr
            ? "Chaque serveur peut recevoir une allocation d'essai quand le bot le rejoint."
            : "Each server can receive a trial allocation when the bot joins.",
        inline: false,
      },
    );
}

function docsConfigEmbed(config, context) {
  const fr = embedLanguage(context) === "fr";
  return new EmbedBuilder()
    .setColor(Colors.Gold)
    .setTitle(
      fr
        ? "Configuration serveur et runtime"
        : "Server and Runtime Configuration",
    )
    .setDescription(
      fr
        ? "Ces réglages expliquent ce qui doit être configuré hors commandes Discord."
        : "These settings explain what must be configured outside Discord commands.",
    )
    .addFields(
      {
        name: fr ? "Variables obligatoires" : "Required Environment",
        value: fr
          ? [
              "`DISCORD_TOKEN` — token du bot Discord.",
              "`DISCORD_CLIENT_ID` — ID de l'application Discord.",
              "`NEURALMINT_URL` — URL publique NeuralMint.",
              "`NEURALMINT_API_KEY` — clé API publique du rug scanner.",
            ].join("\n")
          : [
              "`DISCORD_TOKEN` — Discord bot token.",
              "`DISCORD_CLIENT_ID` — Discord application ID.",
              "`NEURALMINT_URL` — public NeuralMint URL.",
              "`NEURALMINT_API_KEY` — public rug scanner API key.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Variables auto-scan" : "Auto-scan Environment",
        value: fr
          ? [
              "`DISCORD_MESSAGE_AUTOSCAN=true` — active l'écoute des messages sur ce processus.",
              "`DISCORD_BOT_LANGUAGE=en|fr` — langue par défaut du bot au démarrage.",
              "`DISCORD_SCAN_LANGUAGE=en|fr` — ancien fallback, conservé pour compatibilité.",
              "`OPENAI_API_KEY` — nécessaire uniquement pour le smart auto-scan.",
              `\`DISCORD_SMART_AUTOSCAN_MODEL\` — défaut actuel : \`${context.smartAutoscanModel}\`.`,
            ].join("\n")
          : [
              "`DISCORD_MESSAGE_AUTOSCAN=true` — enables the message listener in this process.",
              "`DISCORD_BOT_LANGUAGE=en|fr` — default bot language at startup.",
              "`DISCORD_SCAN_LANGUAGE=en|fr` — legacy fallback kept for compatibility.",
              "`OPENAI_API_KEY` — required only for smart auto-scan.",
              `\`DISCORD_SMART_AUTOSCAN_MODEL\` — current default: \`${context.smartAutoscanModel}\`.`,
            ].join("\n"),
        inline: false,
      },
      {
        name: "Discord Developer Portal",
        value: fr
          ? [
              "Active `Message Content Intent` pour les scans automatiques.",
              "Invite le bot sur le serveur, pas seulement sur un profil utilisateur.",
              "Donne au bot les permissions de lire les messages et répondre dans les salons configurés.",
            ].join("\n")
          : [
              "Enable `Message Content Intent` for automatic scans.",
              "Invite the bot to the server, not only to a user profile.",
              "Give the bot permission to read messages and send replies in configured channels.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Serveur actuel" : "Current Server",
        value: config
          ? [
              `Auto-scan: ${config.enabled ? (fr ? "activé" : "enabled") : fr ? "désactivé" : "disabled"}`,
              `Smart auto-scan: ${config.smartEnabled ? (fr ? "activé" : "enabled") : fr ? "désactivé" : "disabled"}`,
              `${fr ? "Langue du bot" : "Bot language"}: ${config.botLanguage}`,
              `${fr ? "Langue de scan par défaut" : "Default scan language"}: ${config.botLanguage}`,
            ].join("\n")
          : fr
            ? "Lance `/docs` dans un serveur pour voir l'état spécifique au serveur."
            : "Run `/docs` inside a server to see server-specific state.",
        inline: false,
      },
    );
}

function docsTroubleshootingEmbed(context) {
  const fr = embedLanguage(context) === "fr";
  return new EmbedBuilder()
    .setColor(Colors.Orange)
    .setTitle(fr ? "Dépannage" : "Troubleshooting")
    .setDescription(
      fr
        ? "Problèmes fréquents et vérifications à faire."
        : "Common issues and the exact checks to run.",
    )
    .addFields(
      {
        name: fr
          ? "Commande slash absente ou ancienne"
          : "Slash Command Missing or Old",
        value: fr
          ? [
              "Redémarre le bot pour réenregistrer les commandes globales.",
              "`pm2 restart discord-bot --update-env`",
              "Les commandes globales Discord peuvent mettre un court délai à apparaître.",
            ].join("\n")
          : [
              "Restart the bot so global slash commands are re-registered.",
              "`pm2 restart discord-bot --update-env`",
              "Discord global command updates can take a short time to appear.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "L'auto-scan ne réagit pas" : "Auto-scan Does Not React",
        value: fr
          ? [
              "Vérifie `/autoscan status`.",
              "Vérifie que le salon actuel est listé.",
              "Vérifie `DISCORD_MESSAGE_AUTOSCAN=true`.",
              "Active Message Content Intent dans le Discord Developer Portal.",
              "Vérifie que le bot est installé sur le serveur.",
            ].join("\n")
          : [
              "Check `/autoscan status`.",
              "Verify the current channel is listed.",
              "Verify `DISCORD_MESSAGE_AUTOSCAN=true`.",
              "Enable Message Content Intent in the Discord Developer Portal.",
              "Make sure the bot is installed on the server.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Blockchain non détectée" : "Chain Not Detected",
        value: fr
          ? [
              "Utilise `/scan token:<address> chain:<chain>` manuellement.",
              "Si le token existe déjà dans le catalogue, l'API doit le retourner avant la détection de chain.",
            ].join("\n")
          : [
              "Use `/scan token:<address> chain:<chain>` manually.",
              "If the token is already in the catalog, the API should return it before chain detection.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Smart auto-scan sans réponse" : "Smart Auto-scan No Response",
        value: fr
          ? [
              "Vérifie `/autoscan smart-status`.",
              "Vérifie que les crédits sont supérieurs à zéro.",
              "Vérifie que `OPENAI_API_KEY` est configuré.",
              "Le bot répond seulement si la correspondance catalogue est fiable.",
            ].join("\n")
          : [
              "Check `/autoscan smart-status`.",
              "Verify credits are above zero.",
              "Verify `OPENAI_API_KEY` is configured.",
              "The bot only replies when the catalog match is reliable.",
            ].join("\n"),
        inline: false,
      },
    );
}

function docsPrivacyEmbed(context) {
  const fr = embedLanguage(context) === "fr";
  return new EmbedBuilder()
    .setColor(Colors.Grey)
    .setTitle(fr ? "Données et confidentialité" : "Data and Privacy")
    .setDescription(
      fr
        ? "Ce que le bot stocke et envoie pendant son fonctionnement."
        : "What the bot stores and sends while running.",
    )
    .addFields(
      {
        name: fr ? "Stocké localement" : "Stored Locally",
        value: fr
          ? [
              "`autoscan-config.json` stocke les IDs serveur, IDs salon configurés, état auto-scan, crédits smart, essai gratuit, langue du bot et langue d'audit.",
              "Le contenu des messages n'est pas stocké dans la config du bot Discord.",
            ].join("\n")
          : [
              "`autoscan-config.json` stores server IDs, configured channel IDs, auto-scan state, smart credits, trial eligibility, bot language and audit language.",
              "Message contents are not stored by the Discord bot config.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Envoyé à NeuralMint" : "Sent to NeuralMint",
        value: fr
          ? [
              "Les scans manuels et automatiques envoient l'adresse du token, la chain optionnelle, le mode de scan, le plan et la langue d'audit.",
              "Les résultats viennent de l'API publique NeuralMint Rug Scanner.",
            ].join("\n")
          : [
              "Manual and automatic scans send the token address, optional chain, scan mode, plan and audit language.",
              "Scan results come from the NeuralMint public Rug Scanner API.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Envoyé à OpenAI" : "Sent to OpenAI",
        value: fr
          ? [
              "Seul le smart auto-scan envoie le message Discord tronqué à OpenAI pour extraire le token.",
              "L'auto-scan classique par adresse n'appelle pas OpenAI.",
              "L'extracteur demande le nom du token, le symbole, la chain, la langue et la confiance.",
            ].join("\n")
          : [
              "Only smart auto-scan sends the trimmed Discord message text to OpenAI for token extraction.",
              "Normal address auto-scan does not call OpenAI.",
              "The extractor asks for token name, symbol, chain, language and confidence.",
            ].join("\n"),
        inline: false,
      },
      {
        name: fr ? "Note opérationnelle" : "Operational Note",
        value:
          fr
            ? "Garde `.env` secret et régénère immédiatement les clés API exposées si elles apparaissent dans un chat, des logs ou des captures."
            : "Keep `.env` secret and rotate exposed API keys immediately if they appear in chat, logs or screenshots.",
        inline: false,
      },
    );
}

function scanAiSummary(fullAudit) {
  const candidates = [
    fullAudit?.aiSummary,
    fullAudit?.aiEnhancedInsights?.narrative,
    fullAudit?.aiEnhancedInsights?.dataInterpretation,
  ];

  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const normalized = candidate.replace(/\s+/g, " ").trim();
    if (normalized) return normalized;
  }

  return "";
}

function truncateDiscordField(value, maxLength) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}
