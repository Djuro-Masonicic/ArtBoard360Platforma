# Premium checkout amount hotfix — 2026-12-22

Local worktree: `.data/vps-release`, branch `release/vps`.
Reviewed parent: `aab327f71e14791977acbf5a882c834101be98f2`.

## Cause and behavior

The Web slider ignored changes whenever `c.purchase` existed, and preparation
unconditionally set `amountLocked=true`. The owner checkout context also locked
every open invoice, including an unsent CREATED INITIAL attempt (e.g. 2300 cents).

Both backend context paths now use the same invoice eligibility rule. Only an
OPEN, unpaid initial invoice with no automatic attempts, submitted timestamps,
gateway references or previously sent attempts can be replaced. All attempt
history is inspected; an unsent recovery attempt cannot unlock an older debt.

Changing the slider invalidates the local prepared order and unmounts its card
fields. The user explicitly prepares again before entering a card. The backend
abandons the old CREATED attempt, cancels its invoice and creates a replacement
under the existing owner advisory lock shared with debit. Old prices and operation
keys are never rewritten; stale abandoned attempts cannot charge. A one-millisecond
periodStart increment handles same-millisecond replacements without changing the
calendar billing date or periodEnd. Replayed operation keys retain their original
amount/status contract.

SUBMITTED/PENDING/UNKNOWN attempts block replacement, retain their frozen price,
and show a disabled slider with an explanation and existing status action. The
slider also cannot change during preparation, tokenization or submission. Recovery
of an already submitted/declined invoice retains the original amount.

## Verification

- API TypeScript build and Web typecheck: PASS.
- Disposable PostgreSQL 18, isolated container network, synthetic provider/mail,
  no real service access: 96 unique Premium regressions covered. 93 passed in the
  full run; three SQL-fixture tests initially lacked the SQL bind mount and passed
  on targeted rerun with that fixture restored (3/3). No assertions removed.
- New coverage: LIVE CREATED 23 EUR replacement; direct/owner context agreement;
  unchanged old invoice price; replay and stale debit rejection; all three
  unresolved states; six concurrent replacement/debit races; locked recovery.
- Mocked LIVE browser/BFF: 51/51 PASS, zero runtime errors. Pointer selection of
  23 EUR, keyboard change after preparation, reload of CREATED 23 EUR, explicit
  re-preparation, double-click debit prevention and locked pending UI verified.
- Evidence: ignored `.tmp/premium-amount-api-final.log`,
  `.tmp/premium-amount-sql-regression.log`, `.tmp/premium-amount-browser-final.log`,
  `.tmp/premium-amount-web-typecheck.log`.

## Delivery boundary

No schema, migration, dependencies, ENV or provider configuration changes. Build
and deliver API and Web together from the subsequently reviewed source commit;
old Docker archives/receipts do not identify this changed source. No new final
images, scans, native VPS acceptance, production activation or release approval
are claimed here. Main/TEST and previous release artifacts remain unchanged.
No push, VPS access, real charging or email was performed.
