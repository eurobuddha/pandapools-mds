## 0.6.55

- Background upkeep refreshes one confirmed own pool per sweep and funds its beacon with the smallest available sufficient MINIMA coin. Both reserves return to their existing pool.
- A refresh reads the covenant registration before writing. Draft assembly shares one public key-mode probe for its transaction. Permission and wallet lock are checked on every write, with fresh key-mode checks for signing and posting.
- Headless MDS starts through its native Java bridge and gives one notice per held pool, including when its reserves are outside the local view.

## 0.6.54

- The claims sweep releases a claim (never posted) only after TWO CONSECUTIVE "unspent + not in mempool" reads at least one block apart (plus the 10-minute floor): the miner drops a coin from its mining list a moment before the txn reaches the mempool, and a node restart empties the local mempool, so one read could free an input of a transaction that was in fact broadcast. An absent or unreadable read breaks the streak. The pass reads the chain tip itself (`block`).
- Claim rows were never deleted and every one was re-queried every block: a row whose coin has been absent (spent, or gone from the tree) for 30 consecutive sweeps or over 24 h is now dropped (logged, never reported as "not posted"; `PoolInputClaims.check` still refuses a coin the node does not answer). A re-entrancy guard (`SWEEPING`) stops a slow pass overlapping the next block's.
- `ActivityChain.settleUnknown` marks a post "not posted" only when its inputs are no longer claimed AND one of them still reads unspent; a dropped claim (coin spent) leaves it unknown until the transaction shows in history.
- New `tests/claims-sweep.test.cjs` and a dropped-claim case in `tests/unknown-outcome.test.cjs` (fail on 0.6.53); the sweep cases in `backup-and-claims` / `uncertain-post` now answer `block` like the node.

## 0.6.53

- A post the node did not answer ("posted, outcome unknown") is recorded in Activity as **Outcome unknown** with every input coin id it claimed, in full (new `pp_activity.inputs` column, added on upgrade) — no longer as Failed with no id, which could never show that it went through and invited a retry that double-trades. `PoolMgr`'s finalize hands the page `{unknown, txid, inputs}` with the failure (through the sign gate and the close retry wrapper); every kind records through `Store.actRecordFail` (swap, create, add, migrate, close). A refusal is still a plain failure.
- `ActivityChain.settleUnknown` settles it from the chain, on every block in the page: **posted** when a stored transaction (wallet or public pool history) spends ALL its claimed inputs — the row becomes an ordinary receipt with that transaction id, confirmations follow — or **not posted** when none of its inputs is claimed any more (the sweep freed them). History rows now keep each coin's id so the match is exact.
- While an unknown post of a kind is unsettled (or the table cannot be read) the page keeps that action off with a plain note ("Your last swap may have gone through … stays off until the chain settles it"); the swap button is disabled. Activity cards of an unknown post list the claimed inputs in full.
- The headless service's outcome-unknown log line names every claimed input in full, and the claims sweep logs "not posted" with the transaction handle and the full coin id when it frees one.
- New `tests/unknown-outcome.test.cjs` (fails on 0.6.52).

## 0.6.52

- A covenant script is no longer "escaped" into `runscript`/`newscript script:"…"`. The node's parameter reader (CommandRunner.splitStringJSON / splitterQuotedPattern) honours no backslash escape: a quoted value ends at the FIRST `"` and keeps the backslash, so an escaped `"` still closed the value, the text after it became parameters of its own (the last duplicate `script:` wins) and the script arrived mangled. `Covenant.scriptArg` and the service's `scriptArg` now REFUSE (null) any script holding `"`, `\`, `;` or a control character; every call site goes through `scriptCmd`, which sends nothing, logs a SECURITY line and answers the caller like a node refusal (book scan, address derivation, every newscript, the service's re-track / foreign demotion / scan / refresh), and the reserve restore refuses before any command. No legitimate covenant holds either character (its literals are poolParams-strict hex/decimal).
- New `tests/script-quote.test.cjs`: 300 covenants built from valid pool parameters pass the check and the node reads each back whole; hostile scripts are refused in both builders and nothing reaches the node. `tests/node-standin.cjs` gains `params()`, the node's own quoted-value reader (ends at the first `"`). Fails on 0.6.51.

## 0.6.51

- RULE 1 (review): the service's token-label fallback went through a helper named `short()`. Since 0.6.39 it already returned the whole id, but a helper of that name is one edit away from cutting identifiers again; it is gone and the fallback is the full token id itself. New case in `tests/rule1-ids.test.cjs` (fails on 0.6.50, which still had the helper).

## 0.6.50

- A `txnpost` the node did not answer may have been broadcast. Host shims now answer a timeout or reset after sending with `{status:false, pending:true, error:"the node did not answer txnpost…"}`; the engine honours it as the input-claims rule says (an uncertain post stays held): the inputs stay claimed, the page says "<Swap|Create|Add|Migrate|Close> posted, outcome unknown: check Activity before retrying" (amber, not "failed: post rejected"), the service logs the same line, and nothing retries the spend. Chain reads settle it on later blocks: `PoolInputClaims.sweepUnposted` frees a claim whose coin is still unspent and out of the mempool after 10 minutes (never broadcast); a spent coin stays held. A refusal (status:false, not pending) still frees the inputs at once, as before.
- `PoolInputClaims.load` reads the claims table as the truth for the ids it is asked about, so a claim the service released (separate context on MDS) no longer stays held in the page's memory until a reload.
- New `tests/uncertain-post.test.cjs` (a stand-in node whose txnpost times out; page path, service bundle path, refusal, spent coin, two contexts): fails on 0.6.49.

## 0.6.49

- The headless MDS service ended every scan in a ReferenceError: `done()` named `PoolMgr`, and the stranding watch `PoolMgr` and `Store`, none of which the service bundle holds (build.sh concatenates runtime-guard, decimal, covenant, curve, reserve-recovery, input-claims and service only). The keep-fresh pass died inside its own-pool read, so on MDS no own pool's reserves were ever recreated by the service (since 0.6.26). Both names are now checked before use: the collect sweep and the stranding notice run where the host loads the whole engine (desktop), and are skipped in the MDS bundle. New `tests/service-bundle.test.cjs` builds the bundle from build.sh's own file list and runs a scan with an own pool to its end (fails on 0.6.48 with "PoolMgr is not defined"); the injection test no longer hides the bug with a `PoolMgr: null` stub.
- Consequence to know: with the keep-fresh pass working again, the MDS service now recreates an own pool's aging reserves while the page is closed (as designed and as desktop and native already do).

