import Link from 'next/link';
import { requireAdminSession } from '@/lib/admin-session';
import { ApiError } from '@/services/api';
import { applicationLog, applicationLogs } from '@/services/application-logs';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';
const moduleNames = { http: 'API zahtjevi', generator: 'Generator', portfolio: 'Portfolio', qr: 'QR kartice', storage: 'Skladište', email: 'Email', auth: 'Pristup nalogu', worker: 'Pozadinski poslovi', admin: 'Administracija', runtime: 'Aplikacija' };
const date = (value: string) => new Intl.DateTimeFormat('sr-Latn-ME', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Podgorica' }).format(new Date(value));
type Params = Record<string, string | string[] | undefined>;
export default async function ApplicationLogsPage({ searchParams }: { searchParams?: Promise<Params> }) {
  const { token } = await requireAdminSession();
  const params = await searchParams ?? {};
  const text = (key: string) => typeof params[key] === 'string' ? params[key] as string : undefined;
  const query = Object.fromEntries(['from', 'to', 'module', 'level', 'requestId', 'cursor'].map(key => [key, text(key)]));
  // A pinned range travels with the cursor; pagination never drifts with the clock.
  if (!query.to) query.to = new Date().toISOString();
  if (!query.from) {
    const days = text('days') === '7' ? 7 : text('days') === '30' ? 30 : 1;
    const end = new Date(query.to).getTime();
    if (Number.isFinite(end)) query.from = new Date(end - days * 86_400_000).toISOString();
  }
  const href = (changes: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...query, ...changes })) if (value) search.set(key, value);
    return '/admin/application-logs?' + search.toString();
  };
  let response, detail;
  try {
    response = await applicationLogs(token, query);
    const id = text('event');
    if (id) detail = await applicationLog(token, id);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 503;
    return <section className={styles.page}><header className={styles.card}><p className={styles.eyebrow}>Administracija</p><h1>Aplikativne greške</h1><p>{status === 403 ? 'Pregled je isključen ili nemaš dodijeljeno pravo pristupa.' : status === 429 ? 'Dostignut je limit pregleda. Pokušaj ponovo za minut.' : status === 400 || status === 404 ? 'Filter ili izabrani zapis nije važeći.' : 'Evidencija trenutno nije dostupna. Provjeri migraciju i vezu sa bazom.'}</p><Link className={styles.button} href="/admin/application-logs" prefetch={false}>Osvježi pregled</Link></header></section>;
  }
  const capture = response.capture;
  return <div className={styles.page}>
    <header className={styles.card}>
      <p className={styles.eyebrow}>Dijagnostika aplikacije</p><h1>Aplikativne greške</h1>
      <p>Zabilježene greške i upozorenja. Vrijeme je prikazano za Crnu Goru.</p>
      <p className={styles.notice}>Best-effort evidencija: prekidi i padovi procesa mogu ostaviti nezabilježene događaje. Prihvatanje emaila ne potvrđuje isporuku.</p>
      <div className={styles.status} role="status"><span>{capture.cooldown ? 'Upis je privremeno zaustavljen' : 'Prikupljanje je uključeno'}</span><span>Na čekanju: {capture.queued}</span><span>Odbačeno iz reda: {capture.dropped}</span><span>Odbačeno iz konzole: {capture.stdoutDropped}</span>{capture.retentionFailed ? <strong>Čišćenje stare evidencije nije uspjelo.</strong> : null}</div>
    </header>
    <section className={styles.card} aria-label="Filteri grešaka">
      <form className={styles.filters} method="get">
        <label>Period<select name="days" defaultValue={String(Math.round((+new Date(response.to) - +new Date(response.from)) / 86_400_000))}><option value="1">Posljednja 24 sata</option><option value="7">Posljednjih 7 dana</option><option value="30">Posljednjih 30 dana</option></select></label>
        <label>Oblast<select name="module" defaultValue={query.module ?? ''}><option value="">Sve oblasti</option>{Object.entries(moduleNames).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <label>Nivo<select name="level" defaultValue={query.level ?? ''}><option value="">Greške i upozorenja</option><option value="ERROR">Greške</option><option value="WARN">Upozorenja</option></select></label>
        <label>ID zahtjeva<input name="requestId" defaultValue={query.requestId} placeholder="UUID zahtjeva" maxLength={36} autoComplete="off"/></label>
        <button className={styles.button} type="submit">Primijeni</button>
      </form>
    </section>
    {detail ? <section className={styles.card} aria-labelledby="log-detail-title"><div className={styles.heading}><h2 id="log-detail-title">Detalji događaja</h2><Link href={href({ event: undefined })} prefetch={false}>Zatvori detalje</Link></div><p>{detail.message}</p><dl className={styles.details}>{Object.entries({ 'Vrijeme (UTC)': detail.occurredAt, 'Događaj': detail.eventName, 'Kod': detail.errorCode, 'ID zahtjeva': detail.requestId, 'ID posla / korelacije': detail.correlationId, 'ID entiteta': detail.entityId, 'Tip naloga': detail.actorType, 'ID naloga': detail.actorId, 'Pokušaj': detail.attempt, 'Trajanje (ms)': detail.durationMs, 'Verzija aplikacije': detail.release, 'Fingerprint': detail.fingerprint }).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value ?? '—'}</dd></div>)}</dl>{detail.metadata ? <pre className={styles.metadata}>{JSON.stringify(detail.metadata, null, 2)}</pre> : null}</section> : null}
    <section className={styles.card} aria-labelledby="logs-title">
      <div className={styles.heading}><h2 id="logs-title">Evidencija</h2><span>{date(response.from)} – {date(response.to)}</span></div>
      {!response.items.length ? <p className={styles.empty}>Nema zabilježenih grešaka za izabrani period i filtere.</p> : <ul className={styles.list}>{response.items.map(item => <li key={item.id}>
        <div className={styles.row}><span className={item.level === 'ERROR' ? styles.error : styles.warning}>{item.level === 'ERROR' ? 'Greška' : 'Upozorenje'}</span><time dateTime={item.occurredAt}>{date(item.occurredAt)}</time><span>{moduleNames[item.module as keyof typeof moduleNames] ?? item.module}</span></div>
        <h3><Link href={href({ event: item.id })} prefetch={false}>{item.message}</Link></h3><p>{item.eventName} · {item.errorCode}</p>{item.requestId ? <small>ID zahtjeva: <code>{item.requestId}</code></small> : null}
      </li>)}</ul>}
      <nav className={styles.pagination} aria-label="Stranice evidencije"><Link href={href({ cursor: undefined, event: undefined })} prefetch={false}>Početak liste</Link>{response.nextCursor ? <Link className={styles.button} href={href({ cursor: response.nextCursor, event: undefined })} prefetch={false}>Stariji događaji →</Link> : <span>Kraj izabranog perioda</span>}</nav>
    </section>
  </div>;
}
