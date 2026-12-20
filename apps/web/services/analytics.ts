import {apiFetch,buildQueryString} from './api';
export type AnalyticsRow=Record<string,string>&{day:string;total:string;feature:string;status:string;outcome:string;page:string};
export type AnalyticsResult={kind:string;from:string;to:string;zone:string;data:Record<string,AnalyticsRow[]>;capture:{queued:number;dropped:number;failures:number;written:number;peak:number;cooldown:boolean;retentionFailed?:boolean}};
export function analytics(kind:'users'|'features'|'visitors',token:string,query:Record<string,string>){return apiFetch<AnalyticsResult>('/admin/analytics/'+kind+buildQueryString(query),{headers:{Authorization:'Bearer '+token}})}
