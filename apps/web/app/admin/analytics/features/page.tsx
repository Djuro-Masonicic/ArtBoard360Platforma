import {AdminAnalytics} from '@/components/admin-analytics';
export const dynamic='force-dynamic';
export default function Page(props:{searchParams?:Promise<Record<string,string|string[]|undefined>>}){return <AdminAnalytics kind="features" {...props}/>}
