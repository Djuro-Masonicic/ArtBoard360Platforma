import { ForbiddenException, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { env } from "../../config/env";
import { requireLiveMarker, requireLiveRegistration } from "./live-verification-policy";

/** Final outbound boundary: old sandbox orders and registrations cannot reach LIVE. */
@Injectable()
export class LiveVerificationGatewayService {
  constructor(private readonly prisma: PrismaService) {}
  async authorize(id: unknown, operation: "DEBIT" | "DEREGISTER" | "STATUS", payload?: Record<string, unknown>) {
    if (!env.allsecureLiveVerificationEnabled) return;
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id)) throw new ForbiddenException("Neispravna LIVE transakcija.");
    const removal = operation !== "DEBIT" ? await this.prisma.subscriptionCardRemoval.findUnique({ where: { id }, include: { subscription: true } }) : null;
    if (removal) {
      await requireLiveRegistration(this.prisma, removal.subscription.artistAccountId, removal.referenceUuid);
      if (operation === "DEREGISTER" && payload?.referenceUuid !== removal.referenceUuid) throw new ForbiddenException("Kartica ne odgovara LIVE zahtjevu.");
      return;
    }
    if (operation === "DEREGISTER") throw new ForbiddenException("Brisanje kartice nije pripremljeno.");
    const marker = await requireLiveMarker(this.prisma, id);
    if (operation === "DEBIT") {
      if (payload?.amount !== "2.00" || payload.currency !== "EUR") throw new ForbiddenException("LIVE provjera dozvoljava samo 2,00 EUR.");
      const kind = (marker.metadata as Record<string, unknown>).kind;
      if (kind === "RECURRING") {
        if (payload.transactionIndicator !== "RECURRING" || payload.withRegister !== false || typeof payload.referenceUuid !== "string") throw new ForbiddenException("Neispravna obnova.");
        await requireLiveRegistration(this.prisma, marker.artistAccountId!, payload.referenceUuid);
      } else if (kind === "PREMIUM") {
        if (payload.transactionIndicator !== "INITIAL" || payload.withRegister !== true || payload.referenceUuid) throw new ForbiddenException("Neispravna početna uplata.");
      } else if (kind !== "GENERATOR_PACK" || payload.referenceUuid || payload.withRegister) throw new ForbiddenException("Neispravna jednokratna uplata.");
    }
  }
}
