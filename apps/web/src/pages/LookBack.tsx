import { useState } from 'react';
import { useApi } from '../api/context';
import type { ItemPage } from '../api/types';
import { Link } from '../app/router';
import { Eyebrow } from '../components/Brand';
import { AppPage } from '../components/Layout';
import { useResource } from '../lib/useResource';
import { useTitle } from '../lib/useTitle';
import { Gallery, useItemHandlers } from './Home';

/** "2026-12" as "December 2026", and "2026" as itself. */
export function periodName(period: string): string {
  if (period.length === 4) return period;
  const [year, month] = period.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year!, month! - 1, 15));
}

/** A month or a year, in the words people said. Nothing is ranked or counted. */
export function LookBack() {
  useTitle('Look back');
  const api = useApi();
  const back = useResource(() => api.lookBack());
  const [announcement, setAnnouncement] = useState('');
  const [busy, setBusy] = useState(false);
  const [hideNames, setHideNames] = useState(false);
  const [layout, setLayout] = useState<'page' | 'stickers'>('page');
  const data = back.data;
  const handlers = useItemHandlers(
    (update: (current: ItemPage | undefined) => ItemPage) =>
      back.set((current) => (current ? { ...current, items: update({ items: current.items, nextCursor: null }).items } : { period: null, months: [], years: [], items: [] })),
    setAnnouncement,
    () => undefined,
  );

  async function show(period: string) {
    setBusy(true);
    try {
      const next = await api.lookBack(period);
      back.set(() => next);
      setAnnouncement('');
    } catch {
      setAnnouncement('That did not load. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppPage
      className="look-back"
      block="coral"
      top={
        <section aria-labelledby="look-back-title">
          <Eyebrow>Look back</Eyebrow>
          <h1 id="look-back-title" className="display-sm">
            {data?.period ? `${periodName(data.period)}, in their words.` : 'In their words.'}
          </h1>
          <p className="lede">What you hold close, then something from each person.</p>
        </section>
      }
    >
      <section className="container look-back__body">
        {data && data.period && (
          <div className="field look-back__pick">
            <label htmlFor="look-back-period">Month or year</label>
            <select id="look-back-period" value={data.period} disabled={busy} onChange={(e) => void show(e.target.value)}>
              <optgroup label="Years">
                {data.years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Months">
                {data.months.map((m) => (
                  <option key={m} value={m}>
                    {periodName(m)}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        )}
        {data && data.items.length > 0 && (
          <div className="look-back__print">
            <div className="field">
              <label htmlFor="look-back-layout">Print as</label>
              <select id="look-back-layout" value={layout} onChange={(e) => setLayout(e.target.value as 'page' | 'stickers')}>
                <option value="page">A page of notes</option>
                <option value="stickers">Squares for stickers or magnets</option>
              </select>
            </div>
            <label className="check">
              <input type="checkbox" checked={hideNames} onChange={(e) => setHideNames(e.target.checked)} />
              <span>Leave names off</span>
            </label>
            <button type="button" className="btn btn--ghost" onClick={() => window.print()}>
              Print
            </button>
          </div>
        )}
        <p className="form-status" role="status">
          {announcement}
        </p>
        {data && data.items.length > 0 && (
          <div className="print-area" data-layout={layout} data-names={hideNames ? 'off' : 'on'}>
            <Gallery items={data.items} handlers={handlers} mode="saved" />
          </div>
        )}
        {data && data.items.length === 0 && (
          <div className="empty">
            <p className="empty__title">Nothing kept has a date yet.</p>
            <p>
              Things with a date gather here by month and year. <Link to="/app">Back to what you kept</Link>
            </p>
          </div>
        )}
        {back.error != null && !data && (
          <div className="empty">
            <p className="empty__title">This did not load.</p>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => void back.reload()}>
              Try again
            </button>
          </div>
        )}
      </section>
    </AppPage>
  );
}
