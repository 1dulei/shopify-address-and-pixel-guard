/**
 * CommerceGuard Agentic Desk — Profile 0.3 Site Actions Module
 * Zero-dependency browser & Node ES module exposing grounded Shopify audit & shipping risk tools.
 */

export const PLATFORM_CATALOG = {
  vendor: "OrderGuard Labs",
  deadline: "2027-03-01",
  products: [
    {
      name: "OrderGuard: PO Box & Edit",
      url: "https://apps.shopify.com/orderguard-8",
      scannerUrl: "https://orderguard-web-production.up.railway.app/scan",
      plans: [
        { tier: "Free", priceMonthlyUsd: 0, quota: "15 guarded orders/month" },
        { tier: "Starter", priceMonthlyUsd: 9, quota: "100 guarded orders/month" },
        { tier: "Unlimited", priceMonthlyUsd: 29, quota: "Unlimited guarded orders" }
      ],
      worksWithoutPlus: true,
      mechanism: "orders/create webhook -> native Shopify Fulfillment Hold -> in-place orderUpdate buyer self-edit"
    },
    {
      name: "PixelGuard (2027 ScriptTag Audit & Cleanup)",
      scannerUrl: "https://pixelguard-web-production.up.railway.app/scan",
      conciergeUrl: "https://pixelguard-web-production.up.railway.app/fix",
      mcpEndpoint: "https://pixelguard-web-production.up.railway.app/mcp",
      doneForYouFlatUsd: 199,
      doneForYouUsdcSolana: 179,
      upfrontUsd: 0,
      turnaroundHours: 48
    }
  ]
};

export function evaluatePeerPolicy(manifest, targetUrl) {
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return { allowed: false, origin: null, reason: "Invalid URL format." };
  }
  if (parsed.protocol !== "https:") {
    return { allowed: false, origin: parsed.origin, reason: "Blocked non-HTTPS origin under Profile 0.3 policy." };
  }
  const deny = Array.isArray(manifest?.peer_policy?.deny_origins) ? manifest.peer_policy.deny_origins : [];
  if (deny.includes(parsed.origin)) {
    return { allowed: false, origin: parsed.origin, reason: `Origin ${parsed.origin} is explicitly listed in peer_policy.deny_origins.` };
  }
  const mode = manifest?.peer_policy?.mode || "closed";
  const allowedPeers = Array.isArray(manifest?.allowed_peers) ? manifest.allowed_peers : [];
  if (mode === "open") {
    return { allowed: true, origin: parsed.origin, reason: "Allowed under peer_policy.mode=open (visitor consent still required)." };
  }
  if (allowedPeers.includes(parsed.origin)) {
    return { allowed: true, origin: parsed.origin, reason: `Origin ${parsed.origin} is verified in allowed_peers (visitor consent required).` };
  }
  return {
    allowed: false,
    origin: parsed.origin,
    reason: `FAIL-CLOSED FIREWALL BLOCKED: ${parsed.origin} is NOT in allowed_peers under peer_policy.mode="closed".`
  };
}

export function get_platform_catalog() {
  return { ok: true, catalog: PLATFORM_CATALOG };
}

export function inspect_shipping_address({ address1 = "", city = "", zip = "", country = "US" } = {}) {
  const addr = String(address1 || "").trim();
  const c = String(country || "US").trim().toUpperCase();
  const findings = [];

  const poBoxRe = /\b(p\.?\s*o\.?\s*box|post\s*office\s*box|pob\s*\d+|postfach|bo[iî]te\s+postale|apartado\s+postal|postbus|locked\s+bag|parcel\s+locker|packstation|postfiliale)\b/i;
  const milRe = /\b(apo|fpo|dpo)\b/i;

  if (poBoxRe.test(addr)) {
    findings.push({
      code: "PO_BOX_OR_LOCKER",
      severity: "HIGH",
      carrierImpact: "UPS/FedEx Ground cannot deliver to P.O. Boxes, Postfach, or Packstations ($21-$24 return/correction surcharge)."
    });
  }
  if (milRe.test(`${addr} ${city}`)) {
    findings.push({
      code: "MILITARY_APO_FPO",
      severity: "MEDIUM",
      carrierImpact: "Requires USPS military routing; commercial UPS/FedEx labels fail."
    });
  }
  if ((c === "DE" || c === "NL" || c === "AT") && addr.length > 0 && !/\d+/.test(addr)) {
    findings.push({
      code: "MISSING_HOUSE_NUMBER",
      severity: "HIGH",
      carrierImpact: "DHL/DPD/PostNL automatic RTS ('Hausnummer fehlt' / missing house number)."
    });
  }
  if (c === "DE" && zip && !/^\d{5}$/.test(String(zip).trim())) {
    findings.push({
      code: "INVALID_DE_POSTCODE",
      severity: "HIGH",
      carrierImpact: "German PLZ must be exactly 5 digits."
    });
  }
  if (c === "US" && zip && !/^\d{5}(-\d{4})?$/.test(String(zip).trim())) {
    findings.push({
      code: "INVALID_US_ZIP",
      severity: "MEDIUM",
      carrierImpact: "US ZIP code format mismatch."
    });
  }

  return {
    ok: true,
    country: c,
    address1: addr,
    city,
    zip,
    shouldHoldFulfillment: findings.length > 0,
    riskLevel: findings.some((f) => f.severity === "HIGH") ? "HIGH" : findings.length ? "MEDIUM" : "LOW",
    findings,
    recommendedAction: findings.length
      ? "Apply native Shopify Fulfillment Hold on orders/create before 3PL/ShipStation sync and send in-place buyer self-edit link."
      : "Address passed baseline non-Plus checks; safe to release to 3PL."
  };
}

