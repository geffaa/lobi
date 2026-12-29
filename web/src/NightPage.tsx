import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { type Booking, type Hotel, type Night, type Nights, useData } from './data';
import { extraRooms, likelyRange, lostDistribution, nightCost } from './decision';
import { useText } from './i18n';

const DAYS = [30, 14, 7, 3, 1];
const PROVEN = 14; // savings were only measurable this far ahead or further
const longDate = (iso: string, locale: string) =>
  new Date(iso + 'T00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function NightPage() {
  const { t, locale } = useText();
  const { data, failed } = useData<Nights>('nights.json');
  const [hotel, setHotel] = useState<Hotel>('city');
  const [days, setDays] = useState(30);
  const [at, setAt] = useState(46);
  const [empty, setEmpty] = useState(100);
  const [walk, setWalk] = useState(250);
  const [reveal, setReveal] = useState(false);

  if (failed) return <p className="message">{t.forecastsFailed}</p>;
  if (!data) return <p className="message">{t.loadingForecasts}</p>;

  const nights = data.nights[`${hotel}-${days}`]!;
  const night = nights[Math.min(at, nights.length - 1)]!;
  const [date, booked, mean, sd, lost] = night;
  const extra = extraRooms(mean, sd, booked, empty, walk);
  const [low, high] = likelyRange(mean, sd, booked);

  return (
    <div className="night">
      <p className="intro">{t.intro}</p>
      <section className="controls" aria-label={t.night}>
        <Choice label={t.hotel} value={hotel} onChange={setHotel} options={[['city', t.city], ['resort', t.resort]]} />
        <Choice label={t.daysBefore} value={days} onChange={setDays} options={DAYS.map((d) => [d, String(d)])} />
      </section>

      <section className="decision">
        <div>
          <p className="date">{longDate(date, locale)}</p>
          <h1>{extra === 0 ? t.sellNone : t.sell(extra)}</h1>
          <p className="why">{t.why(booked, t.range(low, high))}</p>
          {days < PROVEN && <p className="caution">{t.caution}</p>}
          <Money label={t.emptyCost} value={empty} onChange={setEmpty} max={300} />
          <Money label={t.walkCost} value={walk} onChange={setWalk} max={800} />
        </div>
        <Distribution mean={mean} sd={sd} booked={booked} extra={extra} actual={reveal ? lost : undefined} />
      </section>

      <div className="outcome">
        <button type="button" onClick={() => setReveal(!reveal)} aria-pressed={reveal}>
          {reveal ? t.hide : t.show}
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
  const { euro } = useText();
  return (
    <label className="money">
      <span>{label}</span>
      <output>{euro(value)}</output>
      <input type="range" min={10} max={max} step={10} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

function Outcome({ lost, extra, empty, walk }: { lost: number; extra: number; empty: number; walk: number }) {
  const { t, euro } = useText();
  const cost = nightCost(lost, extra, empty, walk);
  const without = nightCost(lost, 0, empty, walk);
  return (
    <p>
      <b>{t.fell(lost)}</b>{' '}
      {lost > extra ? t.roomsEmpty(lost - extra, euro(cost)) : lost < extra ? t.guestsAway(extra - lost, euro(cost)) : t.allFilled}{' '}
      {without === cost ? t.sameCost : t.otherCost(euro(without))}
    </p>
  );
}

function Distribution({ mean, sd, booked, extra, actual }: { mean: number; sd: number; booked: number; extra: number; actual?: number }) {
  const { t } = useText();
  const chances = lostDistribution(mean, sd, booked);
  const count = Math.max(chances.length, extra + 2, (actual ?? 0) + 2, 8);
  const top = Math.max(...chances);
  const every = count > 40 ? 10 : count > 16 ? 5 : count > 9 ? 2 : 1;
  const W = 640, H = 250, base = 205, step = W / count;
  const x = (k: number) => k * step + step / 2;
  return (
    <figure>
      <figcaption>{t.howMany}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.chart(Math.round(mean), extra)}>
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
        {extra > 0 && <text x={extra * step} y="15" className="cut-text" style={{ textAnchor: extra * step < 130 ? 'start' : extra * step > W - 130 ? 'end' : 'middle' }}>{t.extra(extra)}</text>}
        {actual !== undefined && (
          <g className="actual"><path d={`M${x(actual)} ${base - 2}l-8 -14h16z`} /><text x={x(actual)} y={base + 40}>{t.happened(actual)}</text></g>
        )}
      </svg>
      <p className="key"><span><i className="risk" />{t.away}</span><span><i className="safe" />{t.covered}</span></p>
    </figure>
  );
}

function Season({ nights, at, onPick, reveal }: { nights: Night[]; at: number; onPick: (i: number) => void; reveal: boolean }) {
  const { t, locale } = useText();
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
        <h2>{t.pick}</h2>
        <button type="button" disabled={at === 0} onClick={() => onPick(at - 1)}>{t.previous}</button>
        <button type="button" disabled={at === nights.length - 1} onClick={() => onPick(at + 1)}>{t.next}</button>
      </div>
      <p>{t.bars}{reveal && ` ${t.dots}`}</p>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="slider" tabIndex={0}
        aria-label={t.night} aria-valuemin={0} aria-valuemax={nights.length - 1} aria-valuenow={at} aria-valuetext={longDate(nights[at]![0], locale)}
        onPointerDown={pick} onPointerMove={pick} onKeyDown={keys}>
        {nights.map(([date, b, m, s, l], i) => {
          const [low, high] = likelyRange(m, s, b);
          return (
            <g key={date} className={i === at ? 'here' : undefined}>
              {i === at && <rect className="column" x={i * step} width={step} y="0" height={base} />}
              <rect className="range" x={i * step + step * 0.2} width={step * 0.6} y={y(high)} height={Math.max(2, y(low) - y(high))} />
              {reveal && (['rim', 'dot'] as const).map((c) => <path key={c} className={c} d={`M${i * step + step / 2} ${y(l)}h0`} />)}
            </g>
          );
        })}
      </svg>
      <div className="months">
        {nights.map(([date], i) => date.endsWith('-01') && (
          <span key={date} style={{ left: `${(i / nights.length) * 100}%` }}>{new Date(date + 'T00:00').toLocaleDateString(locale, { month: 'long' })}</span>
        ))}
      </div>
    </section>
  );
}

function Rack({ file, date, segments, reveal }: { file: string; date: string; segments: string[]; reveal: boolean }) {
  const { t, euro } = useText();
  const risk = (mille: number) => (mille < 10 ? t.under1 : `${Math.round(mille / 10)}%`);
  const { data, failed } = useData<Record<string, Booking[]>>(file);
  const [open, setOpen] = useState<{ key: string; i: number }>();
  const bookings = useMemo(() => data?.[date] ?? [], [data, date]);
  const key = file + date;
  const picked = open?.key === key ? open.i : 0;
  const b = bookings[picked];
  return (
    <section className="rack">
      <h2>{t.rack}</h2>
      {failed && <p>{t.rackFailed}</p>}
      {b && (
        <>
          <p>{t.keys}{reveal && ` ${t.crossed}`}</p>
          <div className="rack-row">
            <div>
            <div className="keys">
              {bookings.map((k, i) => (
                <button key={i} type="button" className={`${level(k[0])}${reveal && k[6] ? ' lost' : ''}`} aria-pressed={i === picked}
                  aria-label={t.key(i + 1, risk(k[0]), reveal && k[6] === 1)} onClick={() => setOpen({ key, i })} />
              ))}
            </div>
            <p className="scale">{t.levels.map((name, i) => <span key={name}><i className={`r${i}`} />{name}</span>)}</p>
            </div>
            <dl>
              <div className="big"><dt>{t.chance}</dt><dd>{risk(b[0])}</dd></div>
              <div><dt>{t.bookedOn}</dt><dd>{t.ahead(b[1])}</dd></div>
              <div><dt>{t.through}</dt><dd>{t.segments[segments[b[2]]!] ?? segments[b[2]]}</dd></div>
              <div><dt>{t.stay}</dt><dd>{t.nights(b[3])}</dd></div>
              <div><dt>{t.rate}</dt><dd>{t.perNight(euro(b[4]))}</dd></div>
              <div><dt>{t.requests}</dt><dd>{b[5]}</dd></div>
              {reveal && <div><dt>{t.whatHappened}</dt><dd>{b[6] ? t.lost : t.arrived}</dd></div>}
            </dl>
          </div>
        </>
      )}
    </section>
  );
}

const level = (mille: number) => (mille < 30 ? 'r0' : mille < 80 ? 'r1' : mille < 150 ? 'r2' : mille < 300 ? 'r3' : 'r4');
