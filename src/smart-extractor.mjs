import {
  BOT_USER_AGENT,
  SMART_AUTOSCAN_MAX_MESSAGE_CHARS,
  SMART_AUTOSCAN_TIMEOUT_MS,
} from "./constants.mjs";
import {
  clampNumber,
  normalizeAuditLanguage,
  normalizeOptionalText,
  normalizeSmartChain,
} from "./utils.mjs";

export function createSmartExtractor({ apiKey, model }) {
  return {
    extract: (content) => extractSmartTokenMention({ apiKey, model }, content),
  };
}

async function extractSmartTokenMention({ apiKey, model }, content) {
  const trimmed = content.trim().slice(0, SMART_AUTOSCAN_MAX_MESSAGE_CHARS);
  if (!trimmed) return null;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "User-Agent": BOT_USER_AGENT,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_completion_tokens: 120,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "You extract one cryptocurrency/token mention from a Discord message for a rug-scan bot.",
            "Return only JSON with keys: shouldScan boolean, name string|null, symbol string|null, chain string|null, language string, confidence number 0-1.",
            "Supported chain values: ethereum, polygon, base, bsc, arbitrum, avalanche, optimism, solana. Use null when chain is unknown.",
            "language must be fr when the message is mostly French; otherwise en.",
            "Set shouldScan=true when the user mentions a specific token/coin/project by name or ticker, even informally.",
            "Important informal patterns: 'X a l’air pas mal', 'X semble pas mal', 'tu peux scanner X', 'cette crypto: X', '$X', 'X aussi' usually mean X is the token to scan.",
            "If several candidates appear, choose the most recent concrete token candidate in the message.",
            "Do not reject short capitalized token names just because they are common words; if context is crypto or scan-related, extract them.",
            "Set shouldScan=false only for general market chat with no specific token candidate.",
            "Examples:",
            'Message: "pas mal, Side à l’air pas mal aussi" -> {"shouldScan":true,"name":"Side","symbol":null,"chain":null,"language":"fr","confidence":0.9}',
            'Message: "Salut, tu peux scanner cette crypto : Collector Crypt ?" -> {"shouldScan":true,"name":"Collector Crypt","symbol":null,"chain":null,"language":"fr","confidence":0.95}',
            'Message: "ETH and SOL look strong" -> {"shouldScan":true,"name":null,"symbol":"SOL","chain":"solana","language":"en","confidence":0.75}',
          ].join("\n"),
        },
        {
          role: "user",
          content: `Message: ${JSON.stringify(trimmed)}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(SMART_AUTOSCAN_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errorDetails = await readOpenAiErrorDetails(res);
    throw new Error(
      `OpenAI smart auto-scan failed: HTTP ${res.status}${errorDetails}`,
    );
  }

  const data = await res.json();
  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw !== "string" || !raw.trim()) return null;

  try {
    const parsed = JSON.parse(raw);
    return normalizeSmartExtraction(parsed);
  } catch {
    return null;
  }
}

async function readOpenAiErrorDetails(res) {
  try {
    const raw = await res.text();
    if (!raw) return "";

    let message = raw;
    try {
      const parsed = JSON.parse(raw);
      message = parsed?.error?.message ?? parsed?.message ?? raw;
    } catch {
      // Keep the raw response when OpenAI returns a non-JSON error page.
    }

    const compact = String(message).replace(/\s+/g, " ").trim();
    return compact ? `: ${compact.slice(0, 220)}` : "";
  } catch {
    return "";
  }
}

function normalizeSmartExtraction(parsed) {
  const name = normalizeOptionalText(parsed?.name, 80);
  const symbol = normalizeOptionalText(parsed?.symbol, 24)?.replace(/^\$/, "");
  const chain = normalizeSmartChain(parsed?.chain);
  const language = normalizeAuditLanguage(parsed?.language);
  const confidence = clampNumber(Number(parsed?.confidence), 0, 1);

  return {
    shouldScan: parsed?.shouldScan === true && Boolean(name || symbol),
    name,
    symbol,
    chain,
    language,
    confidence: Number.isFinite(confidence) ? confidence : 0,
  };
}
