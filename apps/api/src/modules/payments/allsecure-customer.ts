import { BadRequestException } from "@nestjs/common";
import { plainToInstance, Transform } from "class-transformer";
import { IsDefined, IsEmail, IsISO31661Alpha2, IsOptional, IsString, Matches, MaxLength, MinLength, validateSync } from "class-validator";
import type { Prisma } from "@prisma/client";

const trim = ({ value }: { value: unknown }) => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value;
const phoneText = (value: string) => value.trim().replace(/[\s().\/-]/g, "").replace(/^00/, "+");
export function normalizeBillingPhone(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const phone = phoneText(value);
  return /^\+?\d{6,15}$/.test(phone) ? phone : undefined;
}

// Only the actual account's approved submission is a trusted fallback. A
// portfolio author or a submission matched by email may be a different person.
export async function accountBillingPhone(reader: Pick<Prisma.TransactionClient, "artistAccount" | "artistSubmission">, owner: string, stored?: unknown) {
  const profile = stored && typeof stored === "object" && !Array.isArray(stored) ? stored as Record<string, unknown> : {};
  const saved = normalizeBillingPhone(profile.billingPhone); if (saved) return saved;
  const account = await reader.artistAccount.findUnique({ where: { id: owner }, select: { artistId: true, isActive: true } });
  if (!account?.isActive) return;
  const submission = await reader.artistSubmission.findUnique({ where: { approvedArtistId: account.artistId }, select: { phone: true, status: true } });
  return submission?.status === "APPROVED" ? normalizeBillingPhone(submission.phone) : undefined;
}

// Transaction API v3 customer names and address fields. Email comes from the
// verified account/order, never an arbitrary replacement supplied at checkout.
export class AllSecureCustomerDto {
  @IsDefined() @Transform(trim) @IsString() @MinLength(1) @MaxLength(50) @Matches(/^[^\x00-\x1f\x7f<>]+$/)
  firstName!: string;
  @IsDefined() @Transform(trim) @IsString() @MinLength(1) @MaxLength(50) @Matches(/^[^\x00-\x1f\x7f<>]+$/)
  lastName!: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(50) @Matches(/^[^\x00-\x1f\x7f<>]+$/)
  billingAddress1!: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(50) @Matches(/^[^\x00-\x1f\x7f<>]+$/)
  billingCity!: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(16) @Matches(/^[^\x00-\x1f\x7f<>]+$/)
  billingPostcode!: string;
  @Transform(({ value }) => typeof value === "string" ? value.trim().toUpperCase() : value) @IsISO31661Alpha2()
  billingCountry!: string;
  @IsOptional() @Transform(({ value }) => typeof value === "string" ? (value.trim() ? phoneText(value) : undefined) : value)
  @IsString() @MaxLength(20) @Matches(/^\+?\d{6,15}$/)
  billingPhone?: string;
}

class CustomerEmail { @IsEmail() @MaxLength(254) email!: string; }

export type AllSecureCustomer = { firstName: string; lastName: string; email: string;
  billingAddress1?: string; billingCity?: string; billingPostcode?: string; billingCountry?: string; billingPhone?: string };

export function buildAllSecureCustomer(input: unknown, email: string | null | undefined, options: { legacyName?: string; requireAddress?: boolean; fallbackPhone?: string } = {}): AllSecureCustomer {
  // Old subscriptions have only the account's full name. Use its real stored
  // components; a missing surname requires correction, never a made-up value.
  const parts = options.legacyName?.trim().split(/\s+/) ?? [];
  const value = input ?? { firstName: parts.shift() ?? "", lastName: parts.join(" ") };
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new BadRequestException("Unesi ime i prezime kupca.");
  const dto = plainToInstance(AllSecureCustomerDto, value);
  const mail = plainToInstance(CustomerEmail, { email: email?.trim() });
  // New checkouts require the complete address. Older registrations may renew
  // with their existing data; never fabricate an address to backfill them.
  if (validateSync(dto, { whitelist: true, forbidNonWhitelisted: true, skipMissingProperties: !options.requireAddress }).length || validateSync(mail).length)
    throw new BadRequestException("Provjeri ime, prezime, email i podatke za plaćanje prije nove naplate.");
  const phone = normalizeBillingPhone(dto.billingPhone) ?? normalizeBillingPhone(options.fallbackPhone);
  return { firstName: dto.firstName, lastName: dto.lastName, email: mail.email,
    ...(dto.billingAddress1 ? { billingAddress1: dto.billingAddress1 } : {}),
    ...(dto.billingCity ? { billingCity: dto.billingCity } : {}),
    ...(dto.billingPostcode ? { billingPostcode: dto.billingPostcode } : {}),
    ...(dto.billingCountry ? { billingCountry: dto.billingCountry } : {}),
    ...(phone ? { billingPhone: phone } : {}) };
}
