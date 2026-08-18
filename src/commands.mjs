import {
  ApplicationIntegrationType,
  ChannelType,
  InteractionContextType,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { VALID_CHAINS } from "./constants.mjs";

export function buildSlashCommands() {
  const scanCommand = new SlashCommandBuilder()
    .setName("scan")
    .setDescription("Scan a token contract for rug pull risks via NeuralMint")
    .addStringOption((opt) =>
      opt
        .setName("token")
        .setDescription("Contract address to scan")
        .setRequired(true),
    )
    .addStringOption((opt) =>
      opt
        .setName("chain")
        .setDescription("Blockchain — auto-detected if omitted")
        .setRequired(false)
        .addChoices(
          ...VALID_CHAINS.map((chain) => ({
            name: chain.charAt(0).toUpperCase() + chain.slice(1),
            value: chain,
          })),
        ),
    )
    .addBooleanOption((opt) =>
      opt
        .setName("force")
        .setDescription("Force a fresh scan instead of using the catalog")
        .setRequired(false),
    )
    .addStringOption((opt) =>
      opt
        .setName("language")
        .setDescription("Audit language")
        .setRequired(false)
        .addChoices(
          { name: "English", value: "en" },
          { name: "Français", value: "fr" },
        ),
    );

  const autoscanCommand = new SlashCommandBuilder()
    .setName("autoscan")
    .setDescription("Configure automatic token scans in chat")
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName("enable")
        .setDescription("Enable automatic scans and listen to a channel")
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Channel to listen to — current channel if omitted")
            .setRequired(false)
            .addChannelTypes(ChannelType.GuildText),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("disable")
        .setDescription("Disable automatic scans for this server"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("add-channel")
        .setDescription("Add a channel to the automatic scan listener")
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Channel to listen to — current channel if omitted")
            .setRequired(false)
            .addChannelTypes(ChannelType.GuildText),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("remove-channel")
        .setDescription("Remove a channel from the automatic scan listener")
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Channel to remove — current channel if omitted")
            .setRequired(false)
            .addChannelTypes(ChannelType.GuildText),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("status").setDescription("Show automatic scan configuration"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("smart-enable")
        .setDescription("Enable AI-assisted auto-scan fallback for this server"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("smart-disable")
        .setDescription("Disable AI-assisted auto-scan fallback for this server"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("smart-status")
        .setDescription("Show AI-assisted auto-scan credits and state"),
    );

  const docsCommand = new SlashCommandBuilder()
    .setName("docs")
    .setDescription("Show the NeuralMint Discord bot documentation")
    .addStringOption((opt) =>
      opt
        .setName("section")
        .setDescription("Documentation section to display")
        .setRequired(false)
        .addChoices(
          { name: "All", value: "all" },
          { name: "Scan", value: "scan" },
          { name: "Auto-scan", value: "autoscan" },
          { name: "Smart auto-scan", value: "smart" },
          { name: "Configuration", value: "config" },
          { name: "Troubleshooting", value: "troubleshooting" },
          { name: "Data and privacy", value: "privacy" },
        ),
    );

  const languageCommand = new SlashCommandBuilder()
    .setName("language")
    .setDescription("Set the bot language for this server")
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((opt) =>
      opt
        .setName("value")
        .setDescription("Bot language")
        .setRequired(true)
        .addChoices(
          { name: "English", value: "en" },
          { name: "Français", value: "fr" },
        ),
    );

  return {
    scanCommand,
    autoscanCommand,
    docsCommand,
    languageCommand,
    commands: [scanCommand, autoscanCommand, docsCommand, languageCommand],
  };
}
