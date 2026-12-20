import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { supportsSvg, promotionTextIssues, type PromotionConfig, type PromotionSource } from '@artboard/promotion-renderer';
import { generateSvgPromotion, svgPromotionAvailable, usesSvgPromotion } from './promotion-svg.generator';
import { R2StorageService } from '../../storage/r2-storage.service';
export type PromotionSnapshot = {config:PromotionConfig;source:PromotionSource;rendererVersion:number};
@Injectable()
export class PromotionGenerator {
  constructor(private readonly r2:R2StorageService) {}
  // Response field retained for old clients; no browser executable is located.
  get capabilities() { return {svgClassic:svgPromotionAvailable(),svg:svgPromotionAvailable(),chromium:false}; }
  get available() { return svgPromotionAvailable(); }
  availableFor(config:PromotionConfig,source?:PromotionSource) { return supportsSvg(config,source) && this.available; }
  async generate(snapshot:PromotionSnapshot,onSlide:(body:Buffer,slide:number)=>Promise<void>,signal?:AbortSignal) {
    signal?.throwIfAborted();
    const issues = promotionTextIssues(snapshot.config,snapshot.source);
    if (issues.length) throw new BadRequestException(issues.map(issue=>issue.message).join(' '));
    if (!usesSvgPromotion(snapshot)) throw new BadRequestException('Ova ranija verzija objave nije podrzana za ponovno generisanje. Preuzmi vec generisane fajlove iz istorije.');
    if (!this.available) throw new ServiceUnavailableException('Fontovi Generatora nijesu dostupni.');
    const source = JSON.parse(JSON.stringify(snapshot.source)) as PromotionSource;
    for (const work of source.works) { signal?.throwIfAborted(); work.imageUrl = await this.r2.readQrSourceImage(work.imageUrl,4500); }
    if (source.avatar) { signal?.throwIfAborted(); source.avatar = await this.r2.readQrSourceImage(source.avatar); }
    await generateSvgPromotion({...snapshot,source},onSlide,signal);
  }
}
