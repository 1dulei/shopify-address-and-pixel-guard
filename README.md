# Shopify Address & Pixel Guard (Open-Source Rules & CLI)

Zero-dependency JavaScript/Node.js toolkit for **Shopify merchants, 3PL operators, and developers** dealing with two expensive Shopify headaches:

1. **Stopping P.O. Boxes, German Packstations, Missing House Numbers (`Hausnummer fehlt`), and Invalid Postal Codes on Shopify Basic / Grow plans (without $2,300/mo Shopify Plus)** before ShipStation / ShipBob / 3PL prints an undeliverable courier label.
2. **Auditing Shopify storefronts for legacy `asyncLoad()` ScriptTags** ahead of Shopify's **March 1, 2027** ScriptTag shutoff and detecting unsandboxed hardcoded Meta/Google/TikTok pixels.

> **Don't want to self-host webhooks, Fulfillment Holds, and Checkout Extensibility UI blocks?**
> - **Free Managed Shopify App (Basic/Grow/Advanced/Plus)**: [**OrderGuard: PO Box & Edit on Shopify App Store**](https://apps.shopify.com/orderguard-8?utm_source=github&utm_medium=oss_readme&utm_campaign=toolkit) — Free up to 15 guarded orders/month (auto Fulfillment Hold + buyer self-serve in-place address edit with zero duplicate orders).
> - **Free No-Login Web P.O. Box & Address Risk Checker**: [orderguard-web-production.up.railway.app/scan](https://orderguard-web-production.up.railway.app/scan)
> - **Free No-Login Web 2027 ScriptTag & Pixel Auditor**: [pixelguard-web-production.up.railway.app/scan](https://pixelguard-web-production.up.railway.app/scan)

---

## Why Merchants Need This

- **Express Checkout Bypass**: Shop Pay and Apple Pay autofill routinely bypass shipping policy warnings like *"We do not ship to P.O. Boxes"*, sending UPS/FedEx orders straight to your 3PL and triggering **$15–$22 address-correction or return-to-sender fees**.
- **EU Missing House Numbers**: In Germany (`Hausnummer fehlt`) and the Netherlands (`Huisnummer ontbreekt`), browser autofill often drops building numbers—causing automatic DHL/DPD delivery failures.
- **March 1, 2027 ScriptTag Cutoff**: Shopify is discontinuing legacy `asyncLoad()` ScriptTag injection in favor of Theme App Extensions and Customer Events Web Pixels.

---

## Quick Start (CLI)

Requires Node.js 18+ (zero external dependencies).

```bash
# 1. Test an address against multilingual PO Box, missing house number & 7-country postal rules
node bin/cli.mjs check-address "POB #88" --zip 80202 --country US
node bin/cli.mjs check-address "Hauptstraße" --zip 10115 --country DE
node bin/cli.mjs check-address "Packstation 104" --zip 10115 --country DE

# 2. Scan any live Shopify storefront for March 1, 2027 legacy asyncLoad() ScriptTags
node bin/cli.mjs scan mystore.com
```

## Library Usage

```js
import { validateShippingAddress, extractAsyncLoadScriptTags } from './src/index.mjs';

const result = validateShippingAddress(
  { address1: 'P.O. Box 419', city: 'Austin', zip: '78701', countryCode: 'US' },
  { blockPoBox: true, requireHouseNumber: true, validatePostalCode: true }
);

console.log(result);
// { valid: false, shouldHold: true, riskLevel: 'HIGH', issues: [{ code: 'PO_BOX_DETECTED', ... }] }
```

## Run Tests

```bash
npm test
```

## Production Shopify Playbooks
- [How to Block P.O. Boxes & Missing House Numbers on Shopify Basic (Without Plus)](https://orderguard-web-production.up.railway.app/guides)
- [Install OrderGuard Free on Shopify App Store](https://apps.shopify.com/orderguard-8?utm_source=github&utm_medium=oss_readme&utm_campaign=footer)
