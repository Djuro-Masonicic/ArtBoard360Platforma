"use client";
export type PreviewImage = {src:string;width:number;height:number};
export type PreviewDocument = {version:1|2;kind:"portfolio-screen-preview";watermarked:boolean;pageCount:number;pages:PreviewImage[];pageKinds?:string[];expiresAt?:number};
export function isProtectedPreviewUrl(src:string) {
  return /^\/api\/portfolio-editor\/preview-page\?token=[a-f0-9]{64}$/.test(src)||/^\/api\/portfolio-commerce\/guest\/preview-pages\/[a-f0-9]{64}$/.test(src);
}
export function parsePreviewDocument(value:any):PreviewDocument {
  if(value?.kind!=="portfolio-screen-preview"||![1,2].includes(value.version)||typeof value.watermarked!=="boolean"||!Number.isInteger(value.pageCount)||value.pageCount<1||value.pageCount>120||!Array.isArray(value.pages)||value.pages.length!==value.pageCount||
    value.pages.some((p:any)=>typeof p.src!=="string"||!(p.width>0&&p.width<=640&&p.height>0&&p.height<=920)||!(value.version===2?isProtectedPreviewUrl(p.src):/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.src))))throw Error("Neispravan pregled portfolija.");
  if(value.version===2&&(!Number.isFinite(value.expiresAt)||value.expiresAt<=Date.now()))throw Error("Pregled je istekao.");
  if(value.version===2&&!value.watermarked&&value.pages.some((p:PreviewImage)=>p.src.startsWith("/api/portfolio-commerce/guest/")))throw Error("Gost pregled mora imati vodeni žig.");
  if(value.pageKinds&&(!Array.isArray(value.pageKinds)||value.pageKinds.length!==value.pageCount||value.pageKinds.some((k:any)=>!["cover","profile","featured","collection","artwork","cv","contact"].includes(k))))throw Error("Neispravan raspored pregleda.");
  return value;
}
const documents=new Map<string,{value:PreviewDocument;bytes:number}>();let documentBytes=0;
export function cachedPreview(key:string) {const item=documents.get(key);if(!item)return; if(item.value.expiresAt&&item.value.expiresAt<=Date.now()+500){forgetPreview(key);return;} return item.value;}
export function forgetPreview(key?:string) {if(key===undefined){documents.clear();documentBytes=0;return;}const old=documents.get(key);if(old){documentBytes-=old.bytes;documents.delete(key);}}
export function cachePreview(key:string,value:PreviewDocument) {forgetPreview(key);const bytes=JSON.stringify(value).length;documents.set(key,{value,bytes});documentBytes+=bytes;while(documents.size>64||documentBytes>12*1024*1024)forgetPreview(documents.keys().next().value!);}

const images=new Map<string,{url:string;bytes:number;expires:number}>();let imageBytes=0,active=0;const waiting:Array<()=>void>=[];
export async function loadPreviewImage(src:string,signal:AbortSignal) {
  if(!isProtectedPreviewUrl(src))throw Error("Neispravna stranica pregleda.");
  const old=images.get(src);if(old&&old.expires>Date.now())return old.url;
  if(old){URL.revokeObjectURL(old.url);imageBytes-=old.bytes;images.delete(src);}
  if(active>=2)await new Promise<void>(resolve=>waiting.push(resolve));else active++;
  try {
    signal.throwIfAborted();
    // Another observer may have loaded the same page while this request waited.
    const cached=images.get(src);if(cached&&cached.expires>Date.now())return cached.url;
    const response=await fetch(src,{cache:"no-store",signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])});
    if(!response.ok){const e=new Error("Stranica pregleda nije dostupna.") as Error&{expired?:boolean};e.expired=[401,403,404,410].includes(response.status);throw e;}
    const marked=response.headers.get("X-Portfolio-Watermarked");
    if(!response.headers.get("Content-Type")?.startsWith("image/jpeg")||!["true","false"].includes(marked??"")||(marked==="false"&&src.startsWith("/api/portfolio-commerce/guest/")))throw Error("Neispravna stranica pregleda.");
    const blob=await response.blob();if(blob.size>1024*1024)throw Error("Stranica pregleda je prevelika.");
    const concurrent=images.get(src);if(concurrent&&concurrent.expires>Date.now())return concurrent.url;
    const entry={url:URL.createObjectURL(blob),bytes:blob.size,expires:Date.now()+5*60_000};images.set(src,entry);imageBytes+=entry.bytes;
    while(images.size>160||imageBytes>16*1024*1024){const key=images.keys().next().value!,item=images.get(key)!;URL.revokeObjectURL(item.url);imageBytes-=item.bytes;images.delete(key);}
    return entry.url;
  }finally{const next=waiting.shift();if(next)next();else active--;}
}

/** Each observer sees the actual viewport, including nested scroll clipping.
 * One short margin preloads the next page, never the whole document/gallery. */
export function observePreviewImages(root:Element,onExpired?:()=>void) {
  const controllers=new Map<HTMLImageElement,AbortController>(),observed=new Set<HTMLImageElement>();let live=true,expired=false;
  const load=async(img:HTMLImageElement)=>{
    if(!live||(root!==img&&!root.contains(img)))return;
    const src=img.dataset.previewUrl!;if(img.dataset.previewLoaded===src||controllers.has(img))return;
    const controller=new AbortController();controllers.set(img,controller);img.dataset.previewBusy="true";
    try{const url=await loadPreviewImage(src,controller.signal);if(live&&!controller.signal.aborted){img.src=url;img.dataset.previewLoaded=src;delete img.dataset.previewError;}}
    catch(e){if(live&&!controller.signal.aborted){img.dataset.previewError="true";if((e as Error&{expired?:boolean}).expired&&!expired){expired=true;onExpired?.();}}}
    finally{if(controllers.get(img)===controller){controllers.delete(img);delete img.dataset.previewBusy;}}
  };
  const observer=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(entries=>{for(const item of entries)if(item.isIntersecting){const img=item.target as HTMLImageElement;observer!.unobserve(img);observed.delete(img);void load(img);}},{rootMargin:"200px",threshold:0}):null;
  const refresh=()=>{
    if(!live)return;
    expired=false;
    const nodes=new Set(root instanceof HTMLImageElement?[root]:root.querySelectorAll<HTMLImageElement>("img[data-preview-url]"));
    for(const img of observed)if(!nodes.has(img)){observer?.unobserve(img);observed.delete(img);}
    for(const [img,c]of controllers)if(!nodes.has(img)){c.abort();controllers.delete(img);delete img.dataset.previewBusy;}
    for(const img of nodes)if(img.dataset.previewLoaded!==img.dataset.previewUrl&&!controllers.has(img)&&!observed.has(img)){
      if(observer){observed.add(img);observer.observe(img);}else void load(img);
    }
  };
  refresh();
  return Object.assign(()=>{live=false;observer?.disconnect();observed.clear();for(const c of controllers.values())c.abort();controllers.clear();},{refresh});
}
