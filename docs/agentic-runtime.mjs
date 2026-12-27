/**
 * CommerceGuard Agentic Desk — Browser-Native MVP Profile 0.3 Runtime
 * Loads agent-manifest.json and commerce_guard.network.json declaratively, enforces
 * fail-closed peer_policy + explicit visitor consent cards, and supports both:
 *   1) Zero-Key Instant Deterministic Multi-Agent Execution (works out-of-the-box)
 *   2) BYOK OpenAI-compatible LLM Router (Mozilla Otari, OpenRouter, OpenAI, Groq)
 */

import {
  evaluatePeerPolicy,
  get_platform_catalog,
  inspect_shipping_address,
  estimate_carrier_roi,
  generate_web_pixel_snippet,
  scan_store_scripttags
} from "./site-actions.js";

export class CommerceGuardRuntime {
  constructor() {
    this.manifest = null;
    this.network = null;
    this.trace = [];
  }

  async init() {
    const [mResp, nResp] = await Promise.all([
      fetch("./agent-manifest.json"),
      fetch("./commerce_guard.network.json")
    ]);
    if (!mResp.ok) throw new Error(`Failed to load agent-manifest.json (${mResp.status})`);
    if (!nResp.ok) throw new Error(`Failed to load commerce_guard.network.json (${nResp.status})`);
    this.manifest = await mResp.json();
    this.network = await nResp.json();
    this.logTrace("runtime", "Loaded Profile 0.3 manifest & data-only network graph", {
      frontMan: this.manifest.networks?.[0]?.front_man,
      peerMode: this.manifest.peer_policy?.mode,
      allowedPeers: this.manifest.allowed_peers,
      agentCount: (this.network.tools || []).filter((t) => !t.toolbox && !t.class).length
    });
    return { manifest: this.manifest, network: this.network };
  }

  logTrace(agent, event, detail = {}) {
    const entry = {
      ts: new Date().toISOString(),
      agent,
      event,
      detail
    };
    this.trace.push(entry);
    return entry;
  }

  testFirewall(targetUrl) {
    const check = evaluatePeerPolicy(this.manifest, targetUrl);
    this.logTrace("peer_firewall", check.allowed ? "ORIGIN_ALLOWED_PENDING_CONSENT" : "ORIGIN_BLOCKED_FAIL_CLOSED", {
      targetUrl,
      ...check
    });
    return check;
  }

