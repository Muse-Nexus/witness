import { Suspense, lazy, type ReactNode } from 'react';
import type { ApiClient } from '../api/client';
import { ApiProvider } from '../api/context';
import { Home } from '../pages/Home';
import { Landing } from '../pages/Landing';
import { LookBack } from '../pages/LookBack';
import { Maybe } from '../pages/Maybe';
import { NotFound } from '../pages/NotFound';
import { Privacy } from '../pages/Privacy';
import { Safety } from '../pages/Safety';
import { Settings } from '../pages/Settings';
import { CheckEmail, SignIn } from '../pages/SignIn';
import { Routes, type Route } from './router';
import { RequireSession } from './session';

// These bring the detector's rules with them, so they load only when someone opens them.
const Try = lazy(() => import('../pages/Try').then((m) => ({ default: m.Try })));
const Setup = lazy(() => import('../pages/setup/Setup').then((m) => ({ default: m.Setup })));
const BringIn = lazy(() => import('../pages/BringIn').then((m) => ({ default: m.BringIn })));

const signedIn = (page: ReactNode) => () => <RequireSession>{page}</RequireSession>;

export const ROUTES: Route[] = [
  { path: '/', render: () => <Landing /> },
  { path: '/signin', render: () => <SignIn /> },
  { path: '/check-email', render: () => <CheckEmail /> },
  { path: '/privacy', render: () => <Privacy /> },
  { path: '/safety', render: () => <Safety /> },
  {
    path: '/try',
    render: () => (
      <Suspense fallback={<p className="loading">Loading…</p>}>
        <Try />
      </Suspense>
    ),
  },
  { path: '/app', render: signedIn(<Home />) },
  {
    path: '/app/bring-in',
    render: signedIn(
      <Suspense fallback={<p className="loading">Loading…</p>}>
        <BringIn />
      </Suspense>,
    ),
  },
  { path: '/app/look-back', render: signedIn(<LookBack />) },
  { path: '/app/maybe', render: signedIn(<Maybe />) },
  {
    path: '/app/setup',
    render: signedIn(
      <Suspense fallback={<p className="loading">Loading…</p>}>
        <Setup />
      </Suspense>,
    ),
  },
  { path: '/app/settings', render: signedIn(<Settings />) },
];

export function App({ client }: { client: ApiClient }) {
  return (
    <ApiProvider client={client}>
      <Routes routes={ROUTES} fallback={<NotFound />} />
    </ApiProvider>
  );
}
