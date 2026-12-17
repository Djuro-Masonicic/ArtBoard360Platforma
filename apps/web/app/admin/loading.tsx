export default function AdminLoading() {
  return <div role="status" aria-label="Učitavamo admin sekciju" className="space-y-6 motion-safe:animate-pulse">
    <div className="rounded-3xl bg-white p-7"><div className="mb-5 h-8 w-2/3 rounded-lg bg-[#eceef3]"/><div className="h-4 w-4/5 rounded-lg bg-[#f1f2f6]"/></div>
    <div className="rounded-3xl bg-white p-7">{[0,1,2,3].map(n=><div key={n} className="my-6 h-12 rounded-xl bg-[#f1f2f6]"/>)}</div>
    <span className="sr-only">Učitavamo admin sekciju…</span>
  </div>;
}
