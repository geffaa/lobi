// The same rule as src/lobi/overbooking.py, so the sliders answer instantly.
// decision.test.ts checks both against the same cases.

/** Inverse of the standard normal distribution (Acklam's approximation). */
export function normalQuantile(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const poly = (k: number[], x: number) => k.reduce((sum, v) => sum * x + v, 0);
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p));
    return poly(c, q) / poly([...d, 1], q);
  }
  if (p > 1 - 0.02425) return -normalQuantile(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return (poly(a, r) * q) / poly([...b, 1], r);
}

function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = 0.3989422804 * Math.exp((-z * z) / 2) * t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}

export function extraRooms(mean: number, sd: number, booked: number, emptyCost: number, walkCost: number): number {
  if (emptyCost <= 0) return 0;
  const quantile = emptyCost / (emptyCost + walkCost);
  const rooms = Math.floor(mean + sd * normalQuantile(quantile));
  return Math.min(booked, Math.max(0, rooms));
}

export function nightCost(lost: number, extra: number, emptyCost: number, walkCost: number): number {
  return lost >= extra ? (lost - extra) * emptyCost : (extra - lost) * walkCost;
}

/** Chance of each number of lost bookings, from 0 to a point well past the mean. */
export function lostDistribution(mean: number, sd: number, booked: number): number[] {
  const spread = Math.max(sd, 0.3);
  const last = Math.min(booked, Math.ceil(mean + 3.2 * spread) + 1);
  const cdf = (k: number) => normalCdf((k + 0.5 - mean) / spread);
  return Array.from({ length: last + 1 }, (_, k) => (k === last ? 1 : cdf(k)) - (k === 0 ? 0 : cdf(k - 1)));
}

/** The central range that should hold the outcome 8 nights out of 10. */
export function likelyRange(mean: number, sd: number, booked: number): [number, number] {
  return [Math.max(0, Math.round(mean - 1.2816 * sd)), Math.min(booked, Math.round(mean + 1.2816 * sd))];
}
