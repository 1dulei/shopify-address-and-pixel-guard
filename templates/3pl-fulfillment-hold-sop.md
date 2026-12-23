# 3PL Fulfillment Hold & 30-Minute Buyer Self-Edit SOP (ShipStation / ShipBob / WMS)

> Standard Operating Procedure for Shopify merchants and boutique 3PLs to eliminate $18–$35 carrier address-correction and return-to-sender fees without slowing down warehouse throughput.

## The Root Problem
Most 3PL integrations poll or receive `orders/create` webhooks within 1–5 minutes. If a buyer notices a Shop Pay autofill mistake 4 minutes after checkout—or accidentally ships to a P.O. Box—the label is already printed before CS sees the support ticket.

## Recommended 3-Step Workflow

### 1. Configure Native Shopify `FulfillmentHold` Rules
- **Risk-Based Holds (Always On):** Automatically place a native Shopify Fulfillment Hold (`fulfillmentOrderSubmitHold`) whenever an order contains:
  - P.O. Box / POB / APO / FPO / Packstation / Postfach strings
  - Missing house / building number (critical for UPS/FedEx US & DHL DE/NL)
  - Invalid postal code format
  - Street line exceeding 35 characters (prevents carrier label truncation)
- **Optional Universal Self-Edit Window (15–30 minutes):** Hold all new unfulfilled orders for 15–30 minutes so buyers who mistyped an apartment number or gift address can fix it themselves before the 3PL imports the order.

### 2. Confirm Your 3PL Respects Shopify `ON_HOLD` Fulfillment Orders
- **ShipStation / ShipBob / ShipMonk / Extensiv:** Verify your Shopify channel integration is set to import only **`OPEN` / `Unfulfilled`** fulfillment orders and skip **`ON_HOLD`** orders until released.

### 3. Enable Self-Serve In-Place Address Editing
- Surface an **Edit Shipping Address** widget directly on the Shopify **Thank You** and **Order Status** pages.
- Use Shopify's native `orderUpdate` GraphQL mutation so the original order ID, discount codes, tax lines, and analytics remain intact (never cancel-and-clone).
- Automatically release the hold as soon as the buyer saves a validated street address—or when the 30-minute timer expires.

---

*Automate this entire SOP in 2 minutes on Shopify Basic, Grow, Advanced, or Plus:*  
→ [Install OrderGuard on Shopify App Store](https://apps.shopify.com/orderguard-8) (Free for up to 15 guarded orders/month; $9/mo Starter 100; $29/mo Unlimited).
