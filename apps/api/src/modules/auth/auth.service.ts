import { emit } from '../../observability/telemetry';
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ActivationLimiter, activationTokenHash, issueArtistActivation, lockArtistAccount } from "./artist-activation";

import { env } from "../../config/env";
import { ResendMailService } from "../../mail/resend-mail.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  createOneTimeToken,
  hashOneTimeToken,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "./auth-crypto";
import {
  ChangeArtistPasswordDto,
  CompleteArtistSetupDto,
  ForgotArtistPasswordDto,
  LoginAdminDto,
  LoginArtistDto,
  ResetArtistPasswordDto,
} from "./auth.dto";

export interface AdminSessionUser {
  role: "ADMIN" | "SUPER_ADMIN";
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
}

export interface ArtistSessionUser {
  id: string;
  email: string;
  name: string;
  artistId: string;
  artistSlug: string;
  artistName: string;
  mustChangePassword: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
}

/**
 * AuthService now covers two actor types:
 * admins for the editorial backoffice, and artists for their own profile area.
 */
@Injectable()
export class AuthService implements OnModuleInit {
  private readonly activationLimiter = new ActivationLimiter();
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: ResendMailService,
  ) {}

  async onModuleInit() {
    if (!env.runtimePolicy.autoSeedAdmin) return;
    await this.ensureSeedAdminUser();
  }

  async login(dto: LoginAdminDto) {
    const email = normalizeEmail(dto.email);
    const adminUser = await this.prisma.adminUser.findUnique({
      where: { email },
    });

    if (!adminUser || !(await verifyPassword(dto.password, adminUser.passwordHash))) {
      emit('auth.login.rejected');
      throw new UnauthorizedException("Pogresan email ili lozinka.");
    }

    const updatedAdminUser = await this.prisma.adminUser.update({
      where: { id: adminUser.id },
      data: {
        lastLoginAt: new Date(),
      },
    });

    emit('auth.login.succeeded', { actorType: 'ADMIN', actorId: updatedAdminUser.id });

    return {
      token: this.signAdminToken(updatedAdminUser.id, updatedAdminUser.email),
      user: this.serializeAdminUser(updatedAdminUser),
    };
  }

  async loginArtist(dto: LoginArtistDto) {
    const email = normalizeEmail(dto.email);
    const artistAccount = await this.prisma.artistAccount.findUnique({
      where: { email },
      include: {
        artist: true,
      },
    });

    if (
      !artistAccount ||
      !artistAccount.isActive ||
      !(await verifyPassword(dto.password, artistAccount.passwordHash))
    ) {
      emit('auth.login.rejected');
      throw new UnauthorizedException("Pogresan email ili lozinka.");
    }

    const updatedArtistAccount = await this.prisma.$transaction(async tx=>{
      await lockArtistAccount(tx,artistAccount.id);
      const current=await tx.artistAccount.findUniqueOrThrow({where:{id:artistAccount.id}});
      if(!current.isActive || current.passwordHash!==artistAccount.passwordHash)throw new UnauthorizedException('Artist credentials changed. Sign in again.');
      return tx.artistAccount.update({
      where: {
        id: artistAccount.id,
      },
      data: {
        lastLoginAt: new Date(),
      },
      include: {
        artist: true,
      },
      });
    });

    emit('auth.login.succeeded', { actorType: 'ARTIST', actorId: updatedArtistAccount.id });

    return {
      token: this.signArtistToken(updatedArtistAccount.id, updatedArtistAccount.email, updatedArtistAccount.sessionVersion),
      user: this.serializeArtistUser(updatedArtistAccount),
    };
  }

  async inspectArtistSetupToken(token: string) {
    this.activationLimiter.take('inspect', token);
    const tokenHash=activationTokenHash(token);
    const setup=await this.prisma.artistAccountSetupToken.findUnique({where:{tokenHash},include:{artistAccount:{include:{artist:true}}}});
    if(!setup || setup.usedAt || setup.expiresAt<=new Date() || !setup.artistAccount.isActive || setup.artistAccount.passwordHash)
      throw new UnauthorizedException('Activation link is invalid or expired.');
    // GET is read-only. Token is never echoed into the response.
    return {email:setup.artistAccount.email,artistName:setup.artistAccount.artist.name,expiresAt:setup.expiresAt,hasPassword:false};
  }

  async completeArtistSetup(dto: CompleteArtistSetupDto) {
    this.activationLimiter.take('complete', dto.token);
    const tokenHash=activationTokenHash(dto.token);
    if(dto.password.length<8 || dto.password.length>128 || !/\p{L}/u.test(dto.password) || !/\p{N}/u.test(dto.password)) throw new BadRequestException('Password requires 8-128 characters, a letter and a number.');
    const passwordHash=await hashPassword(dto.password);
    const account=await this.prisma.$transaction(async tx=>{
      const found=await tx.artistAccountSetupToken.findUnique({where:{tokenHash}});
      if(!found)throw new UnauthorizedException('Activation link is invalid or expired.');
      await lockArtistAccount(tx, found.artistAccountId);
      const current=await tx.artistAccount.findUniqueOrThrow({where:{id:found.artistAccountId}});
      if(!current.isActive || current.passwordHash)throw new UnauthorizedException('Activation link is invalid or expired.');
      const consumed=await tx.artistAccountSetupToken.updateMany({where:{id:found.id,usedAt:null,expiresAt:{gt:new Date()}},data:{usedAt:new Date()}});
      if(consumed.count!==1)throw new UnauthorizedException('Activation link is invalid or expired.');
      await tx.artistAccountSetupToken.updateMany({where:{artistAccountId:current.id,usedAt:null},data:{usedAt:new Date()}});
      await tx.artistPasswordResetToken.updateMany({where:{artistAccountId:current.id,usedAt:null},data:{usedAt:new Date()}});
      return tx.artistAccount.update({where:{id:current.id},data:{passwordHash,mustChangePassword:false,sessionVersion:{increment:1},lastLoginAt:new Date()},include:{artist:true}});
    });
    return {token:this.signArtistToken(account.id,account.email,account.sessionVersion),user:this.serializeArtistUser(account)};
  }

  async requestArtistActivation(dto: ForgotArtistPasswordDto) {
    const email=normalizeEmail(dto.email);
    this.activationLimiter.take('resend', email);
    const found=await this.prisma.artistAccount.findUnique({where:{email},include:{artist:true}});
    if(found?.isActive && !found.passwordHash) {
      try {
        const activation=await this.prisma.$transaction(tx=>issueArtistActivation(tx,found.id));
        const url=new URL('/artist/activate',env.siteBaseUrl);url.hash='token='+activation.token;
        await this.mailService.sendArtistAccountSetupEmail({email:found.email,artistName:found.artist.name,activationUrl:url.toString(),expiresAt:activation.expiresAt});
      } catch(error) { emit('auth.email.failed',{error}); }
    }
    return {success:true,message:'If activation is available, a new link has been sent. Previous links are revoked.'};
  }

  async revokeArtistActivation(id: string) {
    await this.prisma.$transaction(async tx=>{await lockArtistAccount(tx,id);await tx.artistAccountSetupToken.updateMany({where:{artistAccountId:id,usedAt:null},data:{usedAt:new Date()}})});
    return {success:true};
  }

  async changeArtistPassword(artistAccountId: string, dto: ChangeArtistPasswordDto) {
    this.activationLimiter.take('complete', artistAccountId);
    if(dto.newPassword.length<8 || dto.newPassword.length>128 || !/\p{L}/u.test(dto.newPassword) || !/\p{N}/u.test(dto.newPassword)) throw new BadRequestException('Password requires 8-128 characters, a letter and a number.');
    if (dto.confirmNewPassword !== undefined && dto.confirmNewPassword !== dto.newPassword) throw new BadRequestException("Nova lozinka i potvrda moraju biti iste.");
    const artistAccount = await this.prisma.artistAccount.findUnique({
      where: {
        id: artistAccountId,
      },
    });

    if (!artistAccount || !artistAccount.isActive) {
      throw new UnauthorizedException("Artist session is invalid or expired.");
    }

    const isCurrentPasswordValid = await verifyPassword(
      dto.currentPassword,
      artistAccount.passwordHash,
    );

    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException("Trenutna lozinka nije ispravna.");
    }

    const isSamePassword = await verifyPassword(dto.newPassword, artistAccount.passwordHash);

    if (isSamePassword) {
      throw new UnauthorizedException("Nova lozinka mora biti drugacija od trenutne.");
    }

    const updated=await this.prisma.$transaction(async tx=>{
      await lockArtistAccount(tx,artistAccount.id);
      const current=await tx.artistAccount.findUniqueOrThrow({where:{id:artistAccount.id}});
      if(!current.isActive || !await verifyPassword(dto.currentPassword,current.passwordHash))throw new UnauthorizedException('Current password is invalid.');
      await tx.artistAccountSetupToken.updateMany({where:{artistAccountId:current.id,usedAt:null},data:{usedAt:new Date()}});
      await tx.artistPasswordResetToken.updateMany({where:{artistAccountId:current.id,usedAt:null},data:{usedAt:new Date()}});
      return tx.artistAccount.update({where:{id:current.id},data:{passwordHash:await hashPassword(dto.newPassword),mustChangePassword:false,sessionVersion:{increment:1}}});
    });
    return {success:true,message:'Lozinka je uspjesno promijenjena.',token:this.signArtistToken(updated.id,updated.email,updated.sessionVersion)};
  }

  async requestArtistPasswordReset(dto: ForgotArtistPasswordDto) {
    const email = normalizeEmail(dto.email);
    this.activationLimiter.take('resend', email);
    const artistAccount = await this.prisma.artistAccount.findUnique({
      where: { email },
      include: {
        artist: true,
      },
    });

    if (artistAccount?.isActive) {
      const rawToken = createOneTimeToken();
      const tokenHash = hashOneTimeToken(rawToken);
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60);

      await this.prisma.$transaction(async (tx) => {
        await lockArtistAccount(tx, artistAccount.id);
        const current=await tx.artistAccount.findUniqueOrThrow({where:{id:artistAccount.id}});
        if(!current.isActive)throw new UnauthorizedException('Password reset is unavailable.');
        await tx.artistPasswordResetToken.updateMany({
          where: {
            artistAccountId: artistAccount.id,
            usedAt: null,
          },
          data: {
            usedAt: new Date(),
          },
        });

        await tx.artistPasswordResetToken.create({
          data: {
            artistAccountId: artistAccount.id,
            tokenHash,
            expiresAt,
          },
        });
      });

      const resetUrl = new URL("/artist/reset-password", env.siteBaseUrl);
      resetUrl.searchParams.set("token", rawToken);

      try {
        await this.mailService.sendArtistPasswordResetEmail({
          artistName: artistAccount.artist.name,
          email: artistAccount.email,
          resetUrl: resetUrl.toString(),
          expiresAt,
        });
      } catch (error) {
        emit('auth.email.failed', { error: error });
      }
    }

    return {
      success: true,
      message: "Ako postoji aktivan artist nalog sa tim emailom, poslali smo link za promjenu lozinke.",
    };
  }

  async resetArtistPassword(dto: ResetArtistPasswordDto) {
    this.activationLimiter.take('complete', dto.token);
    const tokenHash = activationTokenHash(dto.token);
    if(dto.password.length<8 || dto.password.length>128)throw new BadRequestException('Password requires 8-128 characters.');
    const resetToken = await this.prisma.artistPasswordResetToken.findUnique({
      where: {
        tokenHash,
      },
      include: {
        artistAccount: true,
      },
    });

    if (
      !resetToken ||
      resetToken.usedAt ||
      resetToken.expiresAt.getTime() <= Date.now() ||
      !resetToken.artistAccount.isActive
    ) {
      throw new UnauthorizedException("Link za promjenu lozinke nije vazeci ili je istekao.");
    }

    const isSamePassword = await verifyPassword(
      dto.password,
      resetToken.artistAccount.passwordHash,
    );

    if (isSamePassword) {
      throw new UnauthorizedException("Nova lozinka mora biti drugacija od prethodne.");
    }

    const passwordHash=await hashPassword(dto.password);
    await this.prisma.$transaction(async tx=>{
      await lockArtistAccount(tx,resetToken.artistAccountId);
      const account=await tx.artistAccount.findUniqueOrThrow({where:{id:resetToken.artistAccountId}});
      if(!account.isActive || await verifyPassword(dto.password,account.passwordHash))throw new UnauthorizedException('Password reset is unavailable.');
      const claimed=await tx.artistPasswordResetToken.updateMany({where:{id:resetToken.id,usedAt:null,expiresAt:{gt:new Date()}},data:{usedAt:new Date()}});
      if(claimed.count!==1)throw new UnauthorizedException('Password reset link is invalid or expired.');
      await tx.artistAccount.update({where:{id:account.id},data:{passwordHash,mustChangePassword:false,sessionVersion:{increment:1}}});
      await tx.artistPasswordResetToken.updateMany({where:{artistAccountId:account.id,usedAt:null},data:{usedAt:new Date()}});
      await tx.artistAccountSetupToken.updateMany({where:{artistAccountId:account.id,usedAt:null},data:{usedAt:new Date()}});
    });

    return {
      success: true,
      message: "Lozinka je uspjesno promijenjena. Sada se mozes prijaviti.",
    };
  }

  async issueArtistSetupToken(artistAccountId: string, prismaClient?: Prisma.TransactionClient) {
    return prismaClient ? issueArtistActivation(prismaClient,artistAccountId)
      : this.prisma.$transaction(tx=>issueArtistActivation(tx,artistAccountId));
  }

  async getAuthenticatedAdminUser(token: string) {
    const payload = this.verifyToken(token, "admin");

    const adminUser = await this.prisma.adminUser.findUnique({
      where: {
        id: payload.sub,
      },
    });

    if (!adminUser || normalizeEmail(adminUser.email) !== payload.email) {
      throw new UnauthorizedException("Admin session is invalid or expired.");
    }

    return this.serializeAdminUser(adminUser);
  }

  async getAuthenticatedArtistUser(token: string) {
    const payload = this.verifyToken(token, "artist");

    const artistAccount = await this.prisma.artistAccount.findUnique({
      where: {
        id: payload.sub,
      },
      include: {
        artist: true,
      },
    });

    if (
      !artistAccount ||
      !artistAccount.isActive ||
      normalizeEmail(artistAccount.email) !== payload.email ||
      !artistAccount.passwordHash || (payload.sessionVersion ?? 0) !== (artistAccount.sessionVersion ?? 0)
    ) {
      throw new UnauthorizedException("Artist session is invalid or expired.");
    }

    return this.serializeArtistUser(artistAccount);
  }

  private async ensureSeedAdminUser() {
    const email = normalizeEmail(env.adminSeedEmail ?? "");
    const password = env.adminSeedPassword;

    if (!email || !password) {
      return;
    }

    const existingAdmin = await this.prisma.adminUser.findUnique({
      where: { email },
    });

    if (existingAdmin) {
      return;
    }

    await this.prisma.adminUser.create({
      data: {
        email,
        name: env.adminSeedName,
        passwordHash: await hashPassword(password),
      },
    });

    emit('auth.bootstrap.completed');
  }

  private signAdminToken(adminUserId: string, email: string) {
    return signSessionToken(
      {
        sub: adminUserId,
        email: normalizeEmail(email),
        exp: Math.floor(Date.now() / 1000) + env.adminAuthTokenTtlHours * 60 * 60,
        kind: "admin",
      },
      env.adminAuthSecret,
    );
  }

  private signArtistToken(artistAccountId: string, email: string, sessionVersion = 0) {
    return signSessionToken(
      {
        sub: artistAccountId,
        email: normalizeEmail(email),
        exp: Math.floor(Date.now() / 1000) + env.adminAuthTokenTtlHours * 60 * 60,
        kind: "artist",
        sessionVersion,
      },
      env.adminAuthSecret,
    );
  }

  private verifyToken(token: string, expectedKind: "admin" | "artist") {
    try {
      const payload = verifySessionToken(token, env.adminAuthSecret);

      if (payload.kind !== expectedKind) {
        throw new Error("Session token kind is invalid.");
      }

      return payload;
    } catch {
      throw new UnauthorizedException(
        expectedKind === "admin"
          ? "Admin session is invalid or expired."
          : "Artist session is invalid or expired.",
      );
    }
  }

  private serializeAdminUser(adminUser: {
    role: "ADMIN" | "SUPER_ADMIN";
    id: string;
    email: string;
    name: string;
    createdAt: Date;
    updatedAt: Date;
    lastLoginAt: Date | null;
  }): AdminSessionUser {
    return {
      id: adminUser.id,
      role: adminUser.role,
      email: adminUser.email,
      name: adminUser.name,
      createdAt: adminUser.createdAt,
      updatedAt: adminUser.updatedAt,
      lastLoginAt: adminUser.lastLoginAt,
    };
  }

  private serializeArtistUser(artistAccount: {
    id: string;
    email: string;
    name: string;
    mustChangePassword: boolean;
    createdAt: Date;
    updatedAt: Date;
    lastLoginAt: Date | null;
    artist: {
      id: string;
      slug: string;
      name: string;
    };
  }): ArtistSessionUser {
    return {
      id: artistAccount.id,
      email: artistAccount.email,
      name: artistAccount.name,
      artistId: artistAccount.artist.id,
      artistSlug: artistAccount.artist.slug,
      artistName: artistAccount.artist.name,
      mustChangePassword: artistAccount.mustChangePassword,
      createdAt: artistAccount.createdAt,
      updatedAt: artistAccount.updatedAt,
      lastLoginAt: artistAccount.lastLoginAt,
    };
  }
}

function normalizeEmail(value: string | undefined | null) {
  return value?.trim().toLowerCase() ?? "";
}