export function estimate_carrier_roi({ monthlyOrders = 1000, errorRatePercent = 1.8, feePerBadOrderUsd = 22.5 } = {}) {
  const orders = Math.max(1, Number(monthlyOrders) || 1000);
  const rate = Math.max(0.1, Number(errorRatePercent) || 1.8);
  const fee = Math.max(5, Number(feePerBadOrderUsd) || 22.5);
  const badOrdersPerMonth = Math.round((orders * (rate / 100)) * 10) / 10;
  const monthlyLossUsd = Math.round(badOrdersPerMonth * fee);
  const annualLossUsd = monthlyLossUsd * 12;
  const recommendedTier = badOrdersPerMonth <= 15 ? "Free ($0/mo)" : badOrdersPerMonth <= 100 ? "Starter ($9/mo)" : "Unlimited ($29/mo)";
  const appCostMonthly = badOrdersPerMonth <= 15 ? 0 : badOrdersPerMonth <= 100 ? 9 : 29;
  const netMonthlySavingsUsd = Math.max(0, monthlyLossUsd - appCostMonthly);

  return {
    ok: true,
    monthlyOrders: orders,
    errorRatePercent: rate,
    feePerBadOrderUsd: fee,
    badOrdersPerMonth,
    monthlyLossUsd,
    annualLossUsd,
    recommendedTier,
    appCostMonthly,
    netMonthlySavingsUsd,
    shopifyPlusMonthlyCostUsd: 2300,
    monthlySavingsVsPlusUsd: 2300 - appCostMonthly
  };
}

export function generate_web_pixel_snippet({ platform = "google_ads", conversionId = "AW-XXXXXXXXX", conversionLabel = "YYYYYYYYY" } = {}) {
  const p = String(platform || "google_ads").toLowerCase();
  if (p.includes("bing") || p.includes("uet")) {
    return {
      ok: true,
      platform: "Microsoft Advertising (Bing UET)",
      targetLocation: "Shopify Admin -> Settings -> Customer events -> Add custom pixel",
      code: `analytics.subscribe("checkout_completed", (event) => {\n  const checkout = event.data.checkout;\n  window.uetq = window.uetq || [];\n  window.uetq.push("event", "purchase", {\n    revenue_value: Number(checkout.totalPrice.amount),\n    currency: checkout.currencyCode,\n    transaction_id: checkout.order?.id || checkout.token\n  });\n});`
    };
  }
  return {
    ok: true,
    platform: "Google Ads Conversion Web Pixel",
    targetLocation: "Shopify Admin -> Settings -> Customer events -> Add custom pixel",
    code: `analytics.subscribe("checkout_completed", (event) => {\n  const checkout = event.data.checkout;\n  gtag("event", "conversion", {\n    send_to: "${conversionId}/${conversionLabel}",\n    value: Number(checkout.totalPrice.amount),\n    currency: checkout.currencyCode,\n    transaction_id: checkout.order?.id || checkout.token\n  });\n});`
  };
}

export async function scan_store_scripttags({ domain = "", manifest = null, consentApproved = false } = {}) {
  const cleanDomain = String(domain || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .toLowerCase();

  if (!cleanDomain || !cleanDomain.includes(".")) {
    return { ok: false, reason: "Please provide a valid public store domain (e.g., allbirds.com)." };
  }

  const endpoint = `https://pixelguard-web-production.up.railway.app/api/public/scan?domain=${encodeURIComponent(cleanDomain)}`;
  if (manifest) {
    const policyCheck = evaluatePeerPolicy(manifest, endpoint);
    if (!policyCheck.allowed) {
      return { ok: false, blockedByFirewall: true, reason: policyCheck.reason };
    }
  }
  if (!consentApproved) {
    return {
      ok: false,
      requiresConsent: true,
      peerOrigin: "https://pixelguard-web-production.up.railway.app",
      endpoint,
      reason: "Cross-origin peer call paused pending explicit visitor consent."
    };
  }

  try {
    const resp = await fetch(endpoint, { headers: { accept: "application/json" } });
    if (!resp.ok) {
      return { ok: false, status: resp.status, reason: `Peer scanner returned HTTP ${resp.status}.` };
    }
    const data = await resp.json();
    return { ok: true, peerOrigin: "https://pixelguard-web-production.up.railway.app", domain: cleanDomain, scan: data };
  } catch (err) {
    return {
      ok: false,
      corsOrNetworkFallback: true,
      reason: `Direct browser fetch could not reach peer (${err.message}). Open https://pixelguard-web-production.up.railway.app/scan?domain=${encodeURIComponent(cleanDomain)} directly.`
    };
  }
}

export const siteActions = {
  get_platform_catalog,
  inspect_shipping_address,
  estimate_carrier_roi,
  generate_web_pixel_snippet,
  scan_store_scripttags
};
