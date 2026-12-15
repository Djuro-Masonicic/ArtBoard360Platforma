import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Req, UseGuards } from "@nestjs/common";
import { Equals, IsString, IsUUID, Matches } from "class-validator";
import { ArtistAuthGuard, type ArtistRequest } from "../auth/artist-auth.guard";
import { GuestProcessingGuard } from "../portfolio-projects/portfolio-commerce.controller";
import { PremiumCardService } from "./premium-card.service";

class CardRemovalDto {
  @IsUUID() operationKey!: string;
  @IsString() @Matches(/^[a-f0-9]{64}$/) cardId!: string;
  @Equals(true) consent!: boolean;
}
@Controller("artist-subscriptions/billing/card-removals")
@UseGuards(ArtistAuthGuard)
export class PremiumCardController {
  constructor(private readonly cards: PremiumCardService) {}
  @Post()
  @UseGuards(GuestProcessingGuard)
  @Header("Cache-Control", "private, no-store")
  remove(@Req() r: ArtistRequest, @Body() dto: CardRemovalDto) { return this.cards.remove(r.artistUser!.id, dto.operationKey, dto.cardId, dto.consent); }
  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  status(@Req() r: ArtistRequest, @Param("id", ParseUUIDPipe) id: string) { return this.cards.status(r.artistUser!.id, id); }
}
