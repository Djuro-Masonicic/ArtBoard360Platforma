import {createHmac,randomBytes} from "node:crypto";
import {GoneException} from "@nestjs/common";
const secret=randomBytes(32),assets=new Map<string,{scope:string;data:string;expires:number}>();let bytes=0;
export function retainPreviewUploads(uploads:ReadonlyMap<string,string>,scope:string) {
  const refs:Record<string,string>={},expiresAt=Date.now()+10*60_000;
  for(const [key,asset]of assets)if(asset.expires<Date.now()){bytes-=asset.data.length;assets.delete(key);}
  for(const [ref,data]of uploads){
    const token=createHmac("sha256",secret).update(scope).update(data).digest("hex");
    const old=assets.get(token);if(old)old.expires=expiresAt;
    else if(data.length<=8*1024*1024){
      while(assets.size&&(assets.size>=160||bytes+data.length>32*1024*1024)){const key=assets.keys().next().value!;bytes-=assets.get(key)!.data.length;assets.delete(key);}
      assets.set(token,{scope,data,expires:expiresAt});bytes+=data.length;
    }
    if(assets.has(token))refs[ref]=`preview-upload:${token}`;
  }
  return{refs,expiresAt};
}
export function previewUploadImage(ref:string,scope:string) {
  const token=/^preview-upload:([a-f0-9]{64})$/.exec(ref)?.[1],asset=token?assets.get(token):undefined;
  if(!asset||asset.scope!==scope||asset.expires<Date.now())throw new GoneException("Privremena slika je istekla. Pošalji sliku ponovo.");
  return asset.data;
}