## 0.6.48

- SECURITY (review of 0.6.46): `PoolRuntimeGuard.poolParams` now refuses an all-zero tokenid of any length (0.6.46 refused only the short "0x00"; the 64-zero form passed, though the comment said "never 0x00") and a KMIN at or above 2^64-1, the bound `ReserveRecovery.validRecipe` and `Covenant.sizeOk` already apply (compared as text, no number parsing). New cases in `tests/command-injection.test.cjs` (fail on 0.6.47).

## 0.6.47

- SECURITY (review of 0.6.46): the command wrapper's refusal is one pattern, `[;\x00-\x1f\x7f]` — ";" and every control character, TAB included. The node's parameter splitter breaks on any white space, so a tab inside a value (a stranger's state port "<hex>\taddress:<theirs>") added a parameter of the stranger's choosing; 0.6.46 refused only ";", CR, LF and NUL. `readOnly` uses the same check. New cases in `tests/command-injection.test.cjs` (fail on 0.6.46).

## 0.6.46

- SECURITY: a stranger's coin at the public PANDAPOOLS sentinel could make this node run commands of the stranger's choosing. The node splits EVERY command text on ";" (even inside quotes) and runs each piece; discovery (`book.js` and the headless `service.js`) read state ports 2-5 of any sentinel coin unchecked and pasted them into the covenant sent by `runscript` (and the re-announce's `txnstate`), so a port holding `;send …` ran a `send` with this MiniDapp's rights. Now:
  - every beacon (and tracked covenant) is validated where it is read, before any use: public key, payout address and tokenid exactly 0x + 64 hex (tokenid never 0x00), KMIN a plain positive decimal of at most 80 characters (`PoolRuntimeGuard.poolParams`); anything else is skipped;
  - the one command wrapper every `MDS.cmd` passes (`PoolRuntimeGuard.install`) refuses any command holding ";", CR, LF or NUL: nothing is sent, the caller gets `UNSAFE_COMMAND`, the node log gets a `SECURITY` line, the blocked listener is told.
- New `tests/command-injection.test.cjs` with `tests/node-standin.cjs`, a stand-in node that splits a command exactly as the real one (StringTokenizer on ";"): the poisoned beacons through the real book and service scans end with nothing sent (the old code ran the injected `send` from both).

## 0.6.45

- A pool swap was refused on every real node with "the node could not say which key signs one of the coins it would spend … Script with that address not found". The signing check (`ReserveRecovery.checkSignature`, since 0.6.23) recorded each input's address lower-cased and asked the node `scripts address:<lower-case>`; the node looks script rows up case-sensitively (stored upper-case), so it never found one. It now asks with the address exactly as the coin row carries it and still compares the reply ignoring case (as native `OwnerKeyRecovery` does). Reviewed every other lower-cased identifier that reaches a node command (coin ids in `coins coinid:` / `coinexport coinid:` / `txninput coinid:`, key lists, `keys action:list publickey:`): those commands parse hex into bytes and are case-insensitive; `txnsign publickey:` and `scripts address:` in `poolmgr.js` are case-sensitive but only ever receive the node's own form.
- The tests' stand-in node now answers `scripts address:` case-sensitively, in the form the coin rows carry, like the real node. New test in `tests/reserve-recovery.test.cjs` (fails on 0.6.44).

## 0.6.44

- Review of 0.6.43: re-checking the reserves of a recipe this node already holds (the card's button or the automatic pass) no longer pauses owner signing for it — a reserve check is not a wallet restore. A recipe new to this node still starts held. The manual "Confirm wallet signing state" now knows the chain tip too, so it works for a restored block-mode key. New test in `tests/reserve-recovery.test.cjs`.

## 0.6.43

- Pool upkeep is automatic (mirror of native Dexicon 0.2.95 / 0.3.61, PandaPools 0.10.19). A saved pool whose reserves this node cannot see recovers itself — once per session per pool, silently: re-track the covenant, verify and import both reserve coins (local node, then the archive), then keep-fresh recreates them young so every light node sees the pool again (`autoRecover` in `index.html`). The "Check for reserves" button stays for a manual re-run.
- A restored block-mode owner key (128^4 tree, `-blockaskeyuses`) is confirmed from the chain tip, no button: it signs leaf max(tip, uses+1), so once the tip has passed the recorded floor no leaf can repeat (`ReserveRecovery.counterSafe`; `confirmKey(opk, cb, chainBlock, blockModeOnly)`). Legacy 64^3 keys keep the owner's attestation. A confirmation never lowers the recorded floor (`Store.ownAcknowledge`).
- New test in `tests/reserve-recovery.test.cjs`.

## 0.6.42

- SECURITY (review 7 Nov, R2-4; mirror of native 0.9.86): a pool closed on another wallet no longer blocks every backup. The verified combined backup (`FullBackup.identity`) required EVERY saved recipe's owner key on this node, retired ones included, so after closing a pool on one wallet and moving to another no backup could ever be verified again, and creates/migrates that need a fresh backup were refused. Exported recipes now carry `retired` (`ReserveRecovery.entry`); a retired recipe whose owner key this wallet does not hold is skipped (its recipe still travels in the bundle). Live pools, and retired pools whose key IS here, keep every check.
- Native 0.9.85 (R2-1: the recovery exit vetoed by a migrated pool's quarantined retired sibling) does not apply: the MiniDapp has no exit ticket; its recovery signing gate (`ReserveRecovery.checkSignature` with `recovery`) classifies only the pool being recovered and never consults sibling recipes of the same owner key.
- New tests in `tests/backup-and-claims.test.cjs` and `tests/reserve-recovery.test.cjs`.

## 0.6.41

- SECURITY (review 7 Nov, R2-3; mirror of native 0.9.84 and 0.9.87): an uncertain post no longer holds its inputs forever. `pp_posted_inputs` had no release path for a post whose reply never came (lost HTTP reply, page closed mid-post), so a quiet pool could never be refreshed, closed or migrated from the app again. `PoolInputClaims.sweepUnposted` runs on every NEWBLOCK in the background service: a claim seen held for at least 10 minutes whose coin the node still reports unspent and NOT in the mempool was provably never posted and is released; spent, in-mempool or unreadable claims stay held. The function is copied unchanged from pandadex-mds 0.4.23 (same shared module); native gates the release on the user confirming its interrupted-write pause, which this MiniDapp does not have, so it uses the same two-phase timed sweep as PandaDEX. An open page keeps its own in-memory hold until it is reopened.
- Native 0.9.87 (also cover a host's resting-order claims in the shared store) is covered by construction: the sweep reads the whole `pp_posted_inputs` table, and MiniDapp SQL is per-dapp, so there is no other host's store to load.
- New test in `tests/backup-and-claims.test.cjs`.

## 0.6.40

- SECURITY (review 7 Nov, D-1; mirror of native 0.9.83): my own posts move the saved reserve hints. A refresh, deposit, migrate or create recreates a pool's reserves; the txnpost reply's outputs carry the new coin ids, and `ReserveRecovery.rememberPosted` now records them in `pp_ownpools.lastcoinm/lastcoint` (page `PoolMgr.finalize` and the service's keep-fresh `checkPostSvc`). Before, the hints still named the spent coins after the owner's next keep-fresh, so dust coins at the pool address (more than the 512-coin bounded read) made the reserves unfindable. Hints remain an accelerator: every read still checks the coins it gets.
- Native 0.9.83's other half (R2-2: an old recovery record routed every later collection into a refusing path) does not apply here: `PoolMgr.forwardOwnerFunds` never consults the rescue journal; only `PoolRescue.resume` passes `recovery`, and the background collect sweep and "Collect to wallet" never do.
- New test in `tests/reserve-recovery.test.cjs`.

## 0.6.39

- RULE 1: identifiers are shown whole. `PP.shorten` (txpowids in status lines and activity, pool addresses, token ids) cut to 8…6, `PP.tokenLabel` and the service's label fallback named an unnamed token by its first 8 hex + …, and the Pools card cut the pool address to 18 characters. All now return the whole value; card titles wrap. New `tests/rule1-ids.test.cjs`.

## 0.6.38

- Release of 0.6.37: the page header now shows the same version as `dapp.conf` (0.6.37's label still read 0.6.36, so its zip was never built).

## 0.6.37

- A pool transaction the node refused (`txnpost` answered `status:false`, nothing broadcast) no longer keeps its input coins excluded forever. `PoolInputClaims.release` frees the claims of that one transaction handle only; unanswered, pending and uncertain posts stay held. Same shared module as PandaDEX MiniDapp 0.4.22; native parity PandaPools Android 0.9.76.

## 0.6.32

- Complete block-mode capacity checks at the actual signing boundary and recovery confirmation. Preserve legacy exhaustion, counter floors and quarantine.
- Clarify that pool seed recovery requires the original key mode.

# Changelog

All notable changes to the PandaPools MiniDapp. Newest first. Each release is tagged and its `.mds.zip` is attached to the corresponding [GitHub Release](../../releases).

Versions `0.1.8` → `0.6.0` are a six-stage upgrade that brought the MiniDapp to **full feature parity with the native Android app (0.9.9)**. Every stage went through an implement → adversarial code-review → fix → re-review loop before release.

---

## [0.6.31] — Document the capacity edge cases (mirrors native 0.9.63)
- Comments only, no behaviour change: the 128^4 capacity clamp (for the never-released 192×4 interim tree shape) and why a corrupt legacy counter above 262,144 reads KEY_EXHAUSTED rather than NODE_UNREADABLE (both fail closed).


## [0.6.30] — Version-string sync
- Identical code to 0.6.29. The 0.6.29 commit shipped without `PANDAPOOLS_VERSION` in `index.html` updated, which `build.sh`'s drift guard rightly refuses; this release carries the sync. 0.6.29 was never published — 0.6.30 is the artifact that ships the block-as-key-uses capacity fix.


## [0.6.29] — Judge key exhaustion by the key's own capacity (block-as-key-uses support)
- Mirrors native 0.9.62. Upstream minima-core 1.1.2.31 introduces `-blockaskeyuses`: new keys are 128×4 Winternitz trees (268,435,456 one-time signatures) and `uses` tracks the chain-tip block number (~2.34M on mainnet). Every guard here compared `uses` to the legacy 262,144, so on a block-mode node (upstream's 1.7 Android app, our MinimaBlock app) a healthy key read as exhausted/unreadable and **all signing stopped**.
- `classifySigning` now judges exhaustion against the key row's own `size^depth` (`capacityOfRow`, legacy 262,144 fallback); parse/sanity bounds in `validRecipe`, `entry`, `backup`, `PoolMgr.readKeyUses` and `Store` widen to the 128×4 maximum. Regression floor and quarantine semantics unchanged.
- NOTE: a legacy pool's owner key cannot be re-derived from seed on a block-mode node (different tree shape ⇒ different public key). Close or migrate legacy pools from a legacy-mode node.
- Tests: 29 pass in `tests/reserve-recovery.test.cjs` (new block-mode classify cases), 18 in `tests/activity-chain.test.cjs`.


## [0.6.28] — Say what recovery actually needs, instead of overstating it
- Mirrors native 0.9.61. The recovery notice said *"a seed or recipe alone is insufficient"*, which reads as though seed **plus** recipe were also insufficient. It is not — that is the route used to recover a stranded pool on 2026-09-14, with no wallet backup for it.
- It now names the two working routes: a current MinimaCore wallet backup (restores the owner key *and* its signature counter, so recovery just works), **or** the pool recipe plus your seed phrase (the recipe records which key the pool uses and what it had spent; recovery then ends with one node command that sets the counter). A seed phrase **alone** is still not enough, and that is now the part stated plainly.
- Wording only — no behaviour change. 30 tests pass.

## [0.6.27] — Guard the stranding notification for hosts without one
- `strandWatchSvc` called `MDS.notify` unguarded. This engine also runs inside minimaCore Desktop, whose MDS shim is a small subset (`cmd`/`sql`/`log`/`init`/`net`) and has no `notify` — the call would have thrown inside the keep-fresh pass and taken refresh, stranding detection and the collect sweep down with it on every Desktop tick. It now falls back to `MDS.log`. Found by running the Desktop suite, not by reading the code.

## [0.6.26] — Catch up to native: the stranding fix, the collect queue, and a gate that names the problem
- **The forward that stranded real funds is fixed here too (native 0.9.57).** `collectAfterClose` gave up after 8 tries 20 s apart, only while the tab was open — against coins that are not spendable until ~150 s after the close confirms — and it treated a forward that POSTED as the job being done. One forward moves only the coins it could see; on 2026-09-14 that was the MINIMA leg, and 2934.95626348 MxUSD was left behind. Payout addresses now go into a durable `pp_pendingcollect` queue **before** any forward is attempted, swept by the background service until the address reads **empty**. `PoolMgr.collectDecide` takes `(remaining, canSign)` and **no input describing a forward's outcome**, so the old assumption is no longer expressible. No attempt cap: giving up is what caused the incident.
- **Funds that cannot be moved are said out loud.** If coins are present and this wallet cannot sign for the address — what a seed-only restore produces — MY LP shows it, names the address in full, and explains that a complete wallet backup is required. Previously silent.
- **Stranding warnings (native 0.9.56).** Three levels derived from existing constants — notice past keep-fresh + 300, warning past the 1500-block discovery depth, urgent 50 blocks before the ~1700 cascade edge — posted through `MDS.notify` from the background service, because the users who need the warning are the ones whose app is not open. Escalation is immediate, an unchanged level waits a day, improvement never nags, and an unknown age is never escalated. A quarantined pool is told to **Withdraw**, not Re-publish: keep-fresh refuses to sign for it, so Re-publish cannot work. The keep-fresh pass now evaluates quarantined pools for stranding instead of skipping them — they are the ones that cannot self-heal.
- `Covenant.SENTINEL_SCAN_DEPTH` is now a real constant rather than `depth:1500` repeated inline; without it the warning thresholds silently evaluated against `undefined` and never fired.
- **The signing gate names which problem it is (native 0.9.49).** Six reasons — key absent, node unreadable, key exhausted, counter regressed, confirmation unsaved, signing quarantined — each with its own wording and the real numbers. The old single message said "paused **or** could not be verified", merging two cases that need opposite advice: a quarantined key wants a wallet restore; an unreadable reply wants the user to change nothing at all.
- **A backup is proven usable before it is handed over (native 0.9.51).** A MiniDapp cannot see the file the browser saves, so it verifies the JSON it produced — which still catches a backup that does not cover every pool you own, the failure you would otherwise discover during a real recovery. The dialog says what was and was not checked.
- 30 tests pass.

## [0.6.25] — Revert a signing-guard weakening that 0.6.24 introduced
- **0.6.24 cleared the owner-key signing hold for any pool this node rediscovers on chain. That was wrong and this reverts it.** `mine(p)` proves this wallet HOLDS the key, not that it holds the NEWEST COUNTER — and at the backfill those are indistinguishable. A seed restore re-creates `$OPK` at `uses = 0`, so clearing the hold let keep-fresh sign **unattended** at leaves the previous device had already spent. Reusing a Winternitz leaf leaks that leaf's key. Erring high costs one card; erring low costs the pool.
- The backfill still records the recipe — always the valuable half — it just no longer speaks for the counter.
- `setRetired` now checks `recoveryReady` like every sibling, and **reads back** instead of trusting an `UPDATE` that matched zero rows (which still reports `status:true`), so a missing recipe no longer reports success.
- The automatic un-retire marks an address done only once the write **succeeds**. The flag is once-per-session, so latching it beforehand meant one transient failure left a live pool hidden for the whole session with no retry.
- The deleted burn path's rationale is rewritten. It still explained how to burn leaves to advance a counter, directly above the note saying never to do that — a future reader following the first paragraph would have rebuilt the footgun. The dead `KEYUSE_REFRESH_BLOCKS` went with it.
- 25 tests pass.

## [0.6.24] — Stop alarming people about nothing
- Mirrors native 0.9.58/0.9.59. A user with two healthy pools saw **four** amber cards: two "Owner signing paused" keyed by owner key, two "Saved pool · reserves unavailable" keyed by covenant address. Both rendered as a bare `0x…` with no label, and two identifier types that look identical is how one pool becomes two problems. There is now **one card per pool**, naming both identifiers as `Pool:` and `Owner key:`.
- **Closed and migrated pools no longer haunt the list.** Close and migrate left their old recipe behind forever ("the OLD recipe is KEPT (harmless no-op)"), which stopped being harmless once unresolved recipes started rendering a card. Recipes are now **retired — hidden, never deleted**: `ownAll` still returns them so backups and key classification still see them, and the backfill un-retires one automatically if a scan finds the pool live again. A "Show closed pools" card lists them with a **Bring back** action.
- **Rediscovering your own pool no longer quarantines it.** The backfill recorded a scanner-built pool with unknown provenance, so `ownRecord`'s "unknown ⇒ hold" rule — written for restored files — held a pool the owner created themselves.
- **No cards at all until ownership is known.** `MY_KEYS` loads asynchronously and the view repaints from cache first, so an early render had `mine(p)` false for everything and alarmed about healthy pools.
- **The leaf-burning path is deleted** (`restoreTarget` / `advanceKeyUses` / `burnTo` in `poolmgr.js`). It signed junk data with `sign publickey:` to push a Winternitz counter to a guessed target. Advancing a counter cannot undo signatures made elsewhere, and guessing the target is the leak. Native removed it in 0.9.48; it was unexported and uncalled here, so this removes a latent footgun.
- 25 tests pass, including three that pin the merged card, the ownership gate, and that retiring keeps every field needed to reclaim the pool.

## [0.6.23] — Durable pool recovery and verified signing state
- Keep unresolved owned pools visible with their full covenant address and a reserve-recovery action. Validate current local reserves, receiving-node coin proofs, and fresh MegaMMR proofs; failed imports never count as recovered.
- Preserve recipes, observed key-use floors and reserve-ID hints. Backups re-read live coins and discard proofs if reserves move during export. Proofs expire; recovery requires current complete wallet signing state and available chain proofs.
- Quarantine restored and legacy recipes until explicit current-wallet confirmation. Never regenerate owner keys or estimate/burn historic key use during restore. Verify actual signing keys immediately before owner and automatic signatures.
- Refresh using the oldest verified reserve leg and the covenant funding floor. Prevent tracking cleanup from undoing a concurrent restore.

## [0.6.22] — Verified activity, receipt recovery and public pool history
- Mirror Android activity fixes: real node confirmation counts, exact immutable transaction matching, cryptographic legacy receipt recovery, chronological receipt/history display and transaction timestamps in UTC.
- Preserve all existing receipts, including old failures; add Show more. Stop inferred reserve-snapshot transaction claims and label preserved observations accurately.
- Fetch actual public pool transactions separately from wallet accounting. Show read/lookup failures and keep incomplete history repair pending.
- 18 regression tests pass against both engines; shared-file parity, frontend checks and H2/SQLite validation pass. See [review](REVIEW-0.6.22.md).

## [0.6.21] — Withdraw/Add/Migrate re-read the live pool coin (fixes "the pool moved")
- **Fixed** Close/Withdraw (and Add, Migrate) failing with *"an input coin was already spent (the pool moved) — nothing was posted"* on an active pool (parity with native **0.9.36 / 0.9.40**). The MiniDapp spent the pool's coin ids cached at the last registry scan; any counterparty swap — or its own keep-fresh, which recreates the reserve coins ~every 900 blocks — spends and recreates those coins, so the cached id is a spent coin and the tx dies at `txncheck` (`mmrproofs=false`).
- **Added** `readLiveReserves(p, done)` + a `withFreshCoins` prelude that re-reads the LIVE covenant coin (fresh `coinidM/coinidT` + reserve amounts) immediately before building close/add/migrate. Covenant params (`opk/oadr/tok/kmin/address`) are invariant across coin moves and left untouched. Close auto-retries **once** if the pool moves between the read and the post. Add re-derives the balanced token side from the live ratio so a swap in the dialog window can't push the deposit off-ratio.

## [0.6.20] — Pool calculator: what happens to your pool when the price moves
- **Added** a what-if **pool calculator** (parity with native **0.9.30**): My LP → "Pool calculator", or "What if the price moves? ›" on any of your pool cards, which opens it seeded with that pool's live reserves. Enter a starting pool, then move the MINIMA price — type it, drag the log slider (÷10,000 … ×10,000) or tap a ÷100 … ×100 chip — and see the MINIMA and token in the pool, their ratio, the pool's value versus simply holding, the price move from entry, and the pool's point on its constant-product curve. Display only: nothing here touches the node or the chain.
- **Fees as a variable**: the swap fee rate (0.5 % by default — the covenant's) and the volume traded through the pool give the fees kept, K with fees (the "fee growth" figure), the reserves and value with fees folded in, and the volume needed to break even with holding at that price. Fees are valued at the current price, so pool value with fees = fee-free value + fees kept (√K′ = √K + fees ÷ 2√P); the dialog says so.
- New `calc.js` (`PoolCalc`: maths + curve drawing + the form itself; plain JS numbers — display only, the fund maths stays on Decimal in `curve.js`), byte-mirrored to Desktop `renderer/poolcalc.js`. Ships in the zip (`build.sh`).

## [0.6.19] — a swap no longer adopts the pool into your wallet balance
- **Fixed** the one-swap-pollutes-forever trap (parity with native **0.9.27**). Every swap ran `newscript trackall:true` on every routed pool — only so `txnbasics` could attach the covenant's ScriptProof — making the pool address permanently *relevant*, so a stranger's reserves counted into the swapper's `confirmed` balance forever. Nothing ever untracked it.
- **Swap path now registers foreign pools with `trackall:false`** (`ensureTrackedForSwap` in `poolmgr.js`): txnbasics reads the script table regardless of the track flag, so swaps build and post exactly as before, but the pool's coins never become relevant. A row already on the node — any track value — is left untouched, because `newscript` REPLACES an existing row and re-registering would downgrade an LP's own `trackall:true`. Owner flows (create/deposit/close/refresh/migrate/restore) still assert `trackall:true` — your own reserves are your capital.
- **Added a launch hygiene sweep** (`cleanForeign` in `service.js`, after `retrackOwn`): demotes every tracked covenant whose owner key is provably not this wallet's (`keys` + `pp_ownpools`; unreadable/empty reads → zero writes) back to `trackall:false` using the row's **verbatim** script, then `cointrack enable:false` on its lingering relevant coins. Full effect after the next node restart — core keeps a demoted address in its in-memory relevance cache until then, which is why the sweep re-runs every launch.
- **Fixed** the `retrackOwn` gate to check the row's **track flag**, not mere existence — a swap's `track:false` row must not block re-upgrading an own pool to `trackall:true`.
- Swapped pools stay visible and swappable while their owner keeps them fresh (the `track:false` script row still feeds Source-1 discovery); only the wallet-balance pollution is gone.
- Hardened after independent adversarial review: only the node's AFFIRMATIVE "not found" reply triggers the swap-path registration — an ambiguous failure writes nothing (`newscript` REPLACES rows, so a blind write could downgrade an LP's own row and fail-open); the sweep re-reads `pp_ownpools` immediately before writing so a Restore landing mid-sweep is never demoted; on a read-restricted install a pending-approval demote reply ABORTS the demote loop (no prompt storm, no stale pending downgrades); the coin pass runs one bounded `coins relevant:true address:` query per foreign address (the unbounded form can die at the 256K reply cap on exactly the polluted nodes this targets); `pp_ownpools` reads accept both column-name cases. Byte-mirrored with the desktop copy; verified by 33 mock-node sim assertions of this exact JS.

## [0.6.18] — stop the runaway owner-key hunt (bounded, remembered, provable)
- **Fixed** the owner-key hunt minting keys without limit (parity with native **0.9.24**). A backup restored from a different seed carries an `$OPK` this node can never derive, and every Withdraw/Migrate/Collect/restore re-burned up to 256 permanent wallet keys hunting it — there is no key-delete command. One foreign recipe also poisoned every Collect.
- **Added** a persistent **hunt ledger** (`pp_kv` "opkhunt"): a lifetime cap of 256 mints per (seed-fingerprint, owner key), charged per REAL mint only — a failed `newaddress` (read-restricted dapp, locked vault) never charges — and persisted per mint so interrupted hunts resume with only their remainder. Re-seeding re-opens the budget deliberately.
- **Added** `kidx` — the owner key's derivation index (`pp_kv` "opkidx", backup **format v3**) — captured free from `newaddress`'s `total` at create, stamped at backup, remembered on restore. Hunts become exact, and a wallet already past the index proves a foreign seed with **zero** mints. Values are hard-coerced (a malformed backup's `"kidx": null` must never brand a legitimate key foreign).
- Unreachable keys are **reported, never retried**: Withdraw/Migrate abort with "this pool's owner key belongs to a different seed", Collect proceeds and says how many pools were skipped, restore counts them in the status line.
- Hunts are **serialised**; hunt state loads via a single-flight, max-wins merge that only trusts confirmed reads (a transient SQL failure can't clobber the persisted ledger); a hard per-run mint backstop caps any single hunt at the deepest legitimate exact target.
- The rules are byte-mirrored with the desktop copy; the native `HuntBudget` JVM suite (21 tests) is the spec, plus 28 end-to-end mock-node simulations of this exact JS (foreign 256-then-0, interrupted resume, locked vault, failed reads, malformed kidx, store races).

## [0.6.17] — conservative history paging under the MDS reply cap

- **Fixed** a stale assumption in `history.js` that MDS history backfill could safely start at `max:64`. The local Minima production reference documents the same 256 KB reply-cap class for MDS command replies, and an oversized page can be returned as empty/failed data. The MiniDapp now starts at `max:4` — the earlier measured safe page size — and keeps the adaptive halve/retry/max:1 skip logic.
- **Fixed** the README/changelog wording that claimed `MDSCommandHandler` had no relevant size cap.

## [0.6.16] — token-metadata network hardening parity

- **Fixed** a native-parity security gap in the Wallet token icon path. Web-validation URLs were already blocked from loopback/LAN targets, but token icon URLs could still be passed directly to `<img src>`. The MiniDapp now rejects loopback, private, link-local, `.local`, and `.internal` HTTP(S) icon URLs before rendering them, matching the native `ImageLoader.isBlockedHost` intent and falling back to the deterministic identicon.

## [0.6.15] — documentation/header parity polish for the native 0.9.23 line

- **Fixed** stale MiniDapp metadata and documentation left over from the 0.6.0 parity milestone. The app is now documented as tracking native PandaPools **0.9.23**, not stopping at native 0.9.9.
- **Fixed** the static header fallback version in `index.html` so a slow or failed init does not briefly show `v0.6.0`.
- **Fixed** the README's obsolete "known limitation" claiming My Activity still used a bounded live history window. Since 0.6.10 it uses the permanent `pp_history` mirror and the per-pool statement reads that same mirror.
- **Fixed** stale discovery documentation/comments that still described removed track-on-discovery. The docs now match the native 0.9.14+ model: owned contracts are re-tracked, other creators' pools come from the bounded registry window and re-announce mesh.

## [0.6.14] — finish native 0.9.23 parity: MiniDapp-wide signing, shared coin locks, spendable coin tags

- **Added** the native 0.9.22 serial signing gate to the MiniDapp transaction path: only one build → sign → check → post chain is allowed to run at once. Because MDS runs the page and background service in separate JavaScript contexts, the lock is SQL-backed (`pp_signlock`) with a heartbeat so it is genuinely MiniDapp-wide.
- **Added** SQL-backed `pp_coinlocks`, the MDS equivalent of native `CoinLock`. Because the MDS page and background service run in separate JavaScript contexts, the reservation has to be shared through the MiniDapp database, not a local variable. UI swaps/LP actions and headless keep-fresh/re-announce now avoid selecting the same wallet funding coin.
- **Fixed** headless keep-fresh/re-announce funding to exclude both the pool covenant address and `$OADR`, matching native 0.9.22's owner-key self-signing guard.
- **Fixed** the Wallet coin detail list to mark each coin as `spendable` or `locked` from the node's own `sendable:true` set, matching native 0.9.21. Pool/beacon tags remain as the explanation layer.

## [0.6.11] — carry the owner key's signature count through backup and restore

- **Fixed** the last key-reuse path (parity with native 0.9.23). A pool's owner key is minted with `newaddress`, so a seed-only re-sync doesn't bring it back — only the 64 defaults are rebuilt. `ensureOwnerKeys` re-mints it correctly, but the node inserts **every** new key at `uses = 0`, so the next owner action re-signed leaves the pre-restore node had already spent. Signing one Winternitz leaf twice leaks its private key.
- **Added** `opkuses` + `atblock` to the backup (**format v2**): the owner key's real signature count and the height it was read at. On restore the target is `count + elapsed blocks ÷ 900 + slack` — every term measured or derived.
- Advanced by burning leaves (`sign` increments and persists `uses`), since no command sets a counter and the private key can't be fetched. **Works on any node** — no forked build, no new command.
- A pre-v2 backup, or a key the advance can't reach, is reported — never silently resumed at leaf 0.
- The arithmetic is verified case-by-case against the native Java implementation.

## [0.6.10] — persistent paged history (#67) + the per-pool statement

- **Added** `pp_history`: a permanent, txpowid-keyed mirror of the node's `history relevant:true`, the MiniDapp counterpart of the native app's `HistoryDb`. It accumulates and is never pruned — the node retains only a window, so once a transaction ages out of `history` this is the only remaining record of it. Closes deferred **#67**.
- **Fixed** the Activity tab's one-shot `history max:4`, which showed about four transactions and could back nothing. It now reads the mirror, which `history.js` fills in the background with adaptive paging (backfill once, then incremental until it meets a transaction it already holds).
- **Uses adaptive history paging.** The default page starts at `max:4`, then halves on failed pages and skips at `max:1` only if a single oversized txpow would otherwise stall the sync. Hosts that know their transport can safely carry larger replies may override via `MDS.historyPageMax`.
- **Added** the **per-pool statement** (My LP → Export statement): what you put in, your own trades, what is in the pool now, and the profit — as CSV, downloadable or copyable. Ported from native 0.9.19/0.9.20 and verified to reproduce its figures exactly.
- A routed swap is **split across the pools it actually touched**, measured as `Σ(outputs at pool) − Σ(inputs at pool)`, with the split checked against the wallet's own movement; a row that doesn't tie is flagged and excluded rather than mis-booked.
- Two labelled profit figures — **pool profit (vs holding)** (fees minus impermanent loss) and **change in market value** (which includes MINIMA's own price move). Nothing is estimated: where a value can't be obtained the file says so.

## [0.6.9] — Wallet: the full balance breakdown + a coin list (parity with native 0.9.20)

- **Fixed** the Wallet hiding the numbers that explain itself. `Locked (in pools)` and `Pending` were rendered only when non-zero and `confirmed` was never shown at all — so a node with everything committed to a pool read `Sendable 0` with nothing accounting for the rest. Every figure now shows unconditionally, zeros included, on one line: `confirmed X · locked ≈ Y · unconfirmed Z · N coins · updated Ns ago · tap for coins`.
- `locked` is still `confirmed − sendable` (`sendable` counts only simple-address coins; `confirmed` includes contract-locked ones — here, your pool reserves), now carrying `≈` because it is derived, not node-supplied. Full precision via `PP.tidy`, so the Wallet and My LP agree about the same coins.
- **Added** a **coin list** — tap any token card. Every coin the node holds for it, largest first, with its **full** coinid: no cap and no truncation, because an elided id can't be looked up. Tagged `(pool)` for covenant reserves (via the existing `Store.knownAddrsGet`) and `(beacon)` for registry dust at the sentinel, so the gap between confirmed and sendable is named rather than merely stated. Selectable, with a *copy all coins* action.
- The coin query is bounded and omits `simplestate`; on the node's over-256KB stub it retries sendable-only and **says the list is partial** rather than quietly showing a subset.
- Token amounts were already read correctly here (`tokenamount` for tokens, `amount` for `0x00`) — the native app's misread had no counterpart to fix.

## [0.6.8] — Pools tab: Individual | Combined view toggle

- **Added** a toggle on the Pools tab: keep the per-pool list (**Individual**) or fold every pool of a token into **one collective-pool card** (**Combined**) — summed reserves + aggregate spot price + pool count + tradeable depth.
- Display-only: reuses the router's own aggregation (`Router.byToken` + `Curve.totalMinima`/`aggregatePrice` + `Router.aggregateDepth`) — no new pool math, no covenant/txn change, engine files byte-identical.
- Senior code-review: ship — numbers exact (`totalToken = totalMinima × aggregatePrice`), XSS-safe, counts consistent (discovery is funded-only). Released 3-way with native **0.9.17** + desktop **0.16.2**.

## [0.6.7] — owner-key self-heal before Withdraw / Migrate / Close

- **Fixed** a restore-then-manage fund scare: `$OPK` is a `newaddress` key (index ≥ 64) that a seed-only restore re-derives **asynchronously**, so acting before it finished could sign against a key the node didn't yet hold (`Public Key not found`). Close/Migrate/Collect now regenerate the owner key (a no-op when already held) **before** signing.
- Glue/call-site only — `poolmgr.js` untouched, byte-identical to native/desktop. Parity with native **0.9.16** + desktop **0.8.3**.

## [0.6.6] — discovery reliability tuning (parity with native 0.9.15)

- **Fixed** a beacon-lapse **flicker** where a pool aged out of the tight sentinel window and vanished from non-owner nodes until the mesh re-announced it. Widened `SENTINEL_SCAN_DEPTH` **400 → 1500** (≈ a pool's whole ~20 h life).
- **Added** proactive re-announce (`REANNOUNCE_DEPTH/BLOCKS = 1000`) — re-post a beacon *before* it leaves the discovery window. **Hard invariant:** discovery_depth > reannounce_depth + confirm-lag (1500 vs 1000).
- **Changed** keep-fresh `REFRESH_BLOCKS` **1200 → 900** so reserves sit inside even a freshly-resynced node's short unpruned window.

## [0.6.5] — honest create-confirmation + copyable txpowid

- **Changed** a create shows **"Confirming…"** until its pool's covenant address actually holds **both** reserve legs on-chain (the durable signal), then latches **Confirmed**; a mined-then-reorged create is marked "Not confirmed — coins returned" instead of a misleading success.
- **Added** a copyable txpowid on post; keep-fresh now reads `pp_ownpools` + per-covenant coins instead of a full sentinel scan.

## [0.6.4] — bound the overflow-risk queries (parity with native 0.9.14)

- **Fixed** the unbounded node queries that let discovery/history degrade to empty on a busy node: both sentinel scans → `depth:400`, `history max:50 → max:4` (~160 KB, under the cap), and **track-on-discovery removed** so the `scripts` reply can't grow.
- Dropped the useless sentinel `coinnotify add` (+ one-time `remove`). Fund path (`poolmgr.js`) untouched.

## [0.6.3] — keep pools fresh in the cascade (parity with native 0.9.12)

- **Added** owner keep-fresh: every ~900 blocks (before the ~1700-block cascade edge) the owner recreates its pool's two reserve coins **in place** (grow-in-place, same amounts + fresh beacon, owner-signed = `deposit(0)`) → young coinids → back in the cascade so light nodes keep seeing + trading them.
- Decentralized (no server, no `megammr`); zero burn; covenant `GETOUTAMT GTE @AMOUNT` fail-closed. Wired as the service's sole feed authority.

## [0.6.2] — foolproof anchored MINIMA/USDT-only pool creation (native parity)

- **Changed** create to the native app's price-anchored, **USDT-only** flow: fresh MEXC MINIMA/USDT mid → live-USDT-pool spot → manual; enter-USDT-only (MINIMA derived = usdt ÷ price); manual free-ratio only for the first pool — prevents opening a mispriced pool.

## [0.6.1] — gossip discovery + withdraw-to-default + owner-key recovery (native parity)

- **Added** two-source discovery (own tracked pool contracts, GTC + never-pruned, merged with fresh sentinel beacons), a `parseok` gate so a non-compiling covenant can't masquerade as a live pool, and track-on-discovery.
- **Added** owner-key recovery on restore and withdraw-to-default-address, matching the native app's recovery model.

## [0.6.0] — Stage 5: parity complete (polish + final integration review)

Feature parity with the native app is complete: 5 tabs, trust-nothing discovery, all four lifecycle transactions, scoped My Activity + full-lifecycle All Pools, and the full 5-layer pool recovery.

- **Added** a "Use MEXC market price" helper to the USDT create form (fills the token side at the live market mid so a pool opens balanced) — priced-create parity with the native app.
- **Fixed** (final full-app integration review): the background service `scan()` now has a **re-entrancy guard** (with a 2-minute stuck-guard), matching the page and the native app's synchronized ingest — prevents a snapshot/feed race under new-block bursts.
- **Fixed** My Activity now bounds its `history` query (`max:50`) instead of fetching the node's entire relevant set (~2 MB) on every render.
- Review confirmed **no fund-safety issue**: covenant, transaction, re-announce, and recovery paths are byte-consistent with the proven native app; no `megammr` query anywhere.

## [0.5.0] — Stage 4: recovery Layer 5 (faded-beacon re-announce)

Keeps a pool discoverable to strangers' fresh nodes after its dust announce beacon prunes (~1 day).

- **Added** foreground re-announce (once per session, from My LP) — re-posts a fresh beacon for any of your funded pools whose beacon has faded.
- **Added** a **headless background re-announce** in the service worker (6-hour throttle, driven from `pp_ownpools`) so pools stay discoverable while the page is closed.
- **Fund-safe:** re-announce spends only a dust + fee from the wallet (the pool address is excluded from funding), signs `auto` only (no owner key, no covenant coin), and posts only past the `valid.scripts + validamounts + valid.mmrproofs` gate; the beacon identity key includes the payout address so a forged beacon can't suppress a real re-announce.
- Review fix: the background in-flight guard is set-on-fire, cleared-on-failure (retry next sweep), and cleared-on-beacon-reappear (so a later re-fade re-announces); posting is bounded to ≤ owned-pools per 6 h.

## [0.4.0] — Stage 3: recovery Layers 3/4 (backup / restore + guidance)

- **Added** "Back up my pools" — a portable JSON of each recipe plus a fresh `coinexport` (coin + MMR proof) of every reserve coin, offered as a copyable textarea + download link.
- **Added** "Restore" — paste or load a backup to re-track each covenant and re-import the coins on **any** node, even a fresh one where the pool aged out.
- **Added** a "How recovery works" guide (belt / braces / suspenders / string).
- The backup is **public data only** (addresses, public key, coin proofs) — no seed or private key — and its format is **byte-compatible with the native app**, so backups cross-restore.

## [0.3.0] — Stage 2: recovery Layers 1/2 (recipe persistence + re-track on launch)

- **Added** `pp_ownpools` — a durable, node-independent recipe for each owned pool (params + the authoritative covenant script), recorded on create/migrate, backfilled on discovery, and kept on close.
- **Added** re-track-on-launch: the background service re-registers only the covenants a node has actually lost (gated by a single `scripts` read, so a normal launch does zero writes); the page seeds its known-address set from recipes.
- **Fixed** (review, verified against the node's H2 engine): a covenant script is ~1300 characters, so the recipe `script` column must be `text` — `varchar(1024)` overflows and silently drops every recipe.

## [0.2.0] — Stage 1: Activity parity

- **Changed** All Pools from a swaps-only feed to a **full lifecycle feed** (Create / Swap / Add / Withdraw) with first-sighting reseed, a 2-scan close-grace, and no first-scan wipe.
- **Changed** My Activity is now **scoped to your PandaPools actions** — filtered to transactions that touch a known pool covenant address and moved your wallet (excludes plain sends, other dapps, and strangers' swaps on pools you track).
- **Added** a `kind` column to `pp_feed` via a probe-then-migrate.
- **Fixed** (review, verified on the live node): the node's `history` `details[]` carry no `txpowid` and are index-parallel to `txpows[]` (their inputs/outputs are token-sum maps, not coin arrays) — the difference is now associated by index, without which the personal on-chain history rendered nothing.

## [0.1.8] — Stage 0: background service + hygiene

- **Enabled** the background `service.js` (declared in `dapp.conf`) and made it the **sole global-feed ingester** — the page now only reads `pp_feed`, eliminating a page-vs-service double-count and the duplicated feed logic.
- **Housekeeping:** consistent version strings; `*.mds.zip` build artifacts are now gitignored (attached to releases instead of committed).

## [0.1.7] — Initial MiniDapp

First import of the PandaPools MiniDapp: the 0.5 % constant-product covenant, exact `decimal.js` math, water-filling router, trust-nothing discovery, all lifecycle transactions with the restricted-MDS pending-sign flow, the 5-tab UI, wallet balances, LP dashboard, and SQL persistence. Covenant address parity with the native app and MDS install were verified; the live dust-lifecycle test was the release gate.

---

[0.6.0]: ../../releases/tag/v0.6.0
[0.5.0]: ../../releases/tag/v0.5.0
[0.4.0]: ../../releases/tag/v0.4.0
[0.3.0]: ../../releases/tag/v0.3.0
[0.2.0]: ../../releases/tag/v0.2.0
[0.1.8]: ../../releases/tag/v0.1.8
[0.1.7]: ../../releases/tag/v0.1.7
