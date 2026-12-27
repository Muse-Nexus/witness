import { useEffect, useState } from 'react';
import { useApi } from '../../api/context';
import type { ApiClient } from '../../api/client';
import type { Item, ItemPage, SourceType } from '../../api/types';
import { Link } from '../../app/router';
import { QuoteCard } from '../../components/QuoteCard';
import { useItemHandlers } from '../Home';

/** The list is sorted by when something was said, so an old email just forwarded can be pages down. */
const MAX_PAGES = 10;

/** The newest thing kept since `since`, or null; `sure` is false when there was more than it could read. */
async function newestSince(api: ApiClient, types: string[], since: number): Promise<{ item: Item | null; sure: boolean }> {
  let cursor: string | undefined;
  for (let n = 0; n < MAX_PAGES; n += 1) {
    const page: ItemPage = await api.listItems({ status: 'saved', limit: 100, cursor });
    const [fresh] = page.items
      .filter((i) => types.includes(i.sourceType) && i.createdAt >= since)
      .sort((a, b) => b.createdAt - a.createdAt);
    if (fresh) return { item: fresh, sure: true };
    if (!page.nextCursor) return { item: null, sure: true };
    cursor = page.nextCursor;
  }
  return { item: null, sure: false };
}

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
    void newestSince(api, wanted.split(','), since)
      .then(({ item: found, sure }) => {
        if (!live) return;
        setPage({ items: found ? [found] : [], nextCursor: null });
        // Never says "not kept" without having looked at everything.
        setLooked(found != null || sure);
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
          <QuoteCard key={item.id} item={item} handlers={handlers} mode="saved" />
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
