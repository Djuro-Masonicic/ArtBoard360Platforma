import { createHash, createHmac, randomBytes } from "node:crypto";
import { ForbiddenException, GoneException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { buildPortfolioDocumentPlan, getMinimalDesign } from "@artboard/portfolio-document-plan";
import { generatePortfolioPdf } from "./portfolio-pdf.generator";
import { portfolioScreenPreview } from "./portfolio-live-preview";
import {retainPreviewUploads} from "./portfolio-preview-uploads";

type Project = Parameters<typeof generatePortfolioPdf>[0];
type Plan = ReturnType<typeof buildPortfolioDocumentPlan<Project["artworks"][number], NonNullable<Project["collections"]>[number]>>;
type Segment = { key: string; layoutKey: string; logical: number; offset: number; count: number; kind: string; watermarked: boolean };
type Document = { project: Project; scope: string; expires: number; size: number };
type Capability = { document: string; scope: string; segment: Segment; within: number; expires: number };
type Pixels = { pages: Array<{ buffer: Buffer; width: number; height: number }>; expires: number; size: number };
const TTL = 10 * 60_000, MAX_DOC_BYTES = 64 * 1024 * 1024, MAX_PIXEL_BYTES = 32 * 1024 * 1024;
const secret = randomBytes(32), documents = new Map<string, Document>(), capabilities = new Map<string, Capability>();
const layouts = new Map<string, { count: number; kinds:string[]; expires: number }>(), pixels = new Map<string, Pixels>();
const pendingLayouts = new Map<string, Promise<number>>(), pendingPixels = new Map<string, Promise<Pixels>>();
const pdfs = new Map<string, {buffer:Buffer;expires:number}>(), pendingPdfs=new Map<string,Promise<Buffer>>();
let pdfBytes=0;
let documentBytes = 0, pixelBytes = 0, active = 0;
const waiting: Array<() => void> = [];
async function permit<T>(job: () => Promise<T>): Promise<T> {
  if (active >= 2) {
    if (waiting.length >= 24) throw new ServiceUnavailableException("Pregled se trenutno obrađuje. Pokušaj ponovo.");
    await new Promise<void>(resolve => waiting.push(resolve));
  } else active++;
  try { return await job(); } finally { const next = waiting.shift(); if (next) next(); else active--; }
}
function stable(value: unknown) {
  return JSON.stringify(value, (key, item) => {
    if (["revision", "createdAt", "updatedAt", "access", "versions", "payments", "artistAccount", "counts"].includes(key)) return undefined;
    return item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))) : item;
  });
}
const hash = (value: unknown) => createHash("sha256").update(stable(value)).digest("hex");
const pick = (p: any, keys: string[]) => Object.fromEntries(keys.map(k=>[k,p?.[k]]));
const profileKeys = ["discipline","dateOfBirth","biography","artistStatement","motto","mottoAuthor","email","phone","websiteUrl","instagramUrl","behanceUrl","artboardProfileUrl","profileImageUrl","coverImageUrl"];

/** Conservative dependencies: shared footers and physical offsets are part of
 * every segment. Legacy/mixed templates use the entire snapshot as a fallback. */
