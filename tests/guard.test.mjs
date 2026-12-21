import test from 'node:test';
import assert from 'node:assert/strict';
import { validateShippingAddress, extractAsyncLoadScriptTags } from '../src/index.mjs';

test('detects US P.O. Box and POB # variations', () => {
  const r1 = validateShippingAddress({ address1: 'P.O. Box 419', zip: '78701', countryCode: 'US' });
  assert.equal(r1.shouldHold, true);
  assert.ok(r1.issues.some((i) => i.code === 'PO_BOX_DETECTED'));

  const r2 = validateShippingAddress({ address1: 'POB #88', zip: '80202', countryCode: 'US' });
  assert.equal(r2.shouldHold, true);
  assert.ok(r2.issues.some((i) => i.code === 'PO_BOX_DETECTED'));
});

test('detects German Packstation, Postfach, and missing house number (Hausnummer fehlt)', () => {
  const r1 = validateShippingAddress({ address1: 'Packstation 104', zip: '10115', countryCode: 'DE' });
  assert.equal(r1.shouldHold, true);
  assert.ok(r1.issues.some((i) => i.code === 'PO_BOX_DETECTED'));

  const r2 = validateShippingAddress({ address1: 'Hauptstraße', zip: '10115', countryCode: 'DE' });
  assert.equal(r2.shouldHold, true);
  assert.ok(r2.issues.some((i) => i.code === 'MISSING_HOUSE_NUMBER'));
});

test('detects Dutch Postbus and invalid NL postal code', () => {
  const r1 = validateShippingAddress({ address1: 'Postbus 1234', zip: '1000 AA', countryCode: 'NL' });
  assert.equal(r1.shouldHold, true);
  assert.ok(r1.issues.some((i) => i.code === 'PO_BOX_DETECTED'));

  const r2 = validateShippingAddress({ address1: 'Keizersgracht 120', zip: '1015', countryCode: 'NL' });
  assert.equal(r2.shouldHold, true);
  assert.ok(r2.issues.some((i) => i.code === 'INVALID_POSTAL_CODE'));
});

test('detects French Boîte postale and Spanish Apartado de correos', () => {
  const r1 = validateShippingAddress({ address1: 'Boîte postale 42', zip: '75001', countryCode: 'FR' });
  assert.equal(r1.shouldHold, true);
  const r2 = validateShippingAddress({ address1: 'Apartado de correos 18', zip: '28001', countryCode: 'ES' });
  assert.equal(r2.shouldHold, true);
});

test('detects military APO/FPO when enabled and 35-char 3PL line overflow', () => {
  const r1 = validateShippingAddress({ address1: 'Unit 2050 Box 4190', city: 'APO', zip: '09112', countryCode: 'US' }, { blockMilitaryBox: true });
  assert.equal(r1.shouldHold, true);
  assert.ok(r1.issues.some((i) => i.code === 'MILITARY_ADDRESS_DETECTED'));

  const r2 = validateShippingAddress({ address1: '12345 Very Long Boulevard Building North Wing Suite 999', zip: '78701', countryCode: 'US' });
  assert.ok(r2.issues.some((i) => i.code === 'ADDRESS1_TOO_LONG'));
});

test('passes clean street addresses across US, DE, NL, GB, CA', () => {
  assert.equal(validateShippingAddress({ address1: '742 Evergreen Terrace', zip: '78701', countryCode: 'US' }).valid, true);
  assert.equal(validateShippingAddress({ address1: 'Hauptstraße 42', zip: '10115', countryCode: 'DE' }).valid, true);
  assert.equal(validateShippingAddress({ address1: 'Keizersgracht 120', zip: '1015 CW', countryCode: 'NL' }).valid, true);
  assert.equal(validateShippingAddress({ address1: '221B Baker Street', zip: 'NW1 6XE', countryCode: 'GB' }).valid, true);
  assert.equal(validateShippingAddress({ address1: '100 Queen St W', zip: 'M5H 2N2', countryCode: 'CA' }).valid, true);
});

test('extracts legacy Shopify asyncLoad ScriptTags and hardcoded tracking pixels', () => {
  const sampleHtml = `
    <script>function asyncLoad() { var urls = ["https:\\/\\/cdn1.stamped.io\\/files\\/widget.min.js", "https:\\/\\/loox.io\\/widget\\/123.js"]; }</script>
    <script src="https://connect.facebook.net/en_US/fbevents.js"></script>
  `;
  const res = extractAsyncLoadScriptTags(sampleHtml);
  assert.equal(res.count, 2);
  assert.deepEqual(res.domains, ['cdn1.stamped.io', 'loox.io']);
  assert.deepEqual(res.hardcodedTracking, ['Meta Pixel (fbevents.js)']);
});
