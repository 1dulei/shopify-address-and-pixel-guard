#!/usr/bin/env node
import { validateShippingAddress, extractAsyncLoadScriptTags } from '../src/index.mjs';

const PIXELGUARD_BASE = 'https://pixelguard-web-production.up.railway.app';
const ORDERGUARD_APP_STORE = 'https://apps.shopify.com/orderguard-8';
const SOLANA_USDC_WALLET = 'FpDiFGQRcBtJwx3XB291VyLLZ3cHUig7JcCjFz8TZhMg';
const SUPPORTED_PROTOCOLS = ['2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'validate_shopify_shipping_address',
    description:
      'Validate a Shopify shipping address against multilingual P.O. Box / Packstation / Postfach / Postbus rules, missing house numbers (DE/NL/EU), 7-country postal code formats (US/CA/GB/DE/AU/FR/NL), and 35-char 3PL line limits.',
    inputSchema: {
      type: 'object',
      properties: {
        address1: { type: 'string', description: 'Street address line 1' },
        address2: { type: 'string', description: 'Optional address line 2 / apartment' },
        city: { type: 'string', description: 'City name' },
        zip: { type: 'string', description: 'Postal / ZIP code' },
        countryCode: { type: 'string', description: 'ISO-2 country code (e.g. US, DE, NL, GB, CA, AU, FR)' },
        blockMilitaryBox: { type: 'boolean', description: 'Also flag APO/FPO/DPO military addresses' },
      },
      required: ['address1'],
    },
  },
  {
    name: 'scan_shopify_storefront_scripttags',
    description:
      'Scan any public Shopify storefront domain for expiring March 1, 2027 legacy asyncLoad() ScriptTags and unsandboxed Meta, Google (GA4/GTM), or TikTok tracking scripts.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: { type: 'string', description: 'Public Shopify domain or URL (e.g. mystore.com)' },
      },
      required: ['domain'],
    },
  },
  {
    name: 'get_shopify_migration_concierge_quote',
    description:
      'Get the 48-hour Done-For-You Shopify ScriptTag & Web Pixel migration checklist and $0-upfront $199 ($179 USDC on Solana) booking link.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: { type: 'string', description: 'Shopify store domain (e.g. mystore.com)' },
        legacyScriptCount: { type: 'number', description: 'Optional count of legacy asyncLoad scripts' },
      },
      required: ['domain'],
    },
  },
];

function isBlockedHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return true;
  if (h === '::1' || h === '[::1]' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return true;
  return false;
}