function dependency(project: Project, plan: Plan, logical: number, scope: string, year: number) {
  if(logical<0)return{scope,year,project};
  const page = plan.pages[logical]!, p: any = project, minimal = getMinimalDesign(project);
  const common = { scope, year, ...pick(p,["template","language","pageFormat","fontStyle","includeBranding","includePrices","artistName","location","collectionSchemaVersion"]),
    style: minimal.style, design: pick(p.designConfig,["mode","pages","footer"]) };
  if (p.template !== "INSTITUTIONAL_MINIMAL" || p.designConfig?.mode === "CUSTOM") return { common, page, project };
  const group = plan.groups.find(g=>page.kind==="collection" ? (g.collection?.id ?? null)===page.collectionId : page.kind==="artwork" && g.artworks.some(w=>w.id===page.artworkId));
  const legacy = pick(p,["collectionName","collectionDescription","collectionYear","collectionCoverUrl"]);
  if (page.kind==="cover") return { common, kind:page.kind, minimal,
    ...pick(p,["discipline","profileImageUrl","coverImageUrl","artboardProfileUrl","websiteUrl","behanceUrl","instagramUrl"]),
    profileSummary:[Boolean(p.biography?.trim()),Boolean(p.motto?.trim()),Boolean(p.artistStatement?.trim())],selection:plan.documentSelection,
    first:plan.selectedArtworks[0]?.imageUrl, artworks:plan.artworkCount, collections:plan.collectionCount, cv:plan.pages.some(p=>p.kind==="cv") };
  if (page.kind==="profile") return { common, kind:page.kind, ...pick(p,profileKeys) };
  if (page.kind==="cv") return { common, kind:page.kind, cv:p.cvSections };
  if (page.kind==="contact") return { common, kind:page.kind,
    ...pick(p,["email","phone","websiteUrl","instagramUrl","behanceUrl","artboardProfileUrl","profileImageUrl","coverImageUrl"]), qr:minimal.qrUrl, first:plan.selectedArtworks[0]?.imageUrl };
  if (page.kind==="featured") return { common, kind:page.kind, images:plan.featuredArtworks.map(w=>({id:w.id,imageUrl:(w as any).imageUrl})) };
  if (page.kind==="collection") return { common, kind:page.kind, legacy, collection:group?.collection, count:group?.artworks.length,
    images:group?.artworks.slice(0,3).map(w=>({id:w.id,imageUrl:(w as any).imageUrl})) };
  const work = group?.artworks.find(w=>w.id===(page as any).artworkId);
  return { common, kind:page.kind, discipline:p.discipline, work, collection:pick(group?.collection,["id","title","year"]),
    legacy:pick(p,["collectionName","collectionYear"]), rank:group?.artworks.indexOf(work! as any), total:group?.artworks.length };
}
function removeDocument(key: string) { const value=documents.get(key); if(value){documentBytes-=value.size;documents.delete(key);} }
function removePixels(key: string) { const value=pixels.get(key); if(value){pixelBytes-=value.size;pixels.delete(key);} }
function prune() {
  const now=Date.now();
  for(const [key,v] of documents)if(v.expires<now)removeDocument(key);
  for(const [key,v] of pixels)if(v.expires<now)removePixels(key);
  for(const [key,v] of layouts)if(v.expires<now)layouts.delete(key);
  for(const [key,v] of capabilities)if(v.expires<now)capabilities.delete(key);
  for(const [key,v] of pdfs)if(v.expires<now){pdfBytes-=v.buffer.length;pdfs.delete(key);}
}
async function countSegment(project: Project, logical: number, offset: number, key: string) {
  const cached=layouts.get(key); if(cached && cached.expires>Date.now())return cached.count;
  let pending=pendingLayouts.get(key);
  if(!pending){
    pending=permit(async()=>{
      let count=0,kinds:string[]=[];
      await generatePortfolioPdf(project,{logicalPage:logical<0?undefined:logical,pageOffset:offset,layoutOnly:true,onPageCount:n=>{count=n;},onPageKinds:v=>{kinds=v;}});
      if(count<1||count>120)throw new ServiceUnavailableException("Raspored pregleda nije dostupan.");
      layouts.set(key,{count,kinds,expires:Date.now()+TTL});while(layouts.size>2000)layouts.delete(layouts.keys().next().value!);
      return count;
    }).finally(()=>pendingLayouts.delete(key));pendingLayouts.set(key,pending);
  }
  return pending;
}

/** Returns positions and opaque IMAGE capabilities only. No PDF bytes or URLs. */
export async function portfolioPagedPreview(project: Project, scope: string, detailed=false, uploads:ReadonlyMap<string,string>=new Map(), watermarked=true) {
  const started=performance.now();prune();
  // The authenticated service supplies this policy; guest snapshots cannot opt out.
  watermarked = scope === "guest" || watermarked;
  const plan=buildPortfolioDocumentPlan(project);if(!plan.pages.length)throw new ServiceUnavailableException("Izaberi sadržaj za pregled.");
  const year=new Date((project as any).updatedAt ?? (project as any).createdAt ?? Date.now()).getFullYear();
  const documentKey=hash({scope,year,project,watermarked}), size=Buffer.byteLength(stable(project));
  const expires=Date.now()+TTL;
  if(size>32*1024*1024)throw new ServiceUnavailableException("Dokument je prevelik za pregled.");
  if(!documents.has(documentKey)) {
    while(documents.size && (documents.size>=32||documentBytes+size>MAX_DOC_BYTES))removeDocument(documents.keys().next().value!);
    documents.set(documentKey,{project,scope,expires,size});documentBytes+=size;
  }else{documents.get(documentKey)!.expires=expires;}
  let offset=0;const segments:Segment[]=[];
  const config:any=project.designConfig;
  const segmented=project.template==="INSTITUTIONAL_MINIMAL"&&config?.mode!=="CUSTOM"&&(!config?.pages||Object.values(config.pages).every(v=>v==="INSTITUTIONAL_MINIMAL"));
  for(const logical of segmented?plan.pages.map((_,i)=>i):[-1]){
    const layoutKey=hash({version:1,dependency:dependency(project,plan,logical,scope,year),offset});
    const count=await countSegment(project,logical,offset,layoutKey);
    segments.push({layoutKey,key:hash({layoutKey,watermark:watermarked?"pattern":"none"}),watermarked,logical,offset,count,kind:plan.pages[logical]?.kind??"cover"});offset+=count;
    if(offset>120)throw new ServiceUnavailableException("Dokument ima previše stranica za pregled.");
  }
  const width=640,height=Math.ceil(project.pageFormat==="US_LETTER"?640*792/612:640*841.89/595.28);
  const pages=[];const pageKinds:string[]=[];
  for(const segment of segments)for(let within=0;within<segment.count;within++){
    const token=createHmac("sha256",secret).update(`${scope}:${segment.key}:${within}`).digest("hex");
    capabilities.set(token,{document:documentKey,scope,segment,within,expires});
    while(capabilities.size>4096)capabilities.delete(capabilities.keys().next().value!);
    const src=scope==="guest"?`/api/portfolio-commerce/guest/preview-pages/${token}`:`/api/portfolio-editor/preview-page?token=${token}`;
    pages.push({src,width,height});pageKinds.push(layouts.get(segment.layoutKey)?.kinds[within]??segment.kind);
  }
  const value={version:2,kind:"portfolio-screen-preview",watermarked,pageCount:pages.length,pageKinds,pages,expiresAt:expires,uploads:retainPreviewUploads(uploads,scope)};
  return {buffer:Buffer.from(JSON.stringify(value)),count:pages.length,pageCount:pages.length,contentType:"application/json",watermarked,
    serverTiming:`preview_layout;dur=${(performance.now()-started).toFixed(1)}`};
}

