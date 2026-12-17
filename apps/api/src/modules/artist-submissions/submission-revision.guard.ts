import { CanActivate, ExecutionContext, HttpException, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { SubmissionRevisionsService } from "./submission-revisions.service";
@Injectable()
export class SubmissionRevisionGuard implements CanActivate {
  private readonly buckets=new Map<string,{count:number;expires:number}>();
  constructor(private readonly revisions: SubmissionRevisionsService) {}
  async canActivate(context:ExecutionContext) {
    const request=context.switchToHttp().getRequest<Request>(),now=Date.now();
    if(this.buckets.size>1000)for(const[key,value]of this.buckets)if(value.expires<=now)this.buckets.delete(key);
    const key=`${request.ip}:${request.path}`,old=this.buckets.get(key),bucket=old&&old.expires>now?old:{count:0,expires:now+60000};
    if(bucket.count>=(request.path.endsWith("resubmit")?6:30)||(!old&&this.buckets.size>=10000))throw new HttpException("Previše zahtjeva. Pokušaj ponovo za minut.",429);
    bucket.count++;this.buckets.set(key,bucket);
    // Reject invalid/expired links before Multer buffers any uploaded images.
    if(request.path.endsWith("resubmit"))await this.revisions.assertLink(String(request.headers["x-submission-revision-token"]??""));
    return true;
  }
}
