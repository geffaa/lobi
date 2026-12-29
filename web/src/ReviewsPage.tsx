import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { type Reviews, useData } from './data';
import { useText } from './i18n';

const COMPLAINT = 1, PRAISE = 2;
const has = (v: number | undefined, bit: number) => ((v ?? 0) & bit) !== 0;

export function ReviewsPage() {
  const { t } = useText();
  const topic = (name: string) => t.topics[name] ?? name;
  const { data, failed } = useData<Reviews>('reviews.json');
  const [aspect, setAspect] = useState(4);
  const [kind, setKind] = useState(COMPLAINT);

  const list = useRef<HTMLHeadingElement>(null);
  // On a phone the reviews sit below the chart, so bring them into view.
  const showList = () => {
    if (list.current && list.current.getBoundingClientRect().top > innerHeight * 0.8) list.current.scrollIntoView({ block: 'start' });
  };

  const rows = useMemo(() => data?.aspects.map((name, i) => ({
    name, i,
    bad: data.reviews.filter((r) => has(r.model[i], COMPLAINT)).length,
    good: data.reviews.filter((r) => has(r.model[i], PRAISE)).length,
  })).sort((a, b) => b.bad - a.bad), [data]);

  if (failed) return <p className="message">{t.reviewsFailed}</p>;
  if (!data || !rows) return <p className="message">{t.loadingReviews}</p>;

  const max = Math.max(...rows.flatMap((r) => [r.bad, r.good]));
  const shown = data.reviews.filter((r) => has(r.model[aspect], kind));
  return (
    <div className="reviews">
      <section className="summary">
        <h1>{t.mostComplaints(topic(rows[0]!.name))}</h1>
        <p className="why">{t.reviewsWhy(data.reviews.length)}</p>
        <div className="aspects" role="group" aria-label={t.byTopic}>
          <div className="aspect-head"><span>{t.complaints}</span><span /><span>{t.praise}</span></div>
          {rows.map((r) => (
            <div key={r.i} className="aspect">
              {([[COMPLAINT, r.bad, 'bad'], [PRAISE, r.good, 'good']] as const).map(([k, n, cls]) => (
                <button key={k} type="button" className={cls} aria-pressed={aspect === r.i && kind === k}
                  aria-label={`${topic(r.name)}: ${k === COMPLAINT ? t.complaintCount(n) : t.praiseCount(n)}`} onClick={() => { setAspect(r.i); setKind(k); showList(); }}>
                  <i style={{ width: `calc((100% - 2.75rem) * ${n / max})` }} /><span>{n}</span>
                </button>
              ))}
              <b>{topic(r.name)}</b>
            </div>
          ))}
        </div>
      </section>
      <section>
        <TryReview aspects={data.aspects} />
        <h2 ref={list}>{topic(data.aspects[aspect]!)}: {kind === COMPLAINT ? t.complaintCount(shown.length) : t.praiseCount(shown.length)}</h2>
        {shown.length === 0 && <p>{t.none}</p>}
        <ul className="quotes">
          {shown.map((r, i) => (
            <li key={i}>
              <p lang="id">{r.text}</p>
              {!has(r.label[aspect], kind) && <small>{t.mayBeWrong(t.words[r.label[aspect]!]!)}</small>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Needs the Python service, so it only appears when that is running. */
function TryReview({ aspects }: { aspects: string[] }) {
  const { t } = useText();
  const [ready, setReady] = useState(false);
  const [text, setText] = useState('Kamarnya bersih dan stafnya ramah, tapi wifi lemot dan AC bocor.');
  const [result, setResult] = useState<number[]>();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  useEffect(() => {
    if (import.meta.env.VITE_API === 'off') return; // published as static files
    fetch('./api/health').then((r) => (r.ok ? r.json() : undefined)).then((h) => setReady(h?.reviews === true), () => setReady(false));
  }, []);
  if (!ready) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState('busy');
    try {
      const r = await fetch('./api/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
      if (!r.ok) throw new Error();
      setResult((await r.json()).aspects);
      setState('idle');
    } catch { setState('failed'); }
  };
  const found = result?.map((v, i) => [aspects[i]!, v] as const).filter(([, v]) => v > 0);
  return (
    <form className="try" onSubmit={submit}>
      <label htmlFor="review"><h2>{t.tryTitle}</h2></label>
      <textarea id="review" lang="id" rows={3} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit" disabled={state === 'busy'}>{state === 'busy' ? t.reading : t.read}</button>
      <div role="status">
        {state === 'failed' && <p className="caution">{t.readFailed}</p>}
        {found && state === 'idle' && (found.length === 0
          ? <p>{t.noTopic}</p>
          : <ul className="found">{found.map(([name, v]) => <li key={name} className={has(v, COMPLAINT) ? 'bad' : 'good'}>{t.topics[name] ?? name}: {t.words[v]}</li>)}</ul>)}
      </div>
    </form>
  );
}
