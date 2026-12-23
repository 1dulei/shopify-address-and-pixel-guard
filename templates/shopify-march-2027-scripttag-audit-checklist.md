# Shopify March 1, 2027 Legacy ScriptTag & Web Pixel Audit Checklist

> Shopify retires legacy storefront `asyncLoad()` ScriptTag injection on **March 1, 2027**. Use this checklist for any Shopify store or agency client before Q1/Q2 2027.

## Step 1 — Run a 3-Second Public Storefront Scan (Zero Login)
- [ ] Enter the store domain at [PixelGuard Free ScriptTag Scanner](https://pixelguard-web-production.up.railway.app/scan) **or** run the open-source CLI:
  ```bash
  npx -y github:1dulei/shopify-address-and-pixel-guard scan mystore.com
  ```
- [ ] Record every URL listed inside Shopify's `function asyncLoad() { var urls = [...]; }` array.

## Step 2 — Classify Every Legacy Script URL
- [ ] **Dead / Uninstalled App Leftover**: Script domain belongs to an app you uninstalled months ago → Remove via Shopify Admin API (`scriptTagDelete`) or app cleanup.
- [ ] **Active App Still Using Legacy ScriptTag** (common examples: legacy Mailchimp `chimpstatic.com`, older Stamped `cdn1.stamped.io`, older Rise.ai `str.rise-ai.com`, legacy Recharge/Yotpo/AdRoll/Klaviyo snippets):
  - [ ] Check if the vendor already released an **Online Store 2.0 App Embed** (`Online Store → Themes → Customize → App embeds`).
  - [ ] For tracking/conversion scripts, verify migration to **Shopify Customer Events (Web Pixels)** (`Settings → Customer events`).

## Step 3 — Verify Shop Pay & Apple Pay Conversion Parity
- [ ] Open **Settings → Customer events** and confirm Meta Pixel, GA4, TikTok, or Pinterest run through an official App Pixel or Custom Web Pixel (not `theme.liquid` or `Additional scripts`).
- [ ] Place a real or test express-wallet checkout (Shop Pay / Apple Pay) and confirm `checkout_completed` fires in the **Shopify Pixel Helper**.

## Step 4 — Re-Scan & Archive Proof
- [ ] Re-run `https://pixelguard-web-production.up.railway.app/scan` and confirm `0` expiring `asyncLoad()` ScriptTags remain.

---

*Need a hands-free 48-hour migration?* [PixelGuard Done-For-You Cleanup](https://pixelguard-web-production.up.railway.app/fix) ($199 flat / $179 USDC — $0 upfront, settled only after live re-scan verifies 0 legacy scripts).
