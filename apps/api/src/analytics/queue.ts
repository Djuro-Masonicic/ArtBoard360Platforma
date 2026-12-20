import type { AnalyticsInput } from './capture';
/** Separate from operational errors; bounded, lossy and never a business outbox. */
export class AnalyticsQueue {
  private rows:AnalyticsInput[]=[]; private active?:Promise<void>; private closed=false; private until=0;
  dropped=0; failures=0; written=0; peak=0;
  constructor(private write:(rows:AnalyticsInput[])=>Promise<void>,private now=Date.now){}
  add(row:AnalyticsInput){if(this.closed || this.now()<this.until || this.rows.length>=512){this.dropped++;return}this.rows.push(row);this.peak=Math.max(this.peak,this.rows.length)}
  status(){return{queued:this.rows.length,dropped:this.dropped,failures:this.failures,written:this.written,peak:this.peak,cooldown:this.now()<this.until}}
  flush():Promise<void>{
    if(this.active)return this.active;
    if(!this.rows.length || this.now()<this.until)return Promise.resolve();
    const rows=this.rows.splice(0,50);
    this.active=Promise.resolve().then(()=>this.write(rows)).then(()=>{this.written+=rows.length}).catch(()=>{this.failures++;this.dropped+=rows.length+this.rows.length;this.rows=[];this.until=this.now()+30000}).finally(()=>{this.active=undefined});
    return this.active;
  }
  async close(){this.closed=true;if(this.active)await this.active;else await this.flush();this.dropped+=this.rows.length;this.rows=[]}
}
