-- SANDBOX ONLY. Edit this email, run the WHOLE script, then manually run the
-- GitHub billing workflow with read-only unchecked. Paid history is preserved.
BEGIN;
SET LOCAL artboard.test_email = 'milicadjuro1@gmail.com';

DO $reset$
DECLARE
  v_email text := lower(trim(current_setting('artboard.test_email')));
  v_now timestamptz := clock_timestamp();
  v_day date;
  v_owner uuid;
  v_initial uuid;
  v_request uuid := gen_random_uuid();
  v_subscription "ArtistSubscription"%ROWTYPE;
  v_before jsonb;
  v_canceled jsonb;
BEGIN
  v_day := (v_now AT TIME ZONE 'Europe/Podgorica')::date;
  SELECT id INTO v_owner FROM "ArtistAccount"
    WHERE email = v_email AND "isActive" = true;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'ACTIVE_TEST_ACCOUNT_REQUIRED'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('portfolio-quota:' || v_owner::text, 0));
  IF NOT EXISTS (SELECT 1 FROM "ArtistAccount" WHERE id = v_owner AND "isActive" = true)
    THEN RAISE EXCEPTION 'ACTIVE_TEST_ACCOUNT_REQUIRED'; END IF;
  SELECT * INTO v_subscription FROM "ArtistSubscription" WHERE "artistAccountId" = v_owner FOR UPDATE;
  IF NOT FOUND OR v_subscription.plan <> 'PLATINUM' OR v_subscription.status <> 'ACTIVE'
    OR v_subscription.provider IS DISTINCT FROM 'allsecure'
    OR v_subscription."registeredTransactionId" IS NULL
    OR v_subscription."providerSubscriptionId" IS NOT NULL
    OR v_subscription."recurringConsentVersion" IS DISTINCT FROM 'premium-monthly-v1'
    OR v_subscription."cancelAtPeriodEnd" OR v_subscription."suspendedAt" IS NOT NULL
    OR v_subscription."monthlyAmountCents" IS NULL
    OR v_subscription."currentPeriodStart" >= (v_now AT TIME ZONE 'UTC')
    THEN RAISE EXCEPTION 'ACTIVE_RECURRING_SUBSCRIPTION_REQUIRED'; END IF;

  SELECT p.id INTO v_initial FROM "SubscriptionPaymentAttempt" p
    JOIN "SubscriptionInvoice" i ON i.id = p."invoiceId"
    WHERE i."subscriptionId" = v_subscription.id AND p.kind = 'INITIAL'
      AND p.status = 'SUCCEEDED' AND p."gatewayTransactionId" = v_subscription."registeredTransactionId";
  IF v_initial IS NULL OR NOT EXISTS (SELECT 1 FROM "AllSecureLog"
    WHERE "artistAccountId" = v_owner AND sandbox = true
      AND environment IN ('staging', 'test') AND "gatewayTransactionId" = v_subscription."registeredTransactionId")
    THEN RAISE EXCEPTION 'CONFIRMED_SANDBOX_INITIAL_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "SubscriptionInvoice"
    WHERE "subscriptionId" = v_subscription.id AND status = 'PAID' AND "periodEnd" > v_now)
    THEN RAISE EXCEPTION 'CURRENT_PAID_PERIOD_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM "SubscriptionCardRemoval"
    WHERE "subscriptionId" = v_subscription.id AND "referenceUuid" = v_subscription."registeredTransactionId"
      AND status IN ('SUBMITTED', 'PENDING', 'UNKNOWN', 'SUCCEEDED'))
    THEN RAISE EXCEPTION 'REGISTERED_CARD_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM "SubscriptionPaymentAttempt" p
    JOIN "SubscriptionInvoice" i ON i.id = p."invoiceId"
    WHERE i."subscriptionId" = v_subscription.id AND p.status IN ('CREATED', 'SUBMITTED', 'PENDING', 'UNKNOWN'))
    THEN RAISE EXCEPTION 'UNFINISHED_BILLING_MUST_BE_RESOLVED'; END IF;
  IF EXISTS (SELECT 1 FROM "SubscriptionInvoice" i
    WHERE i."subscriptionId" = v_subscription.id AND i.status IN ('OPEN', 'ACTION_REQUIRED', 'EXHAUSTED')
      AND (i.status <> 'OPEN' OR i."automaticAttempts" <> 0
        OR EXISTS (SELECT 1 FROM "SubscriptionPaymentAttempt" p WHERE p."invoiceId" = i.id)))
    THEN RAISE EXCEPTION 'EXISTING_PAYMENT_MUST_BE_RESOLVED'; END IF;

  -- Repeating SQL before the job must not prepare a second charge.
  IF v_subscription."nextBillingDate" = v_day AND EXISTS (SELECT 1 FROM "AllSecureLog"
    WHERE "artistAccountId" = v_owner AND sandbox = true
      AND operation = 'PREMIUM_SANDBOX_TEST' AND stage = 'DUE_RESET'
      AND metadata->>'preparedPeriodEnd' = to_char(v_subscription."currentPeriodEnd", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
    THEN RAISE NOTICE 'ALREADY_PREPARED: %', v_email; RETURN; END IF;

  v_before := jsonb_build_object('currentPeriodStart', v_subscription."currentPeriodStart",
    'currentPeriodEnd', v_subscription."currentPeriodEnd", 'nextBillingDate', v_subscription."nextBillingDate",
    'renewalAnchorDay', v_subscription."renewalAnchorDay");
  -- Close only unused, never-submitted test invoices. Never rewrite paid or
  -- failed transactions, or manufacture a new INITIAL payment/card registration.
  WITH closed AS (
    UPDATE "SubscriptionInvoice" i SET status = 'CANCELED', "nextAttemptDate" = NULL,
      "updatedAt" = v_now
    WHERE i."subscriptionId" = v_subscription.id AND i.status = 'OPEN'
      AND i."automaticAttempts" = 0
      AND NOT EXISTS (SELECT 1 FROM "SubscriptionPaymentAttempt" p WHERE p."invoiceId" = i.id)
    RETURNING i.id
  ) SELECT coalesce(jsonb_agg(id), '[]'::jsonb) INTO v_canceled FROM closed;

  UPDATE "ArtistSubscription" SET "currentPeriodEnd" = v_now AT TIME ZONE 'UTC',
    "nextBillingDate" = v_day, "renewalAnchorDay" = extract(day FROM v_day)::integer,
    "updatedAt" = v_now AT TIME ZONE 'UTC'
    WHERE id = v_subscription.id RETURNING * INTO v_subscription;
  INSERT INTO "AllSecureLog" (id, "createdAt", "correlationId", environment, sandbox,
    direction, operation, stage, "artistAccountId", product, "amountCents", currency, metadata)
  VALUES (v_request, v_now, v_request, 'staging', true, 'INTERNAL', 'PREMIUM_SANDBOX_TEST',
    'DUE_RESET', v_owner, 'PREMIUM', coalesce(v_subscription."pendingAmountCents", v_subscription."monthlyAmountCents"), 'EUR',
    jsonb_build_object('source', 'EXPLICIT_SQL_RESET', 'initialAttemptId', v_initial, 'before', v_before,
      'preparedPeriodEnd', to_char(v_subscription."currentPeriodEnd", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'canceledUnusedInvoiceIds', v_canceled, 'manualWorkflowOnly', true));
  RAISE NOTICE 'PREPARED: %, amount % EUR. No payment sent.', v_email,
    coalesce(v_subscription."pendingAmountCents", v_subscription."monthlyAmountCents") / 100.0;
END;
$reset$;

SELECT a.email, 'SPREMNO ZA RUCNI WORKFLOW' AS rezultat,
  coalesce(s."pendingAmountCents", s."monthlyAmountCents") / 100.0 AS iznos_eur,
  s."nextBillingDate"
FROM "ArtistSubscription" s JOIN "ArtistAccount" a ON a.id = s."artistAccountId"
WHERE a.email = current_setting('artboard.test_email');
COMMIT;