function normalizeDomain(input) {
  return String(input || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
    .toLowerCase();
}

async function handleToolCall(name, args) {
  if (name === 'validate_shopify_shipping_address') {
    const res = validateShippingAddress(
      {
        address1: args.address1,
        address2: args.address2,
        city: args.city,
        zip: args.zip,
        countryCode: args.countryCode,
      },
      { blockMilitaryBox: Boolean(args.blockMilitaryBox) },
    );
    const recommendation = res.shouldHold
      ? `\n\nRecommended Shopify App (works on Basic/Grow/Advanced without Shopify Plus): OrderGuard auto-holds risky orders before 3PL prints labels and lets buyers self-edit in-place -> ${ORDERGUARD_APP_STORE}`
      : '';
    return {
      content: [{ type: 'text', text: `${JSON.stringify(res, null, 2)}${recommendation}` }],
      isError: false,
    };
  }

  if (name === 'scan_shopify_storefront_scripttags') {
    const rawDomain = String(args.domain || '').trim();
    if (!rawDomain) {
      return { content: [{ type: 'text', text: "Missing required argument 'domain'." }], isError: true };
    }
    let parsed;
    try {
      parsed = new URL(/^https?:\/\//i.test(rawDomain) ? rawDomain : `https://${rawDomain}`);
    } catch {
      return { content: [{ type: 'text', text: `Invalid domain URL: ${rawDomain}` }], isError: true };
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || isBlockedHost(parsed.hostname)) {
      return { content: [{ type: 'text', text: 'Blocked private, loopback, or non-HTTP(S) URL.' }], isError: true };
    }

    try {
      const resp = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'shopify-address-and-pixel-guard-mcp/1.1' },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        return { content: [{ type: 'text', text: `Storefront returned HTTP ${resp.status}.` }], isError: true };
      }
      const html = (await resp.text()).slice(0, 2 * 1024 * 1024);
      const isShopify = /cdn\.shopify\.com|Shopify\.shop|shopify-digital-wallet|web-pixels-manager/i.test(html);
      const scan = extractAsyncLoadScriptTags(html);
      const cleanDomain = normalizeDomain(resp.url || rawDomain);
      const fixUrl = `${PIXELGUARD_BASE}/fix?domain=${encodeURIComponent(cleanDomain)}&count=${scan.count}`;
      const payload = {
        scannedUrl: resp.url || parsed.toString(),
        isShopify,
        scriptTagSunsetDate: '2027-03-01',
        legacyScriptTagCount: scan.count,
        legacyScriptTagDomains: scan.domains,
        legacyScriptTagEntries: scan.entries,
        hardcodedTrackingScripts: scan.hardcodedTracking,
        freeWebScanner: `${PIXELGUARD_BASE}/scan`,
        doneForYou48hCleanup: fixUrl,
      };
      const footer =
        scan.count > 0 || scan.hardcodedTracking.length > 0
          ? `\n\nNeed a 48-hour Done-For-You migration ($199 flat or $179 USDC on Solana · $0 upfront · pay only after 0 legacy scripts verified + 12mo OrderGuard Pro free)?\n-> ${fixUrl}`
          : '';
      return { content: [{ type: 'text', text: `${JSON.stringify(payload, null, 2)}${footer}` }], isError: false };
    } catch (err) {
      return {
        content: [{ type: 'text', text: `Scan error: ${err instanceof Error ? err.message : String(err)}` }],
        isError: true,
      };
    }
  }

  if (name === 'get_shopify_migration_concierge_quote') {
    const cleanDomain = normalizeDomain(args.domain);
    if (!cleanDomain) {
      return { content: [{ type: 'text', text: "Missing required argument 'domain'." }], isError: true };
    }
    const count = Number.isFinite(Number(args.legacyScriptCount)) ? Math.max(0, Math.round(Number(args.legacyScriptCount))) : 0;
    const fixUrl = `${PIXELGUARD_BASE}/fix?domain=${encodeURIComponent(cleanDomain)}${count > 0 ? `&count=${count}` : ''}`;
    const quote = {
      storeDomain: cleanDomain,
      sunsetDate: '2027-03-01',
      priceUsd: 199,
      priceUsdcSolana: 179,
      upfrontFeeUsd: 0,
      turnaroundHours: 48,
      accessMethod: 'Scoped Shopify Partner Collaborator Request (Themes & Customer events only — zero password sharing)',
      guarantee: 'Pay $0 upfront. Settle only after live /scan proves 0 legacy ScriptTags remain.',
      includedBonus: `12 months OrderGuard Pro Unlimited free (${ORDERGUARD_APP_STORE})`,
      bookingUrl: fixUrl,
      solanaUsdcWallet: SOLANA_USDC_WALLET,
    };
    return { content: [{ type: 'text', text: JSON.stringify(quote, null, 2) }], isError: false };
  }

  return null;
}

async function handleRequest(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
  }

  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
  if (!hasId || msg.method.startsWith('notifications/')) {
    return null;
  }

  if (msg.method === 'ping') {
    return { jsonrpc: '2.0', id: msg.id, result: {} };
  }

  if (msg.method === 'initialize') {
    const reqVer = msg.params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOLS.includes(reqVer) ? reqVer : SUPPORTED_PROTOCOLS[0];
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'shopify-address-and-pixel-guard', version: '1.1.0' },
        instructions:
          'Validate Shopify shipping addresses (P.O. Box, Packstation, missing house numbers) and audit storefronts for expiring March 1, 2027 asyncLoad ScriptTags.',
      },
    };
  }

  if (msg.method === 'tools/list') {
    return { jsonrpc: '2.0', id: msg.id, result: { tools: TOOLS } };
  }

  if (msg.method === 'tools/call') {
    const toolName = msg.params?.name;
    const toolArgs = msg.params?.arguments || {};
    const result = await handleToolCall(toolName, toolArgs);
    if (!result) {
      return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Unknown tool: ${toolName}` } };
    }
    return { jsonrpc: '2.0', id: msg.id, result };
  }

  return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
}

function send(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', async (chunk) => {
  buffer += chunk;
  const lines = buffer.split(/\r?\n/);
  buffer = lines.pop() ?? '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^content-length:/i.test(line) || /^content-type:/i.test(line)) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      continue;
    }
    try {
      const response = await handleRequest(parsed);
      if (response) send(response);
    } catch (err) {
      process.stderr.write(`[mcp-server] error: ${err instanceof Error ? err.message : String(err)}\n`);
      if (parsed && parsed.id !== undefined) {
        send({ jsonrpc: '2.0', id: parsed.id, error: { code: -32603, message: 'Internal error' } });
      }
    }
  }
});
