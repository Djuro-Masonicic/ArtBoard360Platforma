import {timingSafeEqual} from 'node:crypto';
import {json,type Request,type Response,type NextFunction} from 'express';
import {analyticsConfig} from './config';
const parse=json({limit:512,type:'application/json'});
/** Mounted before the general body parser: no unauthorized large JSON parsing. */
export function analyticsIngress(request:Request,response:Response,next:NextFunction){
 const secret=analyticsConfig.secret,value=request.get('x-artboard-analytics')||'';
 if(!analyticsConfig.visitors || !secret || Buffer.byteLength(value)!==Buffer.byteLength(secret) || !timingSafeEqual(Buffer.from(value),Buffer.from(secret))){response.status(403).end();return}
 if(!request.is('application/json')){response.status(415).end();return}
 parse(request,response,(error?:unknown)=>{if(error){response.status((error as {type?:string}).type==='entity.too.large'?413:400).end();return}next()});
}
