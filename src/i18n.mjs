import { normalizeBotLanguage } from "./utils.mjs";

const COPY = {
  en: {
    invalidAddressTitle: "Invalid Address",
    invalidAddressDescription:
      "The address does not match any known format.\nExpected: EVM (`0x…` 42 chars) or Solana (base58, 32-44 chars).",
    chainNotDetectedTitle: "Chain Not Detected",
    chainNotDetectedManual:
      "Could not auto-detect the blockchain for this address.\nPlease retry with the `chain` option set manually.",
    chainNotDetectedAutoscan:
      "Could not auto-detect the blockchain for `{tokenAddress}`.\nUse `/scan` with the `chain` option if needed.",
    scanFailedTitle: "Scan Failed",
    autoscanFailedTitle: "Auto-scan Failed",
    smartAutoscanFailedTitle: "Smart Auto-scan Failed",
    serverOnlyTitle: "Server Only",
    serverOnlyDescription:
      "This command can only be configured inside a Discord server.",
    languageUpdatedTitle: "Bot Language Updated",
    languageUpdatedDescription:
      "The bot will now use `{language}` on this server. Manual scans and regular auto-scans will use this language by default. Smart auto-scan still detects the message language automatically.",
    autoscanDisabledTitle: "Auto-scan Disabled",
    autoscanDisabledDescription:
      "Automatic scans are disabled for this server.",
    autoscanLanguageUpdatedTitle: "Auto-scan Language Updated",
    autoscanLanguageUpdatedDescription:
      "Automatic scan audits will now use `{language}` for this server.",
    smartAutoscanEnabledTitle: "Smart Auto-scan Enabled",
    smartAutoscanEnabledDescription:
      "AI-assisted auto-scan fallback is enabled for this server.\nIt only runs when the regular address detector finds no token address in the message.",
    smartAutoscanTrial:
      "{credits} free AI-analyzed messages were added to this server.",
    smartAutoscanCredits: "Remaining AI message credits: {credits}.",
    smartAutoscanMissingKey:
      "OPENAI_API_KEY is missing on this process, so AI extraction will stay inactive until it is configured.",
    smartAutoscanDisabledTitle: "Smart Auto-scan Disabled",
    smartAutoscanDisabledDescription:
      "AI-assisted auto-scan fallback is disabled for this server. Existing credits are kept.",
    channelRequiredTitle: "Channel Required",
    channelRequiredDescription:
      "Please run this command in a text channel or pass a channel option.",
    autoscanEnabledTitle: "Auto-scan Enabled",
    autoscanConfiguredTitle: "Auto-scan Configured",
    autoscanEnabledDescription:
      "Automatic scans are enabled and listening in {channel}.",
    autoscanConfiguredDescription:
      "Automatic scans are configured for {channel}, but the message listener is disabled on this process.\nSet `DISCORD_MESSAGE_AUTOSCAN=true`, enable Message Content Intent in the Discord Developer Portal, then restart the bot.",
    channelAddedTitle: "Channel Added",
    channelAddedDescription: "Automatic scans will listen in {channel}.",
    channelSavedNoListener:
      "Channel {channel} is saved, but the message listener is disabled on this process.",
    channelRemovedTitle: "Channel Removed",
    channelRemovedDescription:
      "Automatic scans will no longer listen in {channel}.",
    autoscanLoadingTitle: "NeuralMint Auto-scan",
    autoscanLoadingDescription: "Scanning `{tokenAddress}`...",
    smartAutoscanLoadingTitle: "NeuralMint Smart Auto-scan",
    smartAutoscanLoadingDescription:
      "Detected **{token}** from this message. Loading the catalog scan...",
  },
  fr: {
    invalidAddressTitle: "Adresse invalide",
    invalidAddressDescription:
      "L'adresse ne correspond à aucun format connu.\nFormat attendu : contrat EVM (`0x…` 42 caractères) ou adresse Solana (base58, 32-44 caractères).",
    chainNotDetectedTitle: "Blockchain non détectée",
    chainNotDetectedManual:
      "Impossible de détecter automatiquement la blockchain pour cette adresse.\nRelance avec l'option `chain` définie manuellement.",
    chainNotDetectedAutoscan:
      "Impossible de détecter automatiquement la blockchain pour `{tokenAddress}`.\nUtilise `/scan` avec l'option `chain` si besoin.",
    scanFailedTitle: "Scan échoué",
    autoscanFailedTitle: "Auto-scan échoué",
    smartAutoscanFailedTitle: "Smart auto-scan échoué",
    serverOnlyTitle: "Serveur uniquement",
    serverOnlyDescription:
      "Cette commande ne peut être configurée que dans un serveur Discord.",
    languageUpdatedTitle: "Langue du bot mise à jour",
    languageUpdatedDescription:
      "Le bot utilisera maintenant `{language}` sur ce serveur. Les scans manuels et l'auto-scan classique utiliseront cette langue par défaut. Le smart auto-scan détecte toujours automatiquement la langue du message.",
    autoscanDisabledTitle: "Auto-scan désactivé",
    autoscanDisabledDescription:
      "Les scans automatiques sont désactivés pour ce serveur.",
    autoscanLanguageUpdatedTitle: "Langue des audits mise à jour",
    autoscanLanguageUpdatedDescription:
      "Les audits automatiques utiliseront maintenant `{language}` sur ce serveur.",
    smartAutoscanEnabledTitle: "Smart auto-scan activé",
    smartAutoscanEnabledDescription:
      "Le fallback d'auto-scan assisté par IA est activé pour ce serveur.\nIl se lance seulement si le détecteur classique ne trouve aucune adresse de token dans le message.",
    smartAutoscanTrial:
      "{credits} messages analysés par IA gratuits ont été ajoutés à ce serveur.",
    smartAutoscanCredits: "Crédits IA restants : {credits}.",
    smartAutoscanMissingKey:
      "OPENAI_API_KEY est absent sur ce processus, donc l'extraction IA restera inactive tant qu'il n'est pas configuré.",
    smartAutoscanDisabledTitle: "Smart auto-scan désactivé",
    smartAutoscanDisabledDescription:
      "Le fallback d'auto-scan assisté par IA est désactivé pour ce serveur. Les crédits existants sont conservés.",
    channelRequiredTitle: "Salon requis",
    channelRequiredDescription:
      "Lance cette commande dans un salon texte ou indique une option `channel`.",
    autoscanEnabledTitle: "Auto-scan activé",
    autoscanConfiguredTitle: "Auto-scan configuré",
    autoscanEnabledDescription:
      "Les scans automatiques sont activés et écoutent {channel}.",
    autoscanConfiguredDescription:
      "Les scans automatiques sont configurés pour {channel}, mais l'écoute des messages est désactivée sur ce processus.\nDéfinis `DISCORD_MESSAGE_AUTOSCAN=true`, active Message Content Intent dans le Discord Developer Portal, puis redémarre le bot.",
    channelAddedTitle: "Salon ajouté",
    channelAddedDescription:
      "Les scans automatiques écouteront maintenant {channel}.",
    channelSavedNoListener:
      "Le salon {channel} est enregistré, mais l'écoute des messages est désactivée sur ce processus.",
    channelRemovedTitle: "Salon retiré",
    channelRemovedDescription:
      "Les scans automatiques n'écouteront plus {channel}.",
    autoscanLoadingTitle: "Auto-scan NeuralMint",
    autoscanLoadingDescription: "Scan de `{tokenAddress}`...",
    smartAutoscanLoadingTitle: "Smart auto-scan NeuralMint",
    smartAutoscanLoadingDescription:
      "**{token}** a été détecté dans ce message. Chargement du scan du catalogue...",
  },
};

export function t(language, key, vars = {}) {
  const lang = normalizeBotLanguage(language);
  const template = COPY[lang]?.[key] ?? COPY.en[key] ?? key;
  return Object.entries(vars).reduce(
    (result, [name, value]) =>
      result.replaceAll(`{${name}}`, String(value ?? "")),
    template,
  );
}
