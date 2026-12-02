// 0.6.57: the Minima dollar token's on-chain name AND ticker are "USDT". Every name that reaches a screen must be
// "MxUSD", decided by the token id, never by what the node calls it (owner report 2026-12-02: screens printed the
// runtime name). A DIFFERENT token whose name reads as USDT/MxUSD must never be shown as the dollar token.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const base = path.join(__dirname, '..');
const MX = '0x7D39745FBD29049BE29850B55A18BF550E4D442F930F86266E34193D89042A90';
const ONCHAIN = { name: { name: 'USDT', ticker: 'USDT', owner: 'MINIMAXIA.GLOBAL.SA' }, decimals: '8' };
const FAKE = '0x' + 'CD'.repeat(32);

test('PP.tokenName and PP.tokenLabel name the dollar token MxUSD by its id', () => {
  const c = { console }; c.self = c; vm.createContext(c);
  for (const f of ['decimal.js', 'covenant.js', 'curve.js']) vm.runInContext(fs.readFileSync(path.join(base, f), 'utf8'), c, { filename: f });
  const PP = vm.runInContext('PP', c);
  assert.equal(PP.tokenName(ONCHAIN, MX), 'MxUSD');
  assert.equal(PP.tokenName(ONCHAIN, MX.toLowerCase()), 'MxUSD');
  assert.equal(PP.tokenName('USDT', MX), 'MxUSD');
  assert.equal(PP.tokenLabel({ tok: MX, tokName: 'USDT' }), 'MxUSD');
  assert.equal(PP.tokenName({ name: { name: 'Gold', ticker: 'GLD' } }, FAKE), 'GLD');
});

test('the feed recorder (service.js labelOf) names MxUSD by id and never lets another token read as it', () => {
  const c = { MDS: { cmd() {}, sql() {}, log() {}, init() {} }, console }; vm.createContext(c);
  vm.runInContext(['runtime-guard.js', 'decimal.js', 'covenant.js', 'curve.js', 'reserve-recovery.js', 'input-claims.js', 'service.js'].map(f => fs.readFileSync(path.join(base, f), 'utf8')).join('\n'), c);
  assert.equal(c.labelOf(ONCHAIN, MX), 'MxUSD');
  assert.equal(c.labelOf(ONCHAIN, FAKE), FAKE, 'an imitation "USDT" is named by its whole id');
  assert.equal(c.labelOf({ name: { ticker: 'MxUSD' } }, FAKE), FAKE);
  assert.equal(c.labelOf({ name: { ticker: 'GLD' } }, FAKE), 'GLD');
});

test('the page maps stored "USDT" feed rows, keeps MxUSD casing in upper-cased labels and on the wallet card', () => {
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8'), css = fs.readFileSync(path.join(base, 'style.css'), 'utf8');
  assert.match(html, /function feedLabel\(l\) \{ return \/\^\(mx\)\?usdt\$\/i\.test/);
  assert.match(html, /feedLabel\(ev\.tokenLabel\)/);
  assert.match(html, /esc\(name === "MxUSD" \? name : name\.toUpperCase\(\)\)/);
  assert.match(css, /\.keepcase \{ text-transform: none; \}/);
  assert.ok(!/"[^"\n]*\bUSDT\b[^"\n]*"/.test(html.replace(/\/\/[^\n]*/g, '').replace(/MKT_[A-Z_]+|USDT_TOKENID|MINIMAUSDT|mexc[^"]*|\/\^\(mx\)\?usdt\$\/i/g, '')), 'no quoted on-screen text names the dollar token USDT');
});

test('0.6.58: the pool calculator keeps MxUSD\'s casing in its upper-cased field labels', () => {
  const src = fs.readFileSync(path.join(base, 'calc.js'), 'utf8');
  assert.match(src, /function keepCase\(el, text\)/);
  assert.match(src, /sp\.className = "field__label"; sp\.setAttribute\("data-pc-label", key\); keepCase\(sp, label\);/);
  assert.match(src, /querySelectorAll\("\.field__label\[data-pc-label\]"\)\.forEach\(function \(e\) \{ keepCase\(e, e\.textContent\); \}\)/);
  // run keepCase on a tiny DOM stand-in
  const made = [];
  const doc = { createElement: () => { const n = { style: {}, textContent: '', kids: [] }; made.push(n); return n; }, createTextNode: (t) => ({ text: t }) };
  const m = src.match(/function keepCase\(el, text\) \{[\s\S]*?\n        \}\n/);
  const keepCase = new Function('document', m[0] + '; return keepCase;')(doc);
  const el = { textContent: 'x', kids: [], appendChild(n) { this.kids.push(n); } };
  keepCase(el, 'MxUSD you add');
  assert.equal(el.kids[0].textContent, 'MxUSD'); assert.equal(el.kids[0].style.textTransform, 'none'); assert.equal(el.kids[1].text, ' you add');
});