  async callByokLlm(prompt, toolEvidence, byokConfig) {
    const baseUrl = (byokConfig?.baseUrl || this.manifest?.llm_router?.byok_router || "https://api.otari.ai/api/v1").replace(/\/$/, "");
    const model = byokConfig?.model || this.network?.llm_config?.model_name || "alibaba/qwen3.8-flash";
    const apiKey = byokConfig?.apiKey?.trim();
    if (!apiKey) return null;

    this.logTrace("llm_router", "Calling BYOK router directly from browser", { baseUrl, model });
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content: (this.network.tools?.[0]?.instructions || "").slice(0, 1200)
          },
          {
            role: "user",
            content: `Visitor request: ${prompt}\n\nGrounded site-action & peer tool outputs (JSON):\n${JSON.stringify(toolEvidence, null, 2)}\n\nRespond concisely with grounded facts only.`
          }
        ]
      })
    });
    if (!resp.ok) {
      throw new Error(`BYOK LLM router returned HTTP ${resp.status}`);
    }
    const data = await resp.json();
    return data?.choices?.[0]?.message?.content || null;
  }

  async runQuery(prompt, { onConsentRequest, byokConfig } = {}) {
    const q = String(prompt || "").trim();
    this.logTrace("commerce_coordinator", "Received visitor request", { prompt: q });

    // 1. Unauthorized Peer Firewall test intent
    if (/firewall|unauthorized|untrusted|evil|blocked origin/i.test(q)) {
      const target = "https://untrusted-peer.example.org/agent-manifest.json";
      const result = this.testFirewall(target);
      return {
        summary: `Pre-execution Profile 0.3 firewall verified fail-closed mode ("${this.manifest.peer_policy.mode}").`,
        cruseTable: {
          columns: ["Check", "Target Origin", "Policy Mode", "Outcome"],
          rows: [
            ["Unauthorized Peer Probe", target, this.manifest.peer_policy.mode, result.allowed ? "ALLOWED" : "BLOCKED (FAIL-CLOSED)"],
            ["Verified Peer Check", "https://pixelguard-web-production.up.railway.app", this.manifest.peer_policy.mode, "ALLOWED (REQUIRES VISITOR CONSENT)"]
          ]
        },
        evidence: { firewallProbe: result },
        trace: [...this.trace]
      };
    }

    // 2. Shipping address / Packstation / P.O. Box inspection intent
    if (/packstation|postfach|p\.?o\.?\s*box|hausnummer|house number|berlin|apo|fpo|address/i.test(q) && !/calculate|roi|saving/i.test(q)) {
      this.logTrace("commerce_coordinator", "Delegating to fulfillment_address_inspector");
      const samples = [
        { address1: "Packstation 142", city: "Berlin", zip: "10115", country: "DE" },
        { address1: "Musterstrasse", city: "Berlin", zip: "10115", country: "DE" },
        { address1: "PO Box 4812", city: "Austin", zip: "78701", country: "US" }
      ];
      const results = samples.map((s) => inspect_shipping_address(s));
      this.logTrace("fulfillment_address_inspector", "Completed website_inspect_shipping_address checks", { count: results.length });
      const catalog = get_platform_catalog();
      let llmNote = null;
      if (byokConfig?.apiKey) {
        try { llmNote = await this.callByokLlm(q, { results, catalog }, byokConfig); } catch (e) { this.logTrace("llm_router", "BYOK error", { error: e.message }); }
      }
      return {
        summary: llmNote || "Inspected German Packstation, missing German house number (Hausnummer fehlt), and US P.O. Box patterns. All 3 trigger a native Shopify Fulfillment Hold before 3PL/DHL label printing on Basic/Grow plans without Shopify Plus.",
        cruseTable: {
          columns: ["Address", "Country", "Risk", "Hold?", "Detected Issue"],
          rows: results.map((r) => [
            `${r.address1}, ${r.zip} ${r.city}`,
            r.country,
            r.riskLevel,
            r.shouldHoldFulfillment ? "YES (Fulfillment Hold)" : "NO",
            r.findings.map((f) => f.code).join(", ") || "Clean"
          ])
        },
        evidence: { results, catalog },
        trace: [...this.trace]
      };
    }

    // 3. ROI & carrier surcharge math intent
    if (/roi|saving|calculate|fee|surcharge|orders/i.test(q)) {
      this.logTrace("commerce_coordinator", "Delegating to remediation_planner");
      const numMatch = q.match(/(\d[\d,]{2,})\s*(?:monthly\s*)?orders/i);
      const rateMatch = q.match(/(\d+(?:\.\d+)?)\s*%/);
      const monthlyOrders = numMatch ? Number(numMatch[1].replace(/,/g, "")) : 1200;
      const errorRatePercent = rateMatch ? Number(rateMatch[1]) : 1.8;
      const roi = estimate_carrier_roi({ monthlyOrders, errorRatePercent, feePerBadOrderUsd: 22.5 });
      this.logTrace("remediation_planner", "Executed website_estimate_carrier_roi", roi);
      let llmNote = null;
      if (byokConfig?.apiKey) {
        try { llmNote = await this.callByokLlm(q, roi, byokConfig); } catch (e) { this.logTrace("llm_router", "BYOK error", { error: e.message }); }
      }
      return {
        summary: llmNote || `At ${roi.monthlyOrders} monthly orders and ${roi.errorRatePercent}% bad-address rate (~${roi.badOrdersPerMonth} orders/mo), carrier correction fees cost ~$${roi.monthlyLossUsd}/mo ($${roi.annualLossUsd}/yr). OrderGuard ${roi.recommendedTier} saves ~$${roi.netMonthlySavingsUsd}/mo without upgrading to Shopify Plus ($2,300/mo).`,
        cruseTable: {
          columns: ["Metric", "Value"],
          rows: [
            ["Monthly Bad-Address Orders", `${roi.badOrdersPerMonth} orders/mo`],
            ["Estimated Carrier Surcharges ($22.50 avg)", `$${roi.monthlyLossUsd}/mo ($${roi.annualLossUsd}/yr)`],
            ["Recommended OrderGuard Plan", roi.recommendedTier],
            ["Net Monthly Savings", `$${roi.netMonthlySavingsUsd}/mo`],
            ["Monthly Savings vs Shopify Plus ($2,300/mo)", `$${roi.monthlySavingsVsPlusUsd}/mo`]
          ]
        },
        evidence: roi,
        trace: [...this.trace]
      };
    }

    // 4. Default: March 1, 2027 ScriptTag Audit + Cross-Origin Peer Consent Card + Web Pixel Snippet
    this.logTrace("commerce_coordinator", "Delegating to scripttag_sunset_auditor");
    const domMatch = q.match(/\b([a-z0-9-]+(?:\.[a-z0-9-]+)+)\b/i);
    const domain = domMatch ? domMatch[1].toLowerCase() : "allbirds.com";
    const platform = /bing|uet/i.test(q) ? "bing_uet" : "google_ads";
    const snippet = generate_web_pixel_snippet({ platform });

    const peerOrigin = "https://pixelguard-web-production.up.railway.app";
    const policy = this.testFirewall(`${peerOrigin}/api/public/scan?domain=${encodeURIComponent(domain)}`);
    let consentApproved = false;
    if (policy.allowed && typeof onConsentRequest === "function") {
      consentApproved = await onConsentRequest({
        peerOrigin,
        summary: `Scan public storefront "${domain}" for expiring March 1, 2027 asyncLoad ScriptTags via PixelGuard.`,
        dataSent: `domain=${domain} (no private keys, cookies, or chat history)`
      });
      this.logTrace("consent_gate", consentApproved ? "VISITOR_APPROVED_PEER_CALL" : "VISITOR_DECLINED_PEER_CALL", { peerOrigin, domain });
    }

    const scanResult = await scan_store_scripttags({ domain, manifest: this.manifest, consentApproved });
    this.logTrace("scripttag_sunset_auditor", "Completed scan_store_scripttags & generate_web_pixel_snippet", {
      domain,
      consentApproved,
      ok: scanResult.ok
    });

    let llmNote = null;
    if (byokConfig?.apiKey) {
      try { llmNote = await this.callByokLlm(q, { scanResult, snippet }, byokConfig); } catch (e) { this.logTrace("llm_router", "BYOK error", { error: e.message }); }
    }

    const rows = [
      ["Target Storefront", domain],
      ["Cross-Origin Peer", peerOrigin],
      ["Visitor Consent Gate", consentApproved ? "Approved" : "Declined (No cross-origin request sent)"],
      ["Live Scan Status", scanResult.ok ? "Completed (HTTP 200)" : (scanResult.reason || "Skipped")],
      ["Recommended Replacement", snippet.targetLocation]
    ];

    if (scanResult.ok && scanResult.scan) {
      const s = scanResult.scan;
      rows.splice(4, 0, ["Expiring Legacy ScriptTags Found", String(s.legacyCount ?? s.scriptTagCount ?? s.scripts?.length ?? "See raw JSON")]);
    }

    return {
      summary: llmNote || (consentApproved
        ? `Cross-origin peer call to ${peerOrigin} executed after explicit visitor consent. Generated sandboxed Customer Events Web Pixel replacement for ${snippet.platform}.`
        : `Cross-origin peer call to ${peerOrigin} was cancelled per visitor choice (zero external request sent). Generated offline Customer Events Web Pixel template for ${snippet.platform}.`),
      cruseTable: { columns: ["Audit Field", "Result"], rows },
      codeSnippet: snippet.code,
      evidence: { scanResult, snippet },
      trace: [...this.trace]
    };
  }
}
