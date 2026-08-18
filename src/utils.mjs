import { Colors } from "discord.js";
import {
  VALID_AUDIT_LANGUAGES,
  VALID_BOT_LANGUAGES,
  VALID_CHAINS,
} from "./constants.mjs";

const EVM_RE = /^0x[a-fA-F0-9]{40}$/;
const SOLANA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM_GLOBAL_RE = /\b0x[a-fA-F0-9]{40}\b/g;
const SOLANA_GLOBAL_RE =
  /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])/g;

export function normalizeAuditLanguage(value) {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  return VALID_AUDIT_LANGUAGES.includes(normalized) ? normalized : "en";
}

export function normalizeBotLanguage(value) {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  return VALID_BOT_LANGUAGES.includes(normalized) ? normalized : "en";
}

export function normalizeSmartChain(value) {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!normalized || normalized === "null") return null;

  const aliases = {
    eth: "ethereum",
    ethereum: "ethereum",
    polygon: "polygon",
    matic: "polygon",
    base: "base",
    bnb: "bsc",
    bsc: "bsc",
    "bnb chain": "bsc",
    arbitrum: "arbitrum",
    avax: "avalanche",
    avalanche: "avalanche",
    optimism: "optimism",
    op: "optimism",
    sol: "solana",
    solana: "solana",
  };

  const chain = aliases[normalized];
  return VALID_CHAINS.includes(chain) ? chain : null;
}

export function normalizeOptionalText(value, maxLength) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "null") return null;
  return trimmed.slice(0, maxLength);
}

export function normalizeComparable(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^\$/, "")
    .replace(/[^a-z0-9]/g, "");
}

export function clampNumber(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function isPlausibleAddress(addr) {
  return EVM_RE.test(addr) || SOLANA_RE.test(addr);
}

export function extractAddresses(content) {
  const found = new Set();

  for (const match of content.matchAll(EVM_GLOBAL_RE)) {
    found.add(match[0]);
  }

  for (const match of content.matchAll(SOLANA_GLOBAL_RE)) {
    const address = match[0];
    if (isPlausibleAddress(address)) found.add(address);
  }

  return [...found];
}

export function capitalize(str) {
  return String(str ?? "").charAt(0).toUpperCase() + String(str ?? "").slice(1);
}

export function fmtNumber(n) {
  if (n === undefined || n === null || Number.isNaN(Number(n))) return "N/A";
  return Number(n).toLocaleString("en-US");
}

export function fmtUsd(n) {
  if (n === undefined || n === null || Number.isNaN(Number(n))) return "N/A";
  return Number(n).toLocaleString("en-US", {
    maximumFractionDigits: 0,
  });
}

export function scoreColor(score) {
  if (score >= 75) return Colors.Green;
  if (score >= 50) return Colors.Yellow;
  if (score >= 30) return Colors.Orange;
  return Colors.Red;
}

export function scoreEmoji(score) {
  if (score >= 75) return "✅";
  if (score >= 50) return "⚠️";
  if (score >= 30) return "🚨";
  return "☠️";
}

export function flag(condition, whenTrue, whenFalse) {
  return condition ? whenTrue : whenFalse;
}

export function categoryRank(cat) {
  return { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }[cat] ?? 4;
}

export function riskEmoji(cat) {
  return (
    {
      CRITICAL: "🚨",
      HIGH: "⚠️",
      MEDIUM: "🟡",
      LOW: "ℹ️",
    }[cat] ?? "•"
  );
}

export function apiErrorToMessage(err) {
  const msg = err?.message ?? "Unknown error";
  if (err?.status === 401) return "Invalid or missing API key.";
  if (err?.status === 402) return "API credits required for this scan.";
  if (err?.status === 429) return "Rate limit exceeded. Try again soon.";
  return msg;
}
