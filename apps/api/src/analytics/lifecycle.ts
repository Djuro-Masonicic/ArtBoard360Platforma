let drain:(()=>Promise<void>)|undefined;
export function registerAnalyticsDrain(next:()=>Promise<void>){drain=next}
export async function drainAnalytics(){await drain?.();drain=undefined}
