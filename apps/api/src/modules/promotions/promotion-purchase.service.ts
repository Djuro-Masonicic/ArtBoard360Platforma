import { env } from "../../config/env";
import { requireLiveReviewer, requireLiveMarker, reserveLiveVerification } from "../payments/live-verification-policy";
import { ForbiddenException,Injectable,NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { oneTimePaymentsEnabled } from '../../config/payment-availability';
import { readPaymentReceipt } from '../payments/payment-receipt';
export async function creditPromotionPurchase(tx:Prisma.TransactionClient,id:string){
  const p=await tx.portfolioPurchase.findUnique({where:{id},include:{paymentEvents:{where:{status:'VERIFIED',verifiedAt:{not:null}}}}});
  if(!p||p.product!=='GENERATOR_PACK'||p.status!=='PAID'||!p.paidAt||!p.artistAccountId||p.currency!=='EUR'||!(p.amountCents===490||(p.amountCents===200&&(p.snapshot as any).liveVerification===true))||(p.snapshot as any).credits!==10||!p.providerPaymentRef||!p.paymentEvents.some(e=>e.provider===p.provider))throw new ForbiddenException('Potvrđena uplata nije dostupna.');
  if(p.amountCents===200)await requireLiveMarker(tx,id,p.artistAccountId);
  await tx.$queryRaw`SELECT "id" FROM "ArtistAccount" WHERE "id"=${p.artistAccountId}::uuid FOR UPDATE`;
  return tx.promotionCreditLedger.upsert({where:{purchaseId:id},update:{},create:{artistAccountId:p.artistAccountId,purchaseId:id,credits:10}});
}
@Injectable()
export class PromotionPurchaseService {
  constructor(private readonly prisma:PrismaService){}
  async status(owner:string,id:string) {
    const p=await this.prisma.portfolioPurchase.findFirst({where:{id,artistAccountId:owner,product:'GENERATOR_PACK',artistAccount:{isActive:true}}});
    if(!p)throw new NotFoundException('Narudžbina nije pronađena.');
    return {id:p.id,status:p.status,amountCents:p.amountCents,currency:p.currency,product:p.product,allsecureStarted:p.provider==='allsecure',receipt:await readPaymentReceipt(this.prisma,{purchaseId:id})};
  }
  async intent(owner:string,operationKey:string,verification=false){
    if(env.allsecureLiveVerificationEnabled&&!verification)throw new ForbiddenException("Koristi stranicu LIVE provjere.");
    if(verification)await requireLiveReviewer(this.prisma,owner);
    const amountCents=verification?200:490;
    return this.prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "ArtistAccount" WHERE "id"=${owner}::uuid FOR UPDATE`;
      const a=await tx.artistAccount.findUnique({where:{id:owner},select:{email:true,isActive:true}});if(!a?.isActive)throw new NotFoundException();
      const old=await tx.portfolioPurchase.findFirst({where:{artistAccountId:owner,product:'GENERATOR_PACK',snapshot:{path:['operationKey'],equals:operationKey}}});
      if(old)return {id:old.id,status:old.status,amountCents:old.amountCents,currency:old.currency,allsecureStarted:old.provider==='allsecure',checkoutAvailable:oneTimePaymentsEnabled()};
      if(verification){
        const pending=await tx.portfolioPurchase.findFirst({where:{artistAccountId:owner,product:'GENERATOR_PACK',status:'PENDING',snapshot:{path:['liveVerification'],equals:true}}});
        if(pending)return {id:pending.id,status:pending.status,amountCents:pending.amountCents,currency:pending.currency,allsecureStarted:pending.provider==='allsecure',checkoutAvailable:true};
      }
      const snapshot={product:'GENERATOR_PACK',credits:10,operationKey,...(verification?{liveVerification:true}:{})};
      const row=await tx.portfolioPurchase.create({data:{artistAccountId:owner,product:'GENERATOR_PACK',amountCents,currency:'EUR',snapshot,snapshotHash:createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),buyerEmail:a.email}});
      if(verification)await reserveLiveVerification(tx,row.id,owner,"GENERATOR_PACK");
      return {id:row.id,status:row.status,amountCents,currency:'EUR',allsecureStarted:false,checkoutAvailable:oneTimePaymentsEnabled()};
    });
  }
  /** Server-only settlement hook for the verified AllSecure adapter.
   * No public controller, admin toggle or browser callback can grant credits.
   * Must run in the transaction which commits the verified payment event.
   */
  async creditVerifiedPurchase(tx:Prisma.TransactionClient,id:string){
    return creditPromotionPurchase(tx,id);
  }
}
