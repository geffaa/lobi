import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { type Booking, type Hotel, type Night, type Nights, useData } from './data';
import { extraRooms, likelyRange, lostDistribution, nightCost } from './decision';

const DAYS = [30, 14, 7, 3, 1];
const PROVEN = 14; // savings were only measurable this far ahead or further
const longDate = (iso: string) =>
  new Date(iso + 'T00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const euro = (n: number) => `€${n.toLocaleString('en-GB')}`;
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function NightPage() {
  const { data, failed } = useData<Nights>('nights.json');
  const [hotel, setHotel] = useState<Hotel>('city');
  const [days, setDays] = useState(30);
  const [at, setAt] = useState(46);
  const [empty, setEmpty] = useState(100);
  const [walk, setWalk] = useState(250);
  const [reveal, setReveal] = useState(false);

  if (failed) return <p className="message">The forecasts could not be loaded. Check your connection and reload the page.</p>;
  if (!data) return <p className="message">Loading forecasts</p>;

  const nights = data.nights[`${hotel}-${days}`]!;
  const night = nights[Math.min(at, nights.length - 1)]!;
  const [date, booked, mean, sd, lost] = night;
  const extra = extraRooms(mean, sd, booked, empty, walk);
  const [low, high] = likelyRange(mean, sd, booked);

  return (
    <div className="night">
      <p className="intro">
        Some guests cancel or never arrive, and their rooms stay empty. Lobi estimates how many bookings a hotel will lose on a given night, then suggests how many extra rooms to sell.
      </p>
      <section className="controls" aria-label="Night">
        <Choice label="Hotel" value={hotel} onChange={setHotel} options={[['city', 'City hotel'], ['resort', 'Resort']]} />
        <Choice label="Days before arrival" value={days} onChange={setDays} options={DAYS.map((d) => [d, String(d)])} />
      </section>

      <section className="decision">
        <div>
          <p className="date">{longDate(date)}</p>
          <h1>{extra === 0 ? 'Do not sell extra rooms' : `Sell ${plural(extra, 'extra room')}`}</h1>
          <p className="why">
            If all {booked} booked rooms fill the hotel, expect {low === high ? low : `${low} to ${high}`} of those bookings to be cancelled or not show up.
          </p>
          {days < PROVEN && (
            <p className="caution">This close to arrival, overbooking did not reliably save money in testing. Treat this number as an upper limit.</p>
          )}
          <Money label="Cost of an empty room" value={empty} onChange={setEmpty} max={300} />
          <Money label="Cost of turning a guest away" value={walk} onChange={setWalk} max={800} />
        </div>
        <Distribution mean={mean} sd={sd} booked={booked} extra={extra} actual={reveal ? lost : undefined} />
      </section>

      <div className="outcome">
        <button type="button" onClick={() => setReveal(!reveal)} aria-pressed={reveal}>
          {reveal ? 'Hide what happened' : 'Show what happened'}
        </button>
        {reveal && <Outcome lost={lost} extra={extra} empty={empty} walk={walk} />}
      </div>

      <Season nights={nights} at={Math.min(at, nights.length - 1)} onPick={setAt} reveal={reveal} />
      <Rack file={`bookings-${hotel}-${days}.json`} date={date} segments={data.segments} reveal={reveal} />
    </div>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      {options.map(([id, text]) => (
        <label key={id}>
          <input type="radio" name={label} checked={id === value} onChange={() => onChange(id)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Money({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="money">
      <span>{label}</span>
      <output>{euro(value)}</output>
      <input type="range" min={10} max={max} step={10} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

function Outcome({ lost, extra, empty, walk }: { lost: number; extra: number; empty: number; walk: number }) {
  const cost = nightCost(lost, extra, empty, walk);
  const without = nightCost(lost, 0, empty, walk);
  const diff = without - cost;
  return (
    <p>
      <b>{plural(lost, 'booking')} fell through.</b>{' '}
      {lost > extra ? `${plural(lost - extra, 'room')} would stay empty` : lost < extra ? `${plural(extra - lost, 'guest')} would be turned away` : 'Every room would be filled'}, costing {euro(cost)}.{' '}
      {diff === 0 ? 'Not overbooking would cost the same.' : `Not overbooking would cost ${euro(without)}.`}
    </p>
  );
}

function Distribution({ mean, sd, booked, extra, actual }: { mean: number; sd: number; booked: number; extra: number; actual?: number }) {
  const chances = lostDistribution(mean, sd, booked);
  const count = Math.max(chances.length, extra + 2, (actual ?? 0) + 2, 8);
  const top = Math.max(...chances);
  const every = count > 40 ? 10 : count > 16 ? 5 : count > 9 ? 2 : 1;
  const W = 640, H = 250, base = 205, step = W / count;
  const x = (k: number) => k * step + step / 2;
  return (
    <figure>
      <figcaption>How many bookings will fall through?</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Most likely around ${Math.round(mean)} lost bookings. ${extra} extra rooms suggested.`}>
        {Array.from({ length: count }, (_, k) => {
          const h = ((chances[k] ?? 0) / top) * 150;
          return (
            <g key={k}>
              <rect x={k * step + step * 0.1} width={step * 0.8} y={base - h} height={h} className={k < extra ? 'risk' : 'safe'} />
              {k % every === 0 && <text x={x(k)} y={base + 18}>{k}</text>}
            </g>
          );
        })}
        <line x1="0" x2={W} y1={base} y2={base} className="axis" />
        {extra > 0 && <line x1={extra * step} x2={extra * step} y1="22" y2={base} className="cut" />}
        {extra > 0 && <text x={extra * step} y="15" className="cut-text" style={{ textAnchor: extra * step < 130 ? 'start' : extra * step > W - 130 ? 'end' : 'middle' }}>{plural(extra, 'extra room')}</text>}
        {actual !== undefined && (
          <g className="actual"><path d={`M${x(actual)} ${base - 2}l-8 -14h16z`} /><text x={x(actual)} y={base + 40}>Happened: {actual}</text></g>
        )}
      </svg>
      <p className="key"><span><i className="risk" />Guests turned away</span><span><i className="safe" />Covered</span></p>
    </figure>
  );
}

function Season({ nights, at, onPick, reveal }: { nights: Night[]; at: number; onPick: (i: number) => void; reveal: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const W = 1200, H = 126, base = 122;
  const max = Math.max(...nights.map(([, b, m, s, l]) => Math.max(likelyRange(m, s, b)[1], reveal ? l : 0)), 4);
  const step = W / nights.length;
  const y = (v: number) => base - (v / max) * 110;
  const pick = (e: PointerEvent) => {
    if (e.type === 'pointermove' && e.buttons !== 1) return;
    const box = ref.current!.getBoundingClientRect();
    onPick(Math.min(nights.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * nights.length))));
  };
  const keys = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 7, ArrowDown: -7 }[e.key];
    if (!move) return;
    e.preventDefault();
    onPick(Math.min(nights.length - 1, Math.max(0, at + move)));
  };
  return (
    <section className="season">
      <div className="season-head">
        <h2>Pick a night</h2>
        <button type="button" disabled={at === 0} onClick={() => onPick(at - 1)}>Previous night</button>
        <button type="button" disabled={at === nights.length - 1} onClick={() => onPick(at + 1)}>Next night</button>
      </div>
      <p>Bars show the likely range of lost bookings.{reveal && ' Dots show what happened.'}</p>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="slider" tabIndex={0}
        aria-label="Night" aria-valuemin={0} aria-valuemax={nights.length - 1} aria-valuenow={at} aria-valuetext={longDate(nights[at]![0])}
        onPointerDown={pick} onPointerMove={pick} onKeyDown={keys}>
        {nights.map(([date, b, m, s, l], i) => {
          const [low, high] = likelyRange(m, s, b);
          return (
            <g key={date} className={i === at ? 'here' : undefined}>
              {i === at && <rect className="column" x={i * step} width={step} y="0" height={base} />}
              <rect className="range" x={i * step + step * 0.2} width={step * 0.6} y={y(high)} height={Math.max(2, y(low) - y(high))} />
              {reveal && <circle cx={i * step + step / 2} cy={y(l)} r="3" />}
            </g>
          );
        })}
      </svg>
      <div className="months">
        {nights.map(([date], i) => date.endsWith('-01') && (
          <span key={date} style={{ left: `${(i / nights.length) * 100}%` }}>{new Date(date + 'T00:00').toLocaleDateString('en-GB', { month: 'long' })}</span>
        ))}
      </div>
    </section>
  );
}

function Rack({ file, date, segments, reveal }: { file: string; date: string; segments: string[]; reveal: boolean }) {
  const { data, failed } = useData<Record<string, Booking[]>>(file);
  const [open, setOpen] = useState<{ key: string; i: number }>();
  const bookings = useMemo(() => data?.[date] ?? [], [data, date]);
  const key = file + date;
  const picked = open?.key === key ? open.i : 0;
  const b = bookings[picked];
  return (
    <section className="rack">
      <h2>Bookings for this night</h2>
      {failed && <p>The bookings could not be loaded. Pick another night or reload the page.</p>}
      {b && (
        <>
          <p>One key per booking, riskiest first. Call or confirm the darkest ones before you decide.{reveal && ' Crossed keys fell through.'}</p>
          <div className="rack-row">
            <div>
            <div className="keys">
              {bookings.map((k, i) => (
                <button key={i} type="button" className={`${level(k[0])}${reveal && k[6] ? ' lost' : ''}`} aria-pressed={i === picked}
                  aria-label={`Booking ${i + 1}, ${risk(k[0])} risk${reveal && k[6] ? ', fell through' : ''}`} onClick={() => setOpen({ key, i })} />
              ))}
            </div>
            <p className="scale">{['Under 3%', '3 to 8%', '8 to 15%', '15 to 30%', 'Over 30%'].map((t, i) => <span key={t}><i className={`r${i}`} />{t}</span>)}</p>
            </div>
            <dl>
              <div className="big"><dt>Chance of falling through</dt><dd>{risk(b[0])}</dd></div>
              <div><dt>Booked</dt><dd>{plural(b[1], 'day')} ahead</dd></div>
              <div><dt>Through</dt><dd>{SEGMENT[segments[b[2]]!] ?? segments[b[2]]}</dd></div>
              <div><dt>Stay</dt><dd>{plural(b[3], 'night')}</dd></div>
              <div><dt>Rate</dt><dd>€{b[4]} a night</dd></div>
              <div><dt>Special requests</dt><dd>{b[5]}</dd></div>
              {reveal && <div><dt>What happened</dt><dd>{b[6] ? 'Fell through' : 'Guest arrived'}</dd></div>}
            </dl>
          </div>
        </>
      )}
    </section>
  );
}

const SEGMENT: Record<string, string> = {
  'Online TA': 'Online travel agent', 'Offline TA/TO': 'Travel agent or tour operator', Complementary: 'Complimentary stay', Groups: 'Group booking', Direct: 'Hotel directly',
};
const risk = (mille: number) => (mille < 10 ? 'Under 1%' : `${Math.round(mille / 10)}%`);
const level = (mille: number) => (mille < 30 ? 'r0' : mille < 80 ? 'r1' : mille < 150 ? 'r2' : mille < 300 ? 'r3' : 'r4');
