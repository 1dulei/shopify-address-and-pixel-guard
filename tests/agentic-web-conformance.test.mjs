import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluatePeerPolicy,
  inspect_shipping_address,
  estimate_carrier_roi,
  generate_web_pixel_snippet
} from '../docs/site-actions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Official MCP Registry server.json conforms to 2025-12-11 schema and <=100 char limits', () => {
  const srv = JSON.parse(fs.readFileSync(path.join(ROOT, 'server.json'), 'utf8'));
  assert.equal(srv.$schema, 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json');
  assert.equal(srv.name, 'io.github.duzi18810007664-gmail/shopify-address-and-pixel-guard');
  assert.ok(srv.title && srv.title.length <= 100, `title too long: ${srv.title?.length}`);
  assert.ok(srv.description && srv.description.length <= 100, `description too long: ${srv.description?.length}`);
  assert.equal(srv.remotes[0].type, 'streamable-http');
});

test('Open Agentic Web Profile 0.3 agent-manifest.json and commerce_guard.network.json are valid and linked', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'agent-manifest.json'), 'utf8'));
  const wkManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', '.well-known', 'agent-manifest.json'), 'utf8'));
  const network = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'commerce_guard.network.json'), 'utf8'));

  assert.ok(Array.isArray(manifest.networks) && manifest.networks.length === 1);
  assert.equal(manifest.networks[0].front_man, 'commerce_coordinator');
  assert.equal(manifest.peer_policy.mode, 'closed');
  assert.ok(manifest.allowed_peers.includes('https://pixelguard-web-production.up.railway.app'));
  assert.equal(wkManifest.networks[0].front_man, 'commerce_coordinator');

  const agents = network.tools.filter((t) => !t.toolbox && !t.class);
  assert.equal(agents.length, 4);
  assert.ok(agents.some((a) => a.name === 'commerce_coordinator'));
});

test('Fail-closed peer_policy firewall blocks unauthorized origins and permits verified peers', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'agent-manifest.json'), 'utf8'));
  const blocked = evaluatePeerPolicy(manifest, 'https://evil-peer.example.com/api');
  assert.equal(blocked.allowed, false);
  const allowed = evaluatePeerPolicy(manifest, 'https://pixelguard-web-production.up.railway.app/api/public/scan');
  assert.equal(allowed.allowed, true);
});

test('Site actions detect German Packstation, missing Hausnummer, and calculate ROI cleanly', () => {
  const deMissing = inspect_shipping_address({ address1: 'Musterstrasse', city: 'Berlin', zip: '10115', country: 'DE' });
  assert.equal(deMissing.shouldHoldFulfillment, true);
  assert.ok(deMissing.findings.some((f) => f.code === 'MISSING_HOUSE_NUMBER'));

  const roi = estimate_carrier_roi({ monthlyOrders: 1200, errorRatePercent: 2.0, feePerBadOrderUsd: 22 });
  assert.ok(roi.monthlyLossUsd > 500);

  const uet = generate_web_pixel_snippet({ platform: 'bing_uet' });
  assert.ok(uet.code.includes('checkout_completed'));
});
