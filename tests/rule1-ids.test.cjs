// RULE 1 (0.6.39): identifiers are shown WHOLE. PP.shorten, PP.tokenLabel and service.js's label fallback used
// to cut txpowids, pool addresses and token ids to 8…6 / 8… with no way back to the full value.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const base = path.join(__dirname, '..');
const ID = '0x7D39745FBD29049BE29850B55A18BF550E4D442F930F86266E34193D89042A90';

test('PP.shorten and PP.tokenLabel return the whole identifier', () => {
  const c = { console }; c.self = c; vm.createContext(c);
  for (const f of ['decimal.js', 'covenant.js', 'curve.js']) vm.runInContext(fs.readFileSync(path.join(base, f), 'utf8'), c, { filename: f });
  const PP = vm.runInContext('PP', c);
  assert.equal(PP.shorten(ID), ID);
  const OTHER = '0x' + 'AB'.repeat(32);   // an unnamed token that is not MxUSD
  assert.equal(PP.tokenLabel({ tok: OTHER }), OTHER);
  // 0.6.56: the Minima dollar token is MxUSD by its id, whatever its stored name says
  assert.equal(PP.tokenLabel({ tok: ID }), 'MxUSD');
  assert.equal(PP.tokenLabel({ tok: ID, tokName: 'USDT' }), 'MxUSD');
});

test('no engine or page source concatenates an ellipsis onto a cut identifier', () => {
  for (const f of ['curve.js', 'service.js', 'index.html']) {
    const s = fs.readFileSync(path.join(base, f), 'utf8');
    assert.ok(!/(substring|slice)\(\s*0\s*,\s*\d+\s*\)\)?\s*\+\s*["']…["']/.test(s), f + ' cuts a value and appends …');
  }
});

test('service.js names an unnamed token by its whole id, with no shortening helper left to "restore" (0.6.51)', () => {
  const src = fs.readFileSync(path.join(base, 'service.js'), 'utf8');
  assert.ok(!/function short\s*\(/.test(src) && !/\bshort\(/.test(src), 'service.js still has a short() helper');
  const c = { MDS: { cmd() {}, sql() {}, log() {}, init() {} }, console }; vm.createContext(c);
  vm.runInContext(['runtime-guard.js', 'decimal.js', 'covenant.js', 'curve.js', 'reserve-recovery.js', 'input-claims.js', 'service.js'].map(f => fs.readFileSync(path.join(base, f), 'utf8')).join('\n'), c);
  const O = '0x' + 'AB'.repeat(32); assert.equal(c.labelOf(undefined, O), O); assert.equal(c.labelOf({ name: {} }, O), O); assert.equal(c.labelOf({ name: { name: 'MxUSD' } }, ID), 'MxUSD');   // 0.6.57: the MxUSD id is named MxUSD; an unnamed OTHER token by its whole id
});
