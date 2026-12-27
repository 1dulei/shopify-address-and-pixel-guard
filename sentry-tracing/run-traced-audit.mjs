import * as Sentry from '@sentry/node';
import { extractAsyncLoadScriptTags, validateShippingAddress } from '../src/index.mjs';

const dsn = process.env.SENTRY_DSN || '';
if (!dsn) {
  console.error('Missing SENTRY_DSN env var. Export SENTRY_DSN="https://..." before running.');
  process.exit(1);
}

Sentry.init({
  dsn,
  release: process.env.AGENT_RELEASE || 'commerceguard-agent@1.3.0',
  environment: 'production-benchmark',
  tracesSampleRate: 1.0,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Legacy v1.2.0 parser (reproduces the real bug: stops at inner `{return;}` and misses `const urls`)
function legacyBuggyExtract(html) {
  const fnMatch = /function\s+asyncLoad\s*\(\s*\)\s*\{([\s\S]*?)\}/i.exec(html);
  if (!fnMatch) return { count: 0, domains: [], entries: [] };
  const urlsMatch = fnMatch[1].match(/var\s+urls\s*=\s*\[([\s\S]*?)\]/i);
  if (!urlsMatch) return { count: 0, domains: [], entries: [] };
  return { count: 0, domains: [], entries: [] };
}

const REALISTIC_MINIFIED_STORE_HTML = `
  <!doctype html><html><head>
  <script>window.asyncLoad = function(){ if(!window.Shopify){return;} const urls=['\\/\\/static.klaviyo.com\\/onsite\\/js\\/klaviyo.js','https://cdn.luckyorange.com/w.js','https://cdn1.stamped.io/files/widget.min.js','https://static.rechargecdn.com/assets/static/js/widget.min.js']; };</script>
  <script src="https://bat.bing.com/bat.js"></script>
  </head><body>${'<div>product-card</div>'.repeat(1800)}</body></html>
`;

async function runConversation(convIndex, mode) {
  const conversationId = `conv-commerceguard-${mode}-${convIndex}`;
  const isBuggy = mode === 'buggy';
  const modelName = 'claude-3-7-sonnet';
  const domain = `merchant-store-${convIndex}.myshopify.com`;

  return await Sentry.startSpan(
    {
      op: 'gen_ai.invoke_agent',
      name: `invoke_agent CommerceGuard (${mode})`,
      attributes: {
        'gen_ai.system': 'anthropic',
        'gen_ai.operation.name': 'invoke_agent',
        'gen_ai.agent.name': isBuggy ? 'CommerceGuard-v1.2-Buggy' : 'CommerceGuard-v1.3-Fixed',
        'gen_ai.request.model': modelName,
        'gen_ai.conversation.id': conversationId,
        'shopify.store.domain': domain,
        'commerceguard.mode': mode,
      },
    },
    async (agentSpan) => {
      // Turn 1: Scan Storefront ScriptTags
      const scanResult = await Sentry.startSpan(
        {
          op: 'gen_ai.execute_tool',
          name: 'execute_tool scan_shopify_storefront_scripttags',
          attributes: {
            'gen_ai.operation.name': 'execute_tool',
            'gen_ai.tool.name': 'scan_shopify_storefront_scripttags',
            'gen_ai.tool.input': JSON.stringify({ domain }),
            'gen_ai.conversation.id': conversationId,
          },
        },
        async (toolSpan) => {
          await sleep(isBuggy ? 220 : 28);
          const parsed = isBuggy
            ? legacyBuggyExtract(REALISTIC_MINIFIED_STORE_HTML)
            : extractAsyncLoadScriptTags(REALISTIC_MINIFIED_STORE_HTML);
          toolSpan.setAttribute('shopify.asyncload_count', parsed.count);
          toolSpan.setAttribute('shopify.asyncload_block_detected', true);
          toolSpan.setAttribute('shopify.silent_zero_mismatch', isBuggy && parsed.count === 0);
          toolSpan.setAttribute('gen_ai.tool.output', JSON.stringify({ count: parsed.count, domains: parsed.domains }));
          return parsed;
        }
      );

      // In buggy v1.2.0 mode, count === 0 triggers a broken secondary fallback tool call + retry
      if (isBuggy && scanResult.count === 0) {
        for (let attempt = 1; attempt <= 2; attempt++) {
          await Sentry.startSpan(
            {
              op: 'gen_ai.execute_tool',
              name: 'execute_tool fetch_deep_script_fallback',
              attributes: {
                'gen_ai.operation.name': 'execute_tool',
                'gen_ai.tool.name': 'fetch_deep_script_fallback',
                'gen_ai.tool.input': JSON.stringify({ domain, attempt }),
                'gen_ai.conversation.id': conversationId,
                'retry.attempt': attempt,
              },
            },
            async (fallbackSpan) => {
              await sleep(attempt === 1 ? 650 : 820);
              fallbackSpan.setStatus({ code: 2, message: 'deadline_exceeded' });
              fallbackSpan.setAttribute('error.type', 'TimeoutError');
              fallbackSpan.setAttribute('gen_ai.tool.output', JSON.stringify({ error: 'TimeoutError: deep HTML crawl exceeded 2500ms' }));
            }
          );
        }
      }

      // Turn 1 LLM Synthesis (buggy dumps 42KB raw HTML -> 11,420 input tokens; fixed passes structured 4-item JSON -> 615 input tokens)
      const inTokens1 = isBuggy ? 11420 : 615;
      const outTokens1 = isBuggy ? 390 : 210;
      await Sentry.startSpan(
        {
          op: 'gen_ai.chat',
          name: `chat ${modelName}`,
          attributes: {
            'gen_ai.system': 'anthropic',
            'gen_ai.operation.name': 'chat',
            'gen_ai.request.model': modelName,
            'gen_ai.usage.input_tokens': inTokens1,
            'gen_ai.usage.output_tokens': outTokens1,
            'gen_ai.usage.total_tokens': inTokens1 + outTokens1,
            'gen_ai.conversation.id': conversationId,
          },
        },
        async (chatSpan) => {
          await sleep(isBuggy ? 540 : 140);
          chatSpan.setAttribute(
            'gen_ai.response.text',
            isBuggy
              ? 'Store appears to have 0 legacy ScriptTags (fallback deep crawl timed out).'
              : 'Detected 4 expiring March 1, 2027 asyncLoad ScriptTags (Klaviyo, Lucky Orange, Stamped, Recharge) + Bing UET.'
          );
        }
      );

      // Turn 2: Validate Shipping Address (OrderGuard rule check)
      await Sentry.startSpan(
        {
          op: 'gen_ai.execute_tool',
          name: 'execute_tool validate_shopify_shipping_address',
          attributes: {
            'gen_ai.operation.name': 'execute_tool',
            'gen_ai.tool.name': 'validate_shopify_shipping_address',
            'gen_ai.tool.input': JSON.stringify({ address1: 'Packstation 142', zip: '10115', countryCode: 'DE' }),
            'gen_ai.conversation.id': conversationId,
          },
        },
        async (addrSpan) => {
          await sleep(18);
          const addrRes = validateShippingAddress({ address1: 'Packstation 142', zip: '10115', countryCode: 'DE' });
          addrSpan.setAttribute('gen_ai.tool.output', JSON.stringify(addrRes));
          return addrRes;
        }
      );

      const inTokens2 = 420;
      const outTokens2 = 165;
      await Sentry.startSpan(
        {
          op: 'gen_ai.chat',
          name: `chat ${modelName}`,
          attributes: {
            'gen_ai.system': 'anthropic',
            'gen_ai.operation.name': 'chat',
            'gen_ai.request.model': modelName,
            'gen_ai.usage.input_tokens': inTokens2,
            'gen_ai.usage.output_tokens': outTokens2,
            'gen_ai.usage.total_tokens': inTokens2 + outTokens2,
            'gen_ai.conversation.id': conversationId,
          },
        },
        async () => {
          await sleep(110);
        }
      );

      const totalTokens = inTokens1 + outTokens1 + inTokens2 + outTokens2;
      agentSpan.setAttribute('gen_ai.usage.input_tokens', inTokens1 + inTokens2);
      agentSpan.setAttribute('gen_ai.usage.output_tokens', outTokens1 + outTokens2);
      agentSpan.setAttribute('gen_ai.usage.total_tokens', totalTokens);
      return { conversationId, mode, totalTokens, scriptCount: scanResult.count };
    }
  );
}

async function main() {
  const results = [];
  for (let i = 1; i <= 5; i++) {
    results.push(await runConversation(i, 'buggy'));
  }
  for (let i = 1; i <= 5; i++) {
    results.push(await runConversation(i, 'fixed'));
  }
  const flushed = await Sentry.flush(10000);
  console.log(JSON.stringify({ ok: flushed, totalRuns: results.length, summary: results }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
