import { useEffect, useState } from 'react';

export type Hotel = 'city' | 'resort';
export type Night = [date: string, booked: number, mean: number, sd: number, lost: number];
export type Booking = [risk: number, lead: number, segment: number, nights: number, rate: number, requests: number, lost: number];
export interface Nights { segments: string[]; nights: Record<string, Night[]> }
export interface Reviews {
  aspects: string[];
  reviews: { text: string; model: number[]; label: number[] }[];
}
export interface Scores { roc_auc: number; pr_auc: number; brier: number; calibration_error: number }
export interface Policy { cost_per_night: number; nights_with_walks: number; guests_walked: number; rooms_left_empty: number }
export interface PolicyRow {
  nights: number;
  saving_vs_none: { mean: number; low: number; high: number };
  'No overbooking': Policy; 'Fixed share': Policy; 'Past rate with margin': Policy; Model: Policy;
}
export interface Report {
  bookings: {
    bookings: Record<'train' | 'calibration' | 'test', number>;
    models: Record<string, Scores>;
    ablation: { with_leaky_columns: Scores };
    nightly: { interval_80_coverage: number; policies: Record<string, PolicyRow> };
  };
  reviews: {
    reviews: Record<string, number>;
    models: Record<string, { macro_f1: number; complaint_f1: number; praise_f1: number; aspect_accuracy: number }>;
    complaints_by_aspect: Record<string, { f1: number; examples: number }>;
  };
}

const cache = new Map<string, Promise<unknown>>();

function load<T>(name: string): Promise<T> {
  let hit = cache.get(name);
  if (!hit) {
    hit = fetch(`./data/${name}`).then((r) => {
      if (!r.ok) throw new Error(`${name}: ${r.status}`);
      return r.json();
    });
    hit.catch(() => cache.delete(name));
    cache.set(name, hit);
  }
  return hit as Promise<T>;
}

export function useData<T>(name: string): { data?: T; failed: boolean } {
  const [state, setState] = useState<{ name: string; data?: T; failed: boolean }>({ name, failed: false });
  useEffect(() => {
    let live = true;
    load<T>(name).then(
      (data) => live && setState({ name, data, failed: false }),
      () => live && setState({ name, failed: true }),
    );
    return () => { live = false; };
  }, [name]);
  return state.name === name ? state : { failed: false };
}
