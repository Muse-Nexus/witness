import { useEffect, useState } from 'react';
import { useApi } from '../../api/context';
import type { ItemPage, SourceType } from '../../api/types';
import { Link } from '../../app/router';
import { QuoteCard } from '../../components/QuoteCard';
import { useItemHandlers } from '../Home';

/**
 * The first kind thing, put in front of the person as soon as it is kept: the real one, in the
 * sender's exact words. Only what arrived since this page opened, so it answers "did that work?".
 * If nothing was kept it says so plainly, with no example standing in for a real one.
 */
export function FirstKept({ types, heardAt, since }: { types: SourceType[]; heardAt: number | null; since: number }) {
  const api = useApi();
  const [page, setPage] = useState<ItemPage | undefined>(undefined);
  const [note, setNote] = useState('');
  const [looked, setLooked] = useState(false);
  const arrived = heardAt != null && heardAt >= since;
  const wanted = types.join();
  const handlers = useItemHandlers((update) => setPage((current) => update(current)), setNote, () => undefined);
  const item = page?.items[0];

  useEffect(() => {
    if (!arrived) return;
    let live = true;
    void api
      .listItems({ status: 'saved', limit: 100 })
      .then((page) => {
        if (!live) return;
        const fresh = page.items
          .filter((i) => wanted.split(',').includes(i.sourceType) && i.createdAt >= since)
          .sort((a, b) => b.createdAt - a.createdAt);
        setPage({ items: fresh.slice(0, 1), nextCursor: null });
        setLooked(true);
      })
      // The line above already says something arrived; the next arrival looks again.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, arrived, heardAt, since, wanted]);

  if (!arrived || !looked) return null;
  return (
    <div className="first-kept" role="status">
      {item ? (
        <>
          <p className="first-kept__title">This came in just now, and it is kept.</p>
          <QuoteCard item={item} handlers={handlers} mode="saved" />
        </>
      ) : note ? null : (
        <p>
          It arrived, and was not kept as it is. If Witness was not sure, it is in <Link to="/app/maybe">Maybe</Link>.
          You can try another one.
        </p>
      )}
      {note && <p className="form-status">{note}</p>}
    </div>
  );
}
