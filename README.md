# Shopify Address & Pixel Guard — MCP Server & CLI

Zero-dependency **Model Context Protocol (MCP) Server** & CLI for **Shopify merchants, 3PL operators, agencies, and AI assistants (Claude, Cursor, ChatGPT)** dealing with two expensive Shopify headaches:

1. **Auditing Shopify storefronts for expiring March 1, 2027 legacy `asyncLoad()` ScriptTags** and unsandboxed Meta, Google (GA4/GTM), and TikTok tracking scripts.
2. **Stopping P.O. Boxes, German Packstations, Missing House Numbers (`Hausnummer fehlt`), and Invalid Postal Codes on Shopify Basic / Grow plans (without $2,300/mo Shopify Plus)** before ShipStation / ShipBob / 3PL prints an undeliverable courier label.

> **Live Hosted Tools & Managed Services (OrderGuard Labs):**
> - **Remote MCP Endpoint (Zero Install)**: `https://pixelguard-web-production.up.railway.app/mcp`
> - **Free No-Login 2027 ScriptTag & Pixel Web Scanner**: [pixelguard-web-production.up.railway.app/scan](https://pixelguard-web-production.up.railway.app/scan)
> - **48-Hour Done-For-You ScriptTag & Pixel Cleanup ($199 Flat · $0 Upfront)**: [pixelguard-web-production.up.railway.app/fix](https://pixelguard-web-production.up.railway.app/fix) — pay only after a live re-scan verifies 0 legacy scripts remain (includes 12 months of OrderGuard Pro free).
> - **OrderGuard on Shopify App Store (Basic/Grow/Advanced/Plus)**: [**Install OrderGuard Free**](https://apps.shopify.com/orderguard-8?utm_source=github&utm_medium=oss_readme&utm_campaign=toolkit) — Free up to 15 guarded orders/month, 7 languages, native Fulfillment Hold + buyer self-serve in-place address edit.

---

## Connect to Claude, Cursor, or Any MCP Client

### Option A — Zero-Install Remote MCP Connector (Streamable HTTP)
Add this URL directly in **Claude Connectors** (`Settings -> Connectors -> Add custom connector`) or **Cursor**:

```text
https://pixelguard-web-production.up.railway.app/mcp
```

### Option B — Local Stdio MCP Server via `npx` (Zero Dependencies)
Add to `claude_desktop_config.json` or `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "shopify-guard": {
      "command": "npx",
      "args": ["-y", "github:1dulei/shopify-address-and-pixel-guard"]
    }
  }
}
```

### Exposed MCP Tools
| Tool | What It Does |
| :--- | :--- |
| `scan_shopify_storefront_scripttags` | Scans any public Shopify domain for expiring March 1, 2027 `asyncLoad()` ScriptTags and hardcoded Meta/GA4/GTM/TikTok scripts. |
| `validate_shopify_shipping_address` | Checks US/CA/GB/DE/AU/FR/NL addresses for P.O. Boxes, Packstations, missing house numbers, invalid postal codes, and 35-char 3PL limits. |
| `get_shopify_migration_concierge_quote` | Returns the Theme App Embed / Web Pixel migration scope and $0-upfront $199 48-hour Done-For-You booking link. |

---

## CLI Usage

Requires Node.js 18+ (zero external dependencies).

```bash
# 1. Test an address against multilingual PO Box, missing house number & 7-country postal rules
node bin/cli.mjs check-address "POB #88" --zip 80202 --country US
node bin/cli.mjs check-address "Hauptstraße" --zip 10115 --country DE
node bin/cli.mjs check-address "Packstation 104" --zip 10115 --country DE

# 2. Scan any live Shopify storefront for March 1, 2027 legacy asyncLoad() ScriptTags
node bin/cli.mjs scan mystore.com

# 3. Start stdio MCP server directly
node bin/cli.mjs mcp
```

## Run Tests

```bash
npm test
```

## Production Shopify Playbooks, Free Templates & AI Specs
- [1-Click Shopify 2027 ScriptTag Bookmarklet & Agency Multi-Store Auditor](https://1dulei.github.io/shopify-address-and-pixel-guard/shopify-2027-scripttag-bookmarklet-and-agency-auditor.html) (Zero-install browser tool + 20-domain CSV generator)
- [Open-Source Documentation Hub (GitHub Pages)](https://1dulei.github.io/shopify-address-and-pixel-guard/)
- [Stop Shop Pay Autofill & Gift-Order Wrong Addresses Before 3PL Ships](https://1dulei.github.io/shopify-address-and-pixel-guard/shopify-autofill-wrong-address-gift-orders-fix.html)
- [Free Copy-Paste Merchant Templates](./templates/) (`no-po-box-shipping-policy-clause.md`, `3pl-fulfillment-hold-sop.md`, `shopify-march-2027-scripttag-audit-checklist.md`)
- [How to Block P.O. Boxes on Shopify Basic Without Plus](https://1dulei.github.io/shopify-address-and-pixel-guard/shopify-po-box-blocker-without-plus.html)
- [Shopify Germany & Netherlands Missing House Number (Hausnummer fehlt) Guide](https://1dulei.github.io/shopify-address-and-pixel-guard/shopify-germany-missing-house-number-packstation.html)
- [Shopify March 1, 2027 ScriptTag Sunset & Migration Guide](https://1dulei.github.io/shopify-address-and-pixel-guard/shopify-2027-scripttag-sunset-migration.html)
- [Shopify 2027 ScriptTag & Web Pixel Migration Playbooks](https://pixelguard-web-production.up.railway.app/guides)
- [How to Block P.O. Boxes & Missing House Numbers on Shopify Basic (Without Plus)](https://orderguard-web-production.up.railway.app/guides)
- [OpenAPI 3.1 Spec](https://pixelguard-web-production.up.railway.app/openapi.json) · [llms.txt](https://pixelguard-web-production.up.railway.app/llms.txt)
