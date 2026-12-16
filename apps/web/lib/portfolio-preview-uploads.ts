"use client";
type Entry={token:string;expires:number};
const scopes=new Map<string,WeakMap<File,Entry>>(),requests=new WeakMap<FormData,Array<{file:File;scope:string;ref:string}>>();
export function clearPreviewUploads(scope:string){scopes.delete(scope);}
export async function appendPortfolioImage(form:FormData,file:File,scope:string,preview:boolean,normalize:()=>Promise<Blob>){
  const cached=preview?scopes.get(scope)?.get(file):undefined;if(cached&&cached.expires>Date.now()+500)return cached.token;
  const index=form.getAll("images").length,ref=`upload:${index}`,body=await normalize();form.append("images",body,`image-${index}.image`);
  if(preview){const list=requests.get(form)??[];list.push({file,scope,ref});requests.set(form,list);}return ref;
}
export async function rememberPreviewUploads(form:FormData,response:Response){
  const pending=requests.get(form);if(!pending?.length||!response.ok)return;
  const value=await response.clone().json().catch(()=>null),uploads=value?.uploads;
  if(value?.version!==2||!uploads?.refs||!Number.isFinite(uploads.expiresAt)||uploads.expiresAt<=Date.now())return;
  for(const{file,scope,ref}of pending){const token=uploads.refs[ref];if(typeof token!=="string"||!/^preview-upload:[a-f0-9]{64}$/.test(token))continue;
    let files=scopes.get(scope);if(!files){files=new WeakMap();scopes.set(scope,files);}files.set(file,{token,expires:uploads.expiresAt});}
  while(scopes.size>64)scopes.delete(scopes.keys().next().value!);
}
