// 0.6.55: the headless keep-fresh refresh of an OWN pool whose signing state is confirmed (SIGNING_UNVERIFIED 0), run in
// the packaged service bundle against a stand-in node: it funds the refresh from the SMALLEST sufficient wallet coin,
// refreshes at most one pool per pass, reads the covenant row before writing it (a tracked row is left alone), shares one key-mode probe for draft
// assembly and rechecks at signing and posting, and a second pass signs nothing while the first is still pending. A HELD pool
// (signing never confirmed) cannot refresh: the MDS bundle tells the owner once (MDS.notify + pp_kv).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), os = require('node:os');
const { pieces, verb } = require('./node-standin.cjs');
const root = process.env.PP_ENGINE_ROOT || path.resolve(__dirname, '..');
const desktop = process.env.PP_DESKTOP_ROOT || path.resolve(root, '../../desktop/minimacore-desktop');
const { makeSqlShim } = require(path.join(desktop, 'main/pandapools/sqlshim.js'));
const hex = n => '0x' + n.toString(16).toUpperCase().padStart(64, '0');
const BLOCK = '0x3FFDB1A06A2DCA90BEE0D7C0F5BA62B9AF23BF5D73A23D63555492F88D1E3828';
const OPK = hex(3), OADR = hex(2), TOK = hex(1), KMIN = '50', TIP = 5000, WALLET = hex(600), WPK = hex(601);
const POOLS = [hex(77), hex(78)];
const BIG = hex(20), SMALL = hex(21), DUST = hex(22);
const invoke = (fn, ...args) => new Promise(r => fn(...args, r));
const wait = (cond, ms = 20000) => new Promise((r, j) => { const end = Date.now() + ms; (function t() { if (cond()) return r(); if (Date.now() > end) return j(new Error('timed out')); setTimeout(t, 5); })(); });