export async function portfolioPreviewPage(token: string, scope: string, allowUnwatermarked=false) {
  const started=performance.now();if(!/^[a-f0-9]{64}$/.test(token))throw new NotFoundException();prune();
  const cap=capabilities.get(token);if(!cap||cap.scope!==scope)throw new NotFoundException("Pregled nije dostupan ovom korisniku.");
  if(!cap.segment.watermarked && (scope === "guest" || !allowUnwatermarked))throw new ForbiddenException("Premium pregled više nije dostupan. Osvježi pregled.");
  const pixelKey=`${cap.segment.key}:${cap.within}`;
  let result=pixels.get(pixelKey),cached=Boolean(result),renderMs=0,rasterMs=0;
  if(!result){
    const document=documents.get(cap.document);if(!document||document.scope!==scope)throw new GoneException("Pregled je istekao. Osvježi pregled.");
    let pending=pendingPixels.get(pixelKey);
    if(!pending){
      pending=(async()=>{
        let pdf=pdfs.get(cap.segment.key)?.buffer;
        if(!pdf){
          let generation=pendingPdfs.get(cap.segment.key);
          if(!generation){generation=permit(async()=>{
            let count=0;const at=performance.now();
            const buffer=await generatePortfolioPdf(document.project,{logicalPage:cap.segment.logical<0?undefined:cap.segment.logical,pageOffset:cap.segment.offset,watermark:cap.segment.watermarked,
              watermarkPattern:cap.segment.watermarked,onPageCount:n=>{count=n;}});
            renderMs=performance.now()-at;
            if(count!==cap.segment.count){layouts.delete(cap.segment.layoutKey);throw new ServiceUnavailableException("Raspored je promijenjen. Osvježi pregled.");}
            while(pdfs.size&&(pdfs.size>=256||pdfBytes+buffer.length>16*1024*1024)){const key=pdfs.keys().next().value!;pdfBytes-=pdfs.get(key)!.buffer.length;pdfs.delete(key);}
            if(buffer.length<=16*1024*1024){pdfs.set(cap.segment.key,{buffer,expires:Date.now()+TTL});pdfBytes+=buffer.length;}
            return buffer;
          }).finally(()=>pendingPdfs.delete(cap.segment.key));pendingPdfs.set(cap.segment.key,generation);}
          pdf=await generation;
        }
        return permit(async()=>{
        const rasterAt=performance.now(),screen=await portfolioScreenPreview(pdf!,cap.segment.watermarked,undefined,[cap.within+1]);rasterMs=performance.now()-rasterAt;
        const data=JSON.parse(screen.buffer.toString());
        const pages=data.pages.map((p:any)=>({buffer:Buffer.from(p.src.split(",")[1],"base64"),width:p.width,height:p.height}));
        const entry:Pixels={pages,expires:Date.now()+TTL,size:pages.reduce((n:number,p:any)=>n+p.buffer.length,0)};
        while(pixels.size&&(pixels.size>=512||pixelBytes+entry.size>MAX_PIXEL_BYTES))removePixels(pixels.keys().next().value!);
        if(entry.size<=MAX_PIXEL_BYTES){pixels.set(pixelKey,entry);pixelBytes+=entry.size;}
        return entry;
        });
      })().finally(()=>pendingPixels.delete(pixelKey));pendingPixels.set(pixelKey,pending);
    }
    result=await pending;
  }
  const page=result.pages[0];if(!page)throw new NotFoundException();
  const watermarked=cap.segment.watermarked;
  return {...page,watermarked,contentType:"image/jpeg",serverTiming:`preview_cache;desc="${cached?"hit":"miss"}", preview_pdf;dur=${renderMs.toFixed(1)}, preview_raster;dur=${rasterMs.toFixed(1)}, preview_total;dur=${(performance.now()-started).toFixed(1)}`};
}
