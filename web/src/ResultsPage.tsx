import { type PolicyRow, type Report, useData } from './data';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const POLICIES = ['No overbooking', 'Fixed share', 'Past rate with margin', 'Model'] as const;

export function ResultsPage() {
  const { data, failed } = useData<Report>('report.json');
  if (failed) return <p className="message">The results could not be loaded. Check your connection and reload the page.</p>;
  if (!data) return <p className="message">Loading results</p>;
  const { bookings: b, reviews: r } = data;
  const policies = Object.entries(b.nightly.policies).sort((x, y) => +y[0] - +x[0]);
  const month = b.nightly.policies['30']!;
  const saved = month.saving_vs_none.mean / month['No overbooking'].cost_per_night;
  const max = Math.max(...policies.flatMap(([, p]) => POLICIES.map((k) => p[k].cost_per_night)));
  return (
    <div className="results">
      <h1>In simulation, it cuts costs by {pct(saved)} a month ahead, and stops helping in the last week</h1>
      <p className="why">
        Tested on {month.nights} hotel nights from May to August 2017 that the model never saw. Each night assumes the hotel was full on paper, every extra guest arrives,
        an empty room costs €100 and turning a guest away costs €250.
      </p>

      <h2>Average cost per night</h2>
      <p className="key policy"><span><i className="p0" />No overbooking</span><span><i className="p1" />Same share every night</span><span><i className="p2" />Past rate with a safety margin</span><span><i className="p3" />Lobi</span></p>
      <div className="costs">
        {policies.map(([days, p]) => <CostGroup key={days} days={days} p={p} max={max} />)}
      </div>

      <div className="two">
        <section>
          <h2>Predicting lost bookings</h2>
          <Table head={['Method', 'ROC AUC', 'Calibration error']} rows={Object.entries(b.models).map(([k, s]) => [k, s.roc_auc.toFixed(3), s.calibration_error.toFixed(3)])} />
          <p>The nightly range held the real number on {pct(b.nightly.interval_80_coverage)} of nights. The target was 80%, so the ranges are a little too wide.</p>
          <h3>What I left out</h3>
          <p>
            Eight columns are filled in after booking, such as deposit type and country. Adding just four of them lifts ROC AUC to {b.ablation.with_leaky_columns.roc_auc.toFixed(3)},
            but a hotel would not have those values when it has to decide. That score would not survive real use.
          </p>
        </section>
        <section>
          <h2>Reading reviews</h2>
          <Table head={['Method', 'Macro F1', 'Complaint F1']} rows={Object.entries(r.models).map(([k, s]) => [k, s.macro_f1.toFixed(3), s.complaint_f1.toFixed(3)])} />
          <p>Measured on {r.reviews.test} reviews kept aside. Some topics have few examples, so their scores can swing: {weakest(r.complaints_by_aspect)}.</p>
          <h3>Limits</h3>
          <p>The bookings come from two hotels in Portugal in 2015 to 2017. A hotel elsewhere needs its own history before trusting these numbers.</p>
        </section>
      </div>
    </div>
  );
}

function weakest(a: Report['reviews']['complaints_by_aspect']) {
  const [name, v] = Object.entries(a).sort((x, y) => x[1].examples - y[1].examples)[0]!;
  const topic = name === 'Overall' ? 'the stay overall' : name.toLowerCase();
  return `complaints about ${topic} appear only ${v.examples} times${v.f1 === 0 ? ', and the model missed them all' : ''}`;
}

function CostGroup({ days, p, max }: { days: string; p: PolicyRow; max: number }) {
  const s = p.saving_vs_none;
  return (
    <div>
      <div className="bars">
        {POLICIES.map((k, i) => (
          <div key={k} className={`p${i}`} style={{ height: `${(p[k].cost_per_night / max) * 100}%` }} title={k}><span>€{Math.round(p[k].cost_per_night)}</span></div>
        ))}
      </div>
      <h3>{days} {days === '1' ? 'day' : 'days'} before</h3>
      <p>{s.low > 0 ? `Saves €${Math.round(s.mean)} a night, likely between €${Math.round(s.low)} and €${Math.round(s.high)}.` : 'No reliable saving.'}</p>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => (i ? <td key={i}>{c}</td> : <th key={i} scope="row">{c}</th>))}</tr>)}</tbody>
    </table>
  );
}