function node(opts) {
  let registering = false;
  const ran = [], held = [], hold = { txnsign: !!opts.holdSign };
  const reserve = (pool, n, tokenid, amount) => ({ coinid: hex(n), address: pool, tokenid, amount, tokenamount: amount, spent: false, state: [], created: String(TIP - 1000) });
  const reserves = { [POOLS[0]]: [reserve(POOLS[0], 10, '0x00', '1000'), reserve(POOLS[0], 11, TOK, '500')], [POOLS[1]]: [reserve(POOLS[1], 12, '0x00', '1000'), reserve(POOLS[1], 13, TOK, '500')] };
  const wcoin = (id, amount) => ({ coinid: id, address: WALLET, tokenid: '0x00', amount, spent: false, state: [], created: '100' });
  const wallet = [wcoin(BIG, '1000'), wcoin(SMALL, opts.smallAmount || '0.5'), wcoin(DUST, '0.0000000001')];
  const all = [].concat(...Object.values(reserves), wallet);
  function reply(p, v) {
    if (opts.trackingList && p === 'scripts') return opts.trackingList;
    if (p === 'checkmode') return { status: true, response: { writemode: true, dblocked: false } };
    if (p.startsWith('keys action:genkey')) return { status: true, response: { publickey: BLOCK } };
    if (p === 'keys') return { status: true, response: { keys: [{ publickey: OPK, uses: 5, size: 128, depth: 4 }, { publickey: WPK, uses: 1, size: 128, depth: 4 }] } };
    if (p === 'block') return { status: true, response: { block: String(TIP) } };
    for (const pool of POOLS) {
      if (p === 'balance address:' + pool) return { status: true, response: [{ coins: '2' }] };
      if (p === 'coins address:' + pool) return { status: true, response: reserves[pool] };
      if (p === 'scripts address:' + pool) {
        if (opts.lookup) return opts.lookup(pool);
        registering = pool;
        if (opts.trackFalse && !opts.registered) return {status:true, response:{address:pool, track:false, simple:false}};
        return opts.untracked && !opts.registered ? { status: false, error: 'Script with that address not found' } : { status: true, response: { address: pool, track: true, simple: false } };
      }
    }
    if (p === 'scripts address:' + WALLET) return { status: true, response: { address: WALLET, simple: true, publickey: WPK } };
    if (p === 'coins relevant:true sendable:true tokenid:0x00 checkmempool:true') return { status: true, response: wallet };
    const asked = (p.match(/^coins (?:checkmempool:true )?coinid:(0x[0-9a-fA-F]{64})$/) || [])[1];
    if (asked) { const c = all.find(x => x.coinid.toUpperCase() === asked.toUpperCase()); return { status: true, response: c ? [c] : [] }; }
    if (v === 'runscript') return { status:true, response:{ parseok:true, script:{address:registering} } };
    if (v === 'newscript') { opts.registered = true; return {status:true, response:{address:registering, track:true, simple:false}}; }
    if (v === 'txncheck') return { status: true, response: { valid: { scripts: true, mmrproofs: true }, validamounts: true } };
    if (v === 'txnpost') return { status: true, response: { txpowid: hex(9999) } };
    if (v.startsWith('txn') || v === 'newscript') return { status: true, response: {} };
    return { status: true, response: [] };
  }
  return {
    ran, held, hold,
    cmd(q, cb) { const ps = pieces(q); ps.forEach(p => ran.push(p)); const p = ps[0], v = verb(p); if (hold[v]) { held.push(() => cb(reply(p, v))); return; } if (cb) cb(reply(p, v)); },
    count: re => ran.filter(p => re.test(p)).length
  };
}
function bundle() {
  const line = fs.readFileSync(path.join(root, 'build.sh'), 'utf8').split('\n').find(l => /^cat .*service\.js\s*>/.test(l));
  return line.replace(/^cat\s+/, '').split('>')[0].trim().split(/\s+/);
}
async function context(n, pools, unverified) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-keepfresh-')), sql = await makeSqlShim(path.join(dir, 'pool.sqlite')), logs = [], notes = [];
  const c = { console, setTimeout, clearTimeout, setInterval, clearInterval };
  c.MDS = { cmd: n.cmd, sql: sql.sql, log: m => logs.push(m), init() {}, notify: m => notes.push(m), persistRecovery: cb => cb(sql.flushChecked()) };
  c.self = c; vm.createContext(c);
  vm.runInContext(bundle().map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n'), c, { filename: 'service-bundle.js' });
  await new Promise(r => c.ensureTables(r));
  for (const pool of pools) await invoke(sql.sql, "INSERT INTO pp_ownpools (address,mx,opk,oadr,tok,tdec,kmin,script,opkuses,signing_unverified) VALUES ('" + pool.toLowerCase() + "','','" + OPK + "','" + OADR + "','" + TOK + "',8,'" + KMIN + "',''," + 5 + "," + unverified + ")");
  return { c, logs, notes, sql:sql.sql, close: () => { sql.flush(); sql._db.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

test('confirmed own pool: smallest sufficient coin, one pool per pass, no needless newscript, one draft probe; a second pass signs nothing while the first is pending', async () => {
  const n = node({ holdSign: true }), h = await context(n, POOLS, 0);
  try {
    h.c.maybeRefreshSvc();
    await wait(() => n.held.length === 1);
    assert.equal(n.count(/^txncreate /), 1, 'one refresh per pass (two pools are aging)');
    const inputs = n.ran.filter(p => p.startsWith('txninput ')).map(p => p.split('coinid:')[1]);
    assert(inputs.includes(SMALL), 'funded from the smallest sufficient coin: ' + JSON.stringify(inputs));
    assert(!inputs.includes(BIG) && !inputs.includes(DUST), 'not the largest, not a coin below the dust it must pay');
    assert.equal(n.count(/^newscript /), 0, 'the covenant row is already tracked: not rewritten');
    const pool = POOLS.find(p => n.ran.includes('scripts address:' + p));
    assert.ok(pool);
    assert.ok(n.ran.indexOf('scripts address:' + pool) < n.ran.findIndex(p => p.startsWith('txncreate ')));
    assert.equal(n.count(/^keys action:genkey/), 2, 'one probe for draft assembly and a fresh probe for the first signature');
    assert.equal(n.count(/^txnsign /), 1, 'the first refresh is waiting on its first signature');
    // a second pass while the first is pending: the per-pool guard and the sign queue — nothing new is signed
    h.c.lastRefreshTs = 0; h.c.maybeRefreshSvc();
    await new Promise(r => setTimeout(r, 300));
    assert.equal(n.count(/^txnsign /), 1, 'second pass: no signature'); assert.equal(n.count(/^txncreate /), 1, 'second pass: no new transaction');
    h.c.lastRefreshTs = 0; for (const k of Object.keys(h.c.REFRESH_SVC)) delete h.c.REFRESH_SVC[k];   // even past the per-pool TTL
    h.c.maybeRefreshSvc();
    await new Promise(r => setTimeout(r, 300));
    assert.equal(n.count(/^txnsign /), 1, 'the sign queue still holds the second refresh while the first signature is pending');
    // the first signature answers: the first refresh completes (owner key signs too) and posts once
    n.hold.txnsign = false; while (n.held.length) n.held.shift()();
    await wait(() => n.count(/^txnpost /) >= 1);
    assert(n.ran.includes('txnsign id:' + n.ran.find(p => p.startsWith('txncreate ')).split('id:')[1] + ' publickey:' + OPK), 'the owner key signed the grow branch');
  } finally { h.close(); }
});
test('an untracked covenant row is written once, as trackall:true', async () => {
  for (const options of [{untracked:true}, {trackFalse:true}]) {
  const n = node(options), h = await context(n, [POOLS[0]], 0);
  try {
    h.c.maybeRefreshSvc();
    await wait(() => n.count(/^txnpost /) >= 1);
    assert.equal(n.count(/^newscript trackall:true /), 1);
  } finally { h.close(); }
  }
});
test('MDS bundle: a HELD own pool is never refreshed, and the owner is told once (notify + pp_kv), address in full', async () => {
  const n = node({}), h = await context(n, [POOLS[0]], 1);
  try {
    h.c.maybeRefreshSvc(); await new Promise(r => setTimeout(r, 300));
    h.c.lastRefreshTs = 0; h.c.maybeRefreshSvc(); await new Promise(r => setTimeout(r, 300));
    assert.equal(n.count(/^txn/), 0, 'held: nothing built or signed');
    assert.equal(h.notes.length, 1, 'told once: ' + JSON.stringify(h.notes));
    assert(h.notes[0].includes(POOLS[0]), 'the full pool address');
  } finally { h.close(); }
});

test('ambiguous script lookups stop before registration, funding, or signing', async () => {
  for (const result of [null, {status:false,error:'lookup timed out'}, {status:false,pending:true,error:'Script with that address not found'},
    {status:true,response:{address:WALLET,track:false,simple:false}}, {status:true,response:[]}]) {
    const n = node({lookup: () => result}), h = await context(n, [POOLS[0]], 0);
    try {
      h.c.maybeRefreshSvc();
      assert(n.ran.includes('scripts address:' + POOLS[0]));
      assert.equal(n.count(/^(?:newscript|txn)/), 0);
    } finally { h.close(); }
  }
});

test('the smallest already-claimed coin is skipped and a newly held pool cannot finish signing', async () => {
  const n = node({holdSign:true}), h = await context(n, [POOLS[0]], 0);
  try {
    assert(await invoke(h.c.PoolInputClaims.post, [SMALL], 'existing'));
    h.c.maybeRefreshSvc(); await wait(() => n.held.length === 1);
    assert(n.ran.some(p => p.endsWith('coinid:' + BIG) && p.startsWith('txninput ')));
    await invoke(h.sql, "UPDATE pp_ownpools SET signing_unverified=1");
    n.hold.txnsign = false; n.held.shift()();
    assert.equal(n.count(/^txnsign /), 1);
    assert.equal(n.count(/^txnpost /), 0);
    assert.equal(n.count(/^txndelete /), 1);
  } finally { h.close(); }
});

test('empty discovery still refreshes an own pool, including exact small change without BigInt', async () => {
  const n = node({smallAmount:'0.00000000100000000000000000001'}), h = await context(n, [POOLS[0]], 0);
  try {
    h.c.HAS_BIG = false;
    h.c.scan();
    assert.equal(n.count(/^txnpost /), 1);
    assert(n.ran.some(p => p.startsWith('txnoutput ') && p.includes('amount:0.00000000000000000000000000001 address:' + WALLET)));
    assert.equal(n.count(/^keys action:genkey/), 5, 'draft, both signatures, post, and cleanup');
  } finally { h.close(); }
});

test('change preserves a wallet coin with more than 40 significant digits', async () => {
  const n = node({smallAmount:'0.12345678901234567890123456789012345678901234'}), h = await context(n, [POOLS[0]], 0);
  try {
    h.c.maybeRefreshSvc();
    assert(n.ran.some(p => p.startsWith('txnoutput ') && p.includes('amount:0.12345678801234567890123456789012345678901234 address:' + WALLET)));
  } finally { h.close(); }
});

const nativeJar = process.env.PP_NATIVE_MDS_JAR || path.resolve(root, '../../core/Minima/jar/minima.jar');
test('the service starts on the native Rhino MDS bridge and a HELD pool with missing reserves gets one H2 notice',
  {skip: fs.existsSync(nativeJar) ? false : 'requires local Minima MDS jar'}, () => {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-rhino-'));
    try {
      const service = path.join(scratch, 'service.js');
      fs.writeFileSync(service, bundle().map(f => fs.readFileSync(path.join(root, f), 'utf8')).join(''));
      const {execFileSync} = require('node:child_process');
      execFileSync('javac', ['-cp', nativeJar, '-d', scratch, path.join(__dirname, 'MdsServiceHarness.java')], {timeout:30000});
      execFileSync('java', ['-cp', [scratch, nativeJar].join(path.delimiter), 'org.minima.system.mds.runnable.MdsServiceHarness', service], {timeout:30000});
    } finally { fs.rmSync(scratch, {recursive:true, force:true}); }
  });

test('startup never overwrites a script on an ambiguous listing or an ambiguous single-row lookup', async () => {
  for (const listing of [{status:false, error:'unavailable'}, {status:true, response:[]}]) {
    const n = node({trackingList:listing, lookup:() => ({status:false, error:'unavailable'})});
    const h = await context(n, [POOLS[0]], 0);
    try {
      h.c.retrackOwn();
      assert.equal(n.count(/^newscript /), 0);
      assert.equal(n.count(/^scripts address:/), listing.status ? 1 : 0);
    } finally { h.close(); }
  }
});

test('a late signature reply after the sign watchdog fires cannot sign again or post', async () => {
  const n = node({holdSign:true}), h = await context(n, [POOLS[0]], 0);
  try {
    h.c.maybeRefreshSvc(); await wait(() => n.held.length === 1);
    h.c.forceReleaseActiveSignSvc();
    n.hold.txnsign = false; n.held.shift()();
    assert.equal(n.count(/^txnsign /), 1); assert.equal(n.count(/^txnpost /), 0);
    assert.equal(n.count(/^txndelete /), 1);
    await invoke(h.sql, 'DELETE FROM pp_coinlocks');
    h.c.lastRefreshTs = 0; h.c.maybeRefreshSvc(); assert.equal(n.count(/^txnpost /), 1);
  } finally { h.close(); }
});
