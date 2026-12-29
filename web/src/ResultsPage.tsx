import { type PolicyRow, type Report, useData } from './data';
import { useText } from './i18n';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const POLICIES = ['No overbooking', 'Fixed share', 'Past rate with margin', 'Model'] as const;

export function ResultsPage() {
  const { t, decimal } = useText();
  const { data, failed } = useData<Report>('report.json');
  if (failed) return <p className="message">{t.resultsFailed}</p>;
  if (!data) return <p className="message">{t.loadingResults}</p>;
  const { bookings: b, reviews: r } = data;
  const policies = Object.entries(b.nightly.policies).sort((x, y) => +y[0] - +x[0]);
  const month = b.nightly.policies['30']!;
  const [rarest, few] = Object.entries(r.complaints_by_aspect).sort((x, y) => x[1].examples - y[1].examples)[0]!;
  const saved = month.saving_vs_none.mean / month['No overbooking'].cost_per_night;
  const max = Math.max(...policies.flatMap(([, p]) => POLICIES.map((k) => p[k].cost_per_night)));
  return (
    <div className="results">
      <h1>{t.resultsTitle(pct(saved))}</h1>
      <p className="why">{t.resultsWhy(month.nights)}</p>

      <h2>{t.costs}</h2>
      <p className="key policy">{t.policies.map((name, i) => <span key={name}><i className={`p${i}`} />{name}</span>)}</p>
      <div className="costs">
        {policies.map(([days, p]) => <CostGroup key={days} days={days} p={p} max={max} />)}
      </div>

      <div className="two">
        <section>
          <h2>{t.predicting}</h2>
          <Table head={[t.method, 'ROC AUC', t.calibration]} rows={Object.entries(b.models).map(([k, s]) => [t.models[k] ?? k, decimal(s.roc_auc), decimal(s.calibration_error)])} />
          <p>{t.coverage(pct(b.nightly.interval_80_coverage))}</p>
          <h3>{t.leftOut}</h3>
          <p>{t.leaky(decimal(b.ablation.with_leaky_columns.roc_auc))}</p>
        </section>
        <section>
          <h2>{t.readingReviews}</h2>
          <Table head={[t.method, 'Macro F1', t.complaintF1]} rows={Object.entries(r.models).map(([k, s]) => [t.models[k] ?? k, decimal(s.macro_f1), decimal(s.complaint_f1)])} />
          <p>{t.measured(r.reviews.test!, rarest, few.examples, few.f1 === 0)}</p>
          <h3>{t.limits}</h3>
          <p>{t.limitsText}</p>
        </section>
      </div>
    </div>
  );
}

function CostGroup({ days, p, max }: { days: string; p: PolicyRow; max: number }) {
  const { t, euro } = useText();
  const s = p.saving_vs_none;
  return (
    <div>
      <div className="bars">
        {POLICIES.map((k, i) => (
          <div key={k} className={`p${i}`} style={{ height: `${(p[k].cost_per_night / max) * 100}%` }} title={t.policies[i]}><span>{euro(p[k].cost_per_night)}</span></div>
        ))}
      </div>
      <h3>{t.daysOut(+days)}</h3>
      <p>{s.low > 0 ? t.saves(euro(s.mean), euro(s.low), euro(s.high)) : t.noSaving}</p>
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
