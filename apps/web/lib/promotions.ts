import { normalizeConfig, type PromotionConfig, type PromotionSource, type PromotionUsage } from '@artboard/promotion-renderer';
// Only upgrade editable drafts. Historical generation snapshots must retain
// their original fit. Older controls persisted contain as their default, so a
// versioned choice distinguishes those settings from new deliberate choices.
export function promotionEditorConfig(config:PromotionConfig):PromotionConfig {
  config=normalizeConfig(config);
  if(!config.artworkEdits?.some(edit=>edit.crop&&edit.crop.fitVersion!==1))return config;
  return {...config,artworkEdits:config.artworkEdits.map(edit=>edit.crop&&edit.crop.fitVersion!==1
    ?{...edit,crop:{...edit.crop,fit:edit.crop.fit==='contain'?'cover':edit.crop.fit,fitVersion:1}}
    :edit)};
}
export type PromotionVersion={id:string;status:'QUEUED'|'PROCESSING'|'READY'|'FAILED';versionNumber:number;config:PromotionConfig;contentKey:string;design:{template:string;version:string;color:string;slides:number};createdAt:string;completedAt:string|null;errorCode:string|null;downloadCount:number};
export type PromotionData={source:PromotionSource;theme:'light'|'dark';draft:{config:PromotionConfig;revision:number;savedAt:string|null};usage:PromotionUsage;available:boolean;renderers?:{svgClassic:boolean;svg?:boolean;chromium:boolean};history:{items:PromotionVersion[];total:number;page:number;totalPages:number}};
