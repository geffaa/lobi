import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { type Reviews, useData } from './data';

const COMPLAINT = 1, PRAISE = 2;
const has = (v: number | undefined, bit: number) => ((v ?? 0) & bit) !== 0;
const word = (v: number) => ['not mentioned', 'complaint', 'praise', 'both'][v];

export function ReviewsPage() {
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

  if (failed) return <p className="message">The reviews could not be loaded. Check your connection and reload the page.</p>;
  if (!data || !rows) return <p className="message">Loading reviews</p>;

  const max = Math.max(...rows.flatMap((r) => [r.bad, r.good]));
  const shown = data.reviews.filter((r) => has(r.model[aspect], kind));
  return (
    <div className="reviews">
      <section className="summary">
        <h1>{rows[0]!.name} draws the most complaints</h1>
        <p className="why">What {data.reviews.length} Indonesian guest reviews say about ten parts of a stay. Select a bar to read the reviews behind it.</p>
        <div className="aspects" role="group" aria-label="Complaints and praise by topic">
          <div className="aspect-head"><span>Complaints</span><span /><span>Praise</span></div>
          {rows.map((r) => (
            <div key={r.i} className="aspect">
              {([[COMPLAINT, r.bad, 'bad'], [PRAISE, r.good, 'good']] as const).map(([k, n, cls]) => (
                <button key={k} type="button" className={cls} aria-pressed={aspect === r.i && kind === k}
                  aria-label={`${r.name}: ${n} ${k === COMPLAINT ? 'complaints' : 'reviews with praise'}`} onClick={() => { setAspect(r.i); setKind(k); showList(); }}>
                  <i style={{ width: `calc((100% - 2.75rem) * ${n / max})` }} /><span>{n}</span>
                </button>
              ))}
              <b>{r.name}</b>
            </div>
          ))}
        </div>
      </section>
      <section>
        <TryReview aspects={data.aspects} />
        <h2 ref={list}>{data.aspects[aspect]}: {shown.length} {kind === COMPLAINT ? 'complaints' : 'with praise'}</h2>
        {shown.length === 0 && <p>No reviews here. Select another bar.</p>}
        <ul className="quotes">
          {shown.map((r, i) => (
            <li key={i}>
              <p lang="id">{r.text}</p>
              {!has(r.label[aspect], kind) && <small>The model may be wrong here. The person who labelled this review marked it as {word(r.label[aspect]!)}.</small>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Needs the Python service, so it only appears when that is running. */
function TryReview({ aspects }: { aspects: string[] }) {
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
      <label htmlFor="review"><h2>Try a review in Indonesian</h2></label>
      <textarea id="review" lang="id" rows={3} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit" disabled={state === 'busy'}>{state === 'busy' ? 'Reading review' : 'Read review'}</button>
      <div role="status">
        {state === 'failed' && <p className="caution">The review could not be read. Try again in a moment.</p>}
        {found && state === 'idle' && (found.length === 0
          ? <p>No topic found. Mention something like the room, staff or breakfast.</p>
          : <ul className="found">{found.map(([name, v]) => <li key={name} className={has(v, COMPLAINT) ? 'bad' : 'good'}>{name}: {word(v)}</li>)}</ul>)}
      </div>
    </form>
  );
}
