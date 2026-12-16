-- Buyer-provided identity/address for future Premium renewals. No card data.
-- Existing subscriptions retain NULL and use the real account name/email.
ALTER TABLE "ArtistSubscription" ADD COLUMN "billingCustomer" JSONB;
