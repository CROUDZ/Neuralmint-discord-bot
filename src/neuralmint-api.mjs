import {
  BOT_USER_AGENT,
  DETECT_TIMEOUT_MS,
  SCAN_TIMEOUT_MS,
  SMART_AUTOSCAN_CATALOG_LIMIT,
} from "./constants.mjs";
import {
  normalizeAuditLanguage,
  normalizeComparable,
} from "./utils.mjs";

export function createNeuralMintApi({ neuralmintUrl, apiKey }) {
  return {
    detectChain: (address) => detectChain(neuralmintUrl, address),
    scanToken: (contractAddress, chain, options = {}) =>
      scanToken(neuralmintUrl, apiKey, contractAddress, chain, options),
    findSmartAutoscanCatalogItem: (extraction) =>
      findSmartAutoscanCatalogItem(neuralmintUrl, extraction),
  };
}

async function detectChain(neuralmintUrl, address) {
  try {
    const res = await fetch(`${neuralmintUrl}/api/detect-chain`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": BOT_USER_AGENT,
      },
      body: JSON.stringify({ contractAddress: address }),
      signal: AbortSignal.timeout(DETECT_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.chain ?? null;
  } catch {
    return null;
  }
}

async function scanToken(neuralmintUrl, apiKey, contractAddress, chain, options) {
  const forceRescan = options.forceRescan === true;
  const language = normalizeAuditLanguage(options.language);
  const body = {
    contractAddress,
    depth: "deep",
    plan: "premium",
    scanMode: forceRescan ? "force-rescan" : "catalog-if-available",
    language,
  };

  if (chain) body.chain = chain;

  const res = await fetch(`${neuralmintUrl}/api/public/rug-scanner/scan`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": BOT_USER_AGENT,
      "x-api-key": apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(SCAN_TIMEOUT_MS),
  });

  const data = await res.json();

  if (!res.ok) {
    const err = new Error(
      data.error?.message ?? data.message ?? `HTTP ${res.status}`,
    );
    err.code = data.error?.code ?? data.code;
    err.status = res.status;
    throw err;
  }

  return data.item;
}

async function findSmartAutoscanCatalogItem(neuralmintUrl, extraction) {
  const query = extraction.symbol || extraction.name;
  if (!query) return null;

  const params = new URLSearchParams({
    search: query,
    limit: String(SMART_AUTOSCAN_CATALOG_LIMIT),
    sortBy: "analyzedAt",
    sortDir: "desc",
  });
  if (extraction.chain) params.set("chain", extraction.chain);

  const res = await fetch(`${neuralmintUrl}/api/rug-scanner/catalog?${params}`, {
    headers: {
      "User-Agent": BOT_USER_AGENT,
    },
    signal: AbortSignal.timeout(DETECT_TIMEOUT_MS),
  });

  if (!res.ok) return null;

  const data = await res.json();
  const items = Array.isArray(data?.catalog?.items) ? data.catalog.items : [];
  if (items.length === 0) return null;

  const scored = items
    .map((item) => ({
      item,
      score: scoreSmartCatalogMatch(item, extraction),
    }))
    .filter((entry) => entry.score >= 60)
    .sort((a, b) => b.score - a.score);

  return scored[0]?.item ?? null;
}

function scoreSmartCatalogMatch(item, extraction) {
  if (extraction.chain && item.chain !== extraction.chain) return 0;

  const targetName = normalizeComparable(extraction.name);
  const targetSymbol = normalizeComparable(extraction.symbol);
  const itemName = normalizeComparable(item.tokenName);
  const itemSymbol = normalizeComparable(item.tokenSymbol);

  let score = 0;
  if (targetSymbol && itemSymbol === targetSymbol) score = Math.max(score, 100);
  if (targetName && itemName === targetName) score = Math.max(score, 95);
  if (targetSymbol && itemName.includes(targetSymbol)) score = Math.max(score, 75);
  if (targetName && itemName.includes(targetName)) score = Math.max(score, 72);
  if (targetName && itemSymbol && targetName === itemSymbol) {
    score = Math.max(score, 80);
  }

  if (extraction.chain && score > 0) score += 5;
  return Math.min(score, 100);
}

export function isMissingChainError(error) {
  return (
    error?.code === "CHAIN_REQUIRED" ||
    /chain must be one of|chain is required/i.test(String(error?.message ?? ""))
  );
}
