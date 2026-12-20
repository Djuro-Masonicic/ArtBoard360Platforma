import { UnauthorizedException, HttpException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { createOneTimeToken, hashOneTimeToken } from './auth-crypto';

export const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000;
export function activationTokenHash(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new UnauthorizedException('Activation link is invalid or expired.');
  return hashOneTimeToken(token);
}
/** Account-row lock serializes resend/revoke/activation/reset/password changes. */
export async function lockArtistAccount(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "ArtistAccount" WHERE id=${id}::uuid FOR UPDATE`;
}
export async function issueArtistActivation(tx: Prisma.TransactionClient, id: string) {
  await lockArtistAccount(tx, id);
  const account = await tx.artistAccount.findUniqueOrThrow({ where: { id } });
  if (!account.isActive || account.passwordHash) throw new UnauthorizedException('Account activation is unavailable.');
  const token=createOneTimeToken(), expiresAt=new Date(Date.now()+ACTIVATION_TTL_MS);
  await tx.artistAccountSetupToken.updateMany({where:{artistAccountId:id,usedAt:null},data:{usedAt:new Date()}});
  await tx.artistAccountSetupToken.create({data:{artistAccountId:id,tokenHash:hashOneTimeToken(token),expiresAt}});
  return {token,expiresAt};
}
/** Bounded per-process + global limits; no emails/IPs/tokens retained in keys. */
export class ActivationLimiter {
  private entries=new Map<string,{count:number;until:number}>();
  private total={count:0,until:0};
  take(kind:'inspect'|'complete'|'resend',value:string,now=Date.now()) {
    if(this.total.until<=now)this.total={count:0,until:now+60_000};
    if(++this.total.count>600)throw new HttpException('Too many requests. Try again later.',429);
    for(const [key,item] of this.entries)if(item.until<=now)this.entries.delete(key);
    const key=kind+createHash('sha256').update(value).digest('hex');
    let item=this.entries.get(key);
    if(!item){if(this.entries.size>=1000)throw new HttpException('Too many requests. Try again later.',429);item={count:0,until:now+(kind==='resend'?900_000:60_000)};this.entries.set(key,item)}
    if(++item.count>(kind==='resend'?3:20))throw new HttpException('Too many requests. Try again later.',429);
  }
}
