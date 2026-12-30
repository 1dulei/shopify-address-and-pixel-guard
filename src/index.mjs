export const DEFAULT_ADDRESS_RULES = {
  blockPoBox: true,
  requireHouseNumber: true,
  maxLineLength: 35,
  validatePostalCode: true,
  blockMilitaryBox: false,
  flagSuspiciousChars: true,
};

// Multilingual PO Box / Packstation / Postfach / Postbus / Boîte postale / Apartado detector
const PO_BOX_REGEX =
  /\b(p\.?\s*o\.?\s*box|post\s*office\s*box|postal\s*box|p\.?\s*o\.?\s*b\.?\s*#?\d+|box\s+#?\d+|packstation|postfach|postbus|bo[iî]te\s*postale|apartado\s*(?:de\s*correos|postal)|caixa\s*postal)\b/i;

const MILITARY_REGEX = /\b(apo|fpo|dpo)\b/i;
const HOUSE_NUMBER_REGEX = /\d+/;
const NON_PRINTABLE_OR_EMOJI_REGEX = /[\u0000-\u001F\u007F]|[\u{1F300}-\u{1FAFF}]/u;

export const POSTAL_PATTERNS = {
  US: /^\d{5}(-\d{4})?$/,
  CA: /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/i,
  GB: /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i,
  DE: /^\d{5}$/,
  AU: /^\d{4}$/,
  FR: /^\d{5}$/,
  NL: /^\d{4}\s?[A-Z]{2}$/i,
};

export function validateShippingAddress(address, customRules = {}) {
  const rules = { ...DEFAULT_ADDRESS_RULES, ...customRules };
  const issues = [];

  if (!address || typeof address !== 'object') {
    return {
      valid: false,
      shouldHold: true,
      riskLevel: 'HIGH',
      issues: [{ code: 'MISSING_ADDRESS', severity: 'HIGH', field: 'address1', message: 'Shipping address is missing.' }],
    };
  }

  const address1 = String(address.address1 ?? '').trim();
  const address2 = String(address.address2 ?? '').trim();
  const city = String(address.city ?? '').trim();
  const zip = String(address.zip ?? '').trim();
  const countryCode = String(address.countryCode ?? address.country_code ?? '').trim().toUpperCase();
  const combinedLines = `${address1} ${address2}`.trim();

  if (!address1) {
    issues.push({ code: 'EMPTY_ADDRESS1', severity: 'HIGH', field: 'address1', message: 'Street address (Line 1) is empty.' });
  }
  if (rules.blockPoBox && PO_BOX_REGEX.test(combinedLines)) {
    issues.push({ code: 'PO_BOX_DETECTED', severity: 'HIGH', field: 'address1', message: 'P.O. Box / Packstation / Postbus address cannot be delivered by standard private couriers.' });
  }
  if (rules.blockMilitaryBox && (MILITARY_REGEX.test(combinedLines) || MILITARY_REGEX.test(city))) {
    issues.push({ code: 'MILITARY_ADDRESS_DETECTED', severity: 'HIGH', field: 'city', message: 'Military APO/FPO/DPO addresses are restricted.' });
  }
  if (rules.requireHouseNumber && address1 && !HOUSE_NUMBER_REGEX.test(combinedLines)) {
    issues.push({ code: 'MISSING_HOUSE_NUMBER', severity: 'HIGH', field: 'address1', message: 'Street address is missing a house or building number.' });
  }
  if (rules.maxLineLength > 0) {
    if (address1.length > rules.maxLineLength) {
      issues.push({ code: 'ADDRESS1_TOO_LONG', severity: 'MEDIUM', field: 'address1', message: `Address Line 1 exceeds ${rules.maxLineLength} chars (${address1.length}).` });
    }
    if (address2.length > rules.maxLineLength) {
      issues.push({ code: 'ADDRESS2_TOO_LONG', severity: 'MEDIUM', field: 'address2', message: `Address Line 2 exceeds ${rules.maxLineLength} chars (${address2.length}).` });
    }
  }
  if (rules.validatePostalCode && countryCode && POSTAL_PATTERNS[countryCode]) {
    if (!zip || !POSTAL_PATTERNS[countryCode].test(zip)) {
      issues.push({ code: 'INVALID_POSTAL_CODE', severity: 'HIGH', field: 'zip', message: `Postal code "${zip || '(empty)'}" does not match ${countryCode} format.` });
    }
  }
  if (rules.flagSuspiciousChars && (NON_PRINTABLE_OR_EMOJI_REGEX.test(combinedLines) || NON_PRINTABLE_OR_EMOJI_REGEX.test(city))) {
    issues.push({ code: 'INVALID_CHARACTERS', severity: 'MEDIUM', field: 'address1', message: 'Address contains emojis or control characters that may break carrier labels.' });
  }

  const hasHigh = issues.some((i) => i.severity === 'HIGH');
  return {
    valid: issues.length === 0,
    shouldHold: hasHigh,
    riskLevel: hasHigh ? 'HIGH' : issues.length > 0 ? 'MEDIUM' : 'NONE',
    issues,
  };
}

const RAW_TRACKING_PATTERNS = [
  { platform: 'Meta Pixel (fbevents.js)', regex: /connect\.facebook\.net\/[^"'<\s]*fbevents\.js/i },
  { platform: 'Google Tag (gtag.js)', regex: /googletagmanager\.com\/gtag\/js[^"'<\s]*/i },
  { platform: 'Google Tag Manager (gtm.js)', regex: /googletagmanager\.com\/gtm\.js[^"'<\s]*/i },
  { platform: 'TikTok Pixel', regex: /analytics\.tiktok\.com\/[^"'<\s]*/i },
  { platform: 'Microsoft Bing UET (bat.js)', regex: /bat\.bing\.com\/[^"'<\s]*bat\.js/i },
  { platform: 'Pinterest Tag', regex: /ct\.pinterest\.com\/[^"'<\s]*|s\.pinimg\.com\/ct\/core\.js/i },
  { platform: 'Snapchat Pixel', regex: /sc-static\.net\/scevent\.min\.js[^"'<\s]*/i },
];

function buildAdAttributionRisks(source, hardcodedTracking) {
  const hasWebPixelsManager = /web-pixels-manager/i.test(source);
  const duplicateFiringRisk = hasWebPixelsManager && hardcodedTracking.length > 0;
  const severity = duplicateFiringRisk || hardcodedTracking.length >= 2 ? 'HIGH' : hardcodedTracking.length === 1 ? 'MEDIUM' : 'LOW';
  return {
    hasWebPixelsManager,
    unsandboxedAdPixelCount: hardcodedTracking.length,
    duplicateFiringRisk,
    severity,
    expressFixUrl: 'https://pixelguard-web-production.up.railway.app/fix?tier=99',
  };
}

export function extractAsyncLoadScriptTags(html) {
  const source = String(html || '');
  const asyncLoadBlockDetected = /(?:function\s+asyncLoad\s*\(|asyncLoad\s*=\s*function\s*\()/i.test(source);
  if (!asyncLoadBlockDetected) {
    const hardcodedTracking = detectHardcodedTracking(source);
    return {
      count: 0,
      asyncLoadBlockDetected: false,
      domains: [],
      entries: [],
      hardcodedTracking,
      adAttributionRisks: buildAdAttributionRisks(source, hardcodedTracking),
    };
  }

  const startIdx = source.search(/(?:function\s+asyncLoad\s*\(|asyncLoad\s*=\s*function\s*\()/i);
  const windowSlice = source.slice(startIdx, startIdx + 12000);
  const urlsMatch = windowSlice.match(/(?:var|let|const)\s+urls\s*=\s*\[([\s\S]*?)\]/i);
  if (!urlsMatch) {
    const hardcodedTracking = detectHardcodedTracking(source);
    return {
      count: 0,
      asyncLoadBlockDetected: true,
      domains: [],
      entries: [],
      hardcodedTracking,
      adAttributionRisks: buildAdAttributionRisks(source, hardcodedTracking),
    };
  }

  const entries = [];
  const domains = new Set();
  const tokenRe = /["']([^"']+)["']/g;
  let m;
  while ((m = tokenRe.exec(urlsMatch[1])) !== null) {
    const rawUrl = m[1].replace(/\\\//g, '/').trim();
    if (!rawUrl) continue;
    const normalizedUrl = rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl;
    let domain = 'unknown';
    try {
      domain = new URL(normalizedUrl).hostname.toLowerCase();
    } catch {
      domain = normalizedUrl.slice(0, 64);
    }
    entries.push({ url: normalizedUrl, domain });
    domains.add(domain);
  }
  const strippedHtml = source.replace(urlsMatch[0], '');
  const hardcodedTracking = detectHardcodedTracking(strippedHtml);
  return {
    count: entries.length,
    asyncLoadBlockDetected: true,
    domains: Array.from(domains),
    entries,
    hardcodedTracking,
    adAttributionRisks: buildAdAttributionRisks(source, hardcodedTracking),
  };
}

function detectHardcodedTracking(html) {
  const found = [];
  for (const rule of RAW_TRACKING_PATTERNS) {
    if (rule.regex.test(html)) found.push(rule.platform);
  }
  return found;
}
