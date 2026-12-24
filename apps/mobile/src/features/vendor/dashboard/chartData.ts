import type { DailyMetric } from '@echargex/shared';
import { format, parseISO } from 'date-fns';

import type { BarDatum } from '../components/BarChart';

/** DailyMetric (YYYY-MM-DD, parsed as local date) → bar chart data with weekday labels. */
export function toBarData(series: DailyMetric[]): BarDatum[] {
  return series.map((d) => {
    let date: Date | null = null;
    try {
      date = parseISO(d.date);
    } catch {
      date = null;
    }
    const valid = date && !Number.isNaN(date.getTime());
    return {
      label: valid ? format(date!, 'EEE') : d.date.slice(5),
      longLabel: valid ? format(date!, 'EEEE d MMM') : d.date,
      value: d.value,
    };
  });
}
