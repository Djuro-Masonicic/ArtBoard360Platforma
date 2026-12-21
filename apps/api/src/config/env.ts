/**
 * This file centralizes environment parsing so the rest of the codebase can
 * rely on strongly shaped values instead of reading process.env everywhere.
 */
import { readLiveVerification } from "./allsecure-live-verification";
import { readAppEnvironment, sandboxAllowed } from "./app-environment";

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function readNumberEnv(name: string, fallback: number): number {
  const rawValue = process.env[name];

  if (!rawValue) {
    return fallback;
  }

  const parsed = Number(rawValue);

  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be a number.`);
  }

  return parsed;
}

function readFirstNumberEnv(names: string[], fallback: number): number {
  for (const name of names) {
    const rawValue = process.env[name];

    if (!rawValue) {
      continue;
    }

    const parsed = Number(rawValue);

    if (Number.isNaN(parsed)) {
      throw new Error(`Environment variable ${name} must be a number.`);
    }

    return parsed;
  }

  return fallback;
}

function readCsvList(name: string, fallback: string[]): string[] {
  const rawValue = process.env[name];

  if (!rawValue) {
    return fallback;
  }

  return rawValue
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function readOptionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function readAuthSecretEnv(): string {
  const configuredValue = readOptionalEnv("ADMIN_AUTH_SECRET");

  if (configuredValue) {
    return configuredValue;
  }

  if ((process.env.NODE_ENV ?? "development") !== "production") {
    return "dev-admin-auth-secret-change-me";
  }

  throw new Error("Missing required environment variable: ADMIN_AUTH_SECRET");
}

// Legacy setting retained for compatibility. Simulated payments are retired.
export function readMockPaymentsEnabled(_value: string | undefined): boolean {
  return false;
}

// Collections are an active feature after the approved schema rollout.
// Older deployments may have no flags; an explicit false still disables them.
export function readCollectionsEnabled(value: string | undefined): boolean {
  return value === undefined || value === "true";
}

const appEnvironment = readAppEnvironment(process.env.APP_ENV, process.env.NODE_ENV);

const liveVerification = readLiveVerification(process.env);

export const env = {
  allsecureLiveVerificationEnabled: liveVerification.enabled,
  allsecureLiveVerificationEmails: liveVerification.emails,
  appEnv: appEnvironment,
  mockPaymentsEnabled: readMockPaymentsEnabled(process.env.MOCK_PAYMENTS_ENABLED),
  allsecureSandboxEnabled: sandboxAllowed(appEnvironment, process.env.ALLSECURE_SANDBOX_ENABLED === "true"),

  // The existing sandbox switch enables Premium as before. LIVE is available
  // only through the separately validated, account-restricted verification mode.
  premiumRecurringEnabled: liveVerification.enabled || (sandboxAllowed(appEnvironment, process.env.ALLSECURE_SANDBOX_ENABLED === "true") && process.env.PREMIUM_RECURRING_ENABLED !== "false"),
  billingWorkerEnabled: process.env.BILLING_WORKER_ENABLED === "true",
  premiumSandboxFirstRenewalEnabled: process.env.PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED === "true",
  premiumSandboxFirstRenewalImmediate: process.env.PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE === "true",
  allsecureApiUsername : readOptionalEnv("ALLSECURE_API_USERNAME"),
  allsecureApiPassword : readOptionalEnv("ALLSECURE_API_PASSWORD"),
  allsecureApiKey: readOptionalEnv("ALLSECURE_API_KEY"),
  allsecureSharedSecret: readOptionalEnv("ALLSECURE_SHARED_SECRET"),
  allsecureApiOrigin: readOptionalEnv("ALLSECURE_API_ORIGIN"),
  artistCollectionsEnabled: readCollectionsEnabled(process.env.ARTIST_COLLECTIONS_ENABLED),
  allsecureCallbackUrl: readOptionalEnv("ALLSECURE_CALLBACK_URL"),
  portfolioCollectionsEnabled: readCollectionsEnabled(process.env.PORTFOLIO_COLLECTIONS_ENABLED),
  nodeEnv: process.env.NODE_ENV ?? "development",
  apiPort: readFirstNumberEnv(["PORT", "API_PORT"], 4000),
  webOrigins: readCsvList("WEB_ORIGIN", ["http://localhost:3000"]),
  databaseUrl: requireEnv("DATABASE_URL"),
  directUrl: process.env.DIRECT_URL ?? requireEnv("DATABASE_URL"),
  r2AccountId: requireEnv("R2_ACCOUNT_ID"),
  r2AccessKeyId: requireEnv("R2_ACCESS_KEY_ID"),
  r2SecretAccessKey: requireEnv("R2_SECRET_ACCESS_KEY"),
  r2BucketName: requireEnv("R2_BUCKET_NAME"),
  r2PrivatePdfBucketName: readOptionalEnv("R2_PRIVATE_PDF_BUCKET_NAME"),
  r2PublicUrl: requireEnv("R2_PUBLIC_URL"),
  resendApiKey: readOptionalEnv("RESEND_API_KEY"),
  resendFromEmail: readOptionalEnv("RESEND_FROM_EMAIL"),
  resendNotificationsFromEmail: readOptionalEnv("RESEND_NOTIFICATIONS_FROM_EMAIL"),
  resendPaymentsFromEmail: readOptionalEnv("RESEND_PAYMENTS_FROM_EMAIL"),
  resendAccountsFromEmail: readOptionalEnv("RESEND_ACCOUNTS_FROM_EMAIL"),
  emailTestRecipient: readOptionalEnv("EMAIL_TEST_RECIPIENT"),
  paymentTestCopyEmail: readOptionalEnv("PAYMENT_TEST_COPY_EMAIL"),
  adminNotificationEmail: readOptionalEnv("ADMIN_NOTIFICATION_EMAIL"),
  adminAuthSecret: readAuthSecretEnv(),
  adminAuthTokenTtlHours: readNumberEnv("ADMIN_AUTH_TOKEN_TTL_HOURS", 12),
  adminSeedEmail: readOptionalEnv("ADMIN_SEED_EMAIL") ?? "admin@artboard.local",
  adminSeedPassword: readOptionalEnv("ADMIN_SEED_PASSWORD") ?? "change-me-admin",
  adminSeedName: readOptionalEnv("ADMIN_SEED_NAME") ?? "ArtBoard Admin",
  siteBaseUrl: readOptionalEnv("SITE_BASE_URL") ?? "http://localhost:3000",
  maxUploadFileSizeBytes: readFirstNumberEnv(
    ["MAX_UPLOAD_FILE_SIZE_BYTES", "MAX_IMAGE_FILE_SIZE_BYTES"],
    10 * 1024 * 1024,
  ),
  maxSignedUploadExpirySeconds: readNumberEnv("MAX_SIGNED_UPLOAD_EXPIRY_SECONDS", 900),
  artistsCsvPath: process.env.ARTISTS_CSV_PATH,
  testimonialsCsvPath: process.env.TESTIMONIALS_CSV_PATH,
  faqsCsvPath: process.env.FAQS_CSV_PATH,
} as const;
