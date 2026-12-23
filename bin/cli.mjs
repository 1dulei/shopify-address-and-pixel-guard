#!/usr/bin/env node
import { validateShippingAddress, extractAsyncLoadScriptTags } from '../src/index.mjs';

const [, , cmd, arg1, ...rest] = process.argv;

function getFlag(name, fallback = '') {
  const idx = rest.indexOf(name);
  return idx !== -1 && rest[idx + 1] ? rest[idx + 1] : fallback;
}

async function main() {
  if (cmd === 'mcp' || cmd === '--mcp') {
    await import('./mcp-server.mjs');
    return;
  }

  if (cmd === 'check-address' && arg1) {
    const zip = getFlag('--zip');
    const countryCode = getFlag('--country', 'US');
    const city = getFlag('--city', 'Demo');
    const res = validateShippingAddress({ address1: arg1, city, zip, countryCode }, { blockMilitaryBox: true });
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.shouldHold ? 2 : 0);
  }

  if (cmd === 'scan' && arg1) {
    const url = /^https?:\/\//i.test(arg1) ? arg1 : `https://${arg1}`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'shopify-address-and-pixel-guard/1.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      console.error(`HTTP ${resp.status} fetching ${url}`);
      process.exit(1);
    }
    const html = await resp.text();
    const isShopify = /cdn\.shopify\.com|Shopify\.shop|web-pixels-manager/i.test(html);
    const report = extractAsyncLoadScriptTags(html);
    console.log(
      JSON.stringify(
        {
          url: resp.url,
          isShopify,
          scriptTagSunsetDate: '2027-03-01',
          legacyScriptTagCount: report.count,
          legacyScriptTagDomains: report.domains,
          hardcodedTrackingScripts: report.hardcodedTracking,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(`shopify-guard CLI (by OrderGuard Labs)
Usage:
  shopify-guard check-address "P.O. Box 419" --zip 78701 --country US
  shopify-guard scan mystore.com

Want automatic Fulfillment Holds & buyer self-serve address fixes on Shopify Basic (no Plus needed)?
-> https://apps.shopify.com/orderguard-8`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
