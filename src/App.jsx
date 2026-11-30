import { Component, lazy, Suspense, useEffect, useState } from 'react';
import { fetchGames, fetchGame } from './api.js';
import GamePicker from './components/GamePicker.jsx';
import { groupByWeek, weekRange } from './lib/weeks.js';

// Code-split: the replay page (and recharts) loads on demand. GameView starts the download
// at the same time as the data fetch, so the two happen in parallel instead of one after the other.
const loadReplay = () => import('./components/Replay.jsx');
const Replay = lazy(loadReplay);

// Route lives in the URL hash so any view can be shared or bookmarked:
//   #/  upcoming · #/past, #/past/1, #/past/2  finished games this week / last week / 2 weeks ago
//   #/KXNFLGAME-26NOV29BALHOU  one game
const isPast = (route) => route === 'past' || /^past\/\d$/.test(route || '');
const pastWeek = (route) => Math.min(Number((route || '').split('/')[1] || 0), MAX_WEEKS_AGO);
const MAX_WEEKS_AGO = 2;
const readRoute = () => decodeURIComponent(window.location.hash.replace(/^#\/?/, '')) || null;

export default function App() {
  const [event, setEvent] = useState(readRoute);
  useEffect(() => {
    const onHash = () => setEvent(readRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div className="app">
      <header>
        <a href="#/" className="brand mono">
          line<span>replay</span>
        </a>
        <p className="tag">How the market priced it, hour by hour. NFL lines from Kalshi.</p>
      </header>
      <main>{event && !isPast(event) ? <GameView event={event} key={event} /> : <Home past={isPast(event)} week={pastWeek(event)} key={isPast(event) ? 'past' : 'home'} />}</main>
      <footer className="mono">Data: Kalshi public API (read-only). Not betting advice.</footer>
    </div>
  );
}

function useLoad(loader, deps) {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    loader()
      .then((data) => live && setState({ status: 'ok', data }))
      .catch((err) => live && setState({ status: 'error', error: err.message }));
    return () => {
      live = false;
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

function Home({ past, week = 0 }) {
  // The past list is fetched once; switching weeks only re-filters it (Home is keyed by tab, not week).
  const games = useLoad(() => fetchGames(past), [past]);
  return (
    <>
      <nav className="tabs" aria-label="Which games">
        <a href="#/" className={past ? '' : 'on'} aria-current={past ? undefined : 'page'}>
          Upcoming
        </a>
        <a href="#/past" className={past ? 'on' : ''} aria-current={past ? 'page' : undefined}>
          Past games
        </a>
      </nav>
      {games.status === 'loading' ? (
        <p className="loading mono">loading games…</p>
      ) : games.status === 'error' ? (
        <ErrorBox message={games.error} />
      ) : past ? (
        <PastWeeks games={games.data} week={week} />
      ) : (
        <GamePicker games={games.data} onPick={(ev) => (window.location.hash = `/${ev}`)} />
      )}
    </>
  );
}

const WEEK_NAMES = ['This week', 'Last week', '2 weeks ago'];

/** Past games split into NFL weeks (Tue–Mon, Eastern), with a picker. */
function PastWeeks({ games, week }) {
  const now = Date.now();
  const byWeek = groupByWeek(games, now);
  const list = byWeek.get(week) || [];
  return (
    <>
      <div className="weeks" role="group" aria-label="Week">
        {WEEK_NAMES.map((name, n) => (
          <a key={n} href={n ? `#/past/${n}` : '#/past'} className={n === week ? 'on' : ''} aria-current={n === week ? 'page' : undefined}>
            <strong>{name}</strong>
            <small className="mono">
              {weekRange(n, now)} · {(byWeek.get(n) || []).length} games
            </small>
          </a>
        ))}
      </div>
      {list.length ? (
        <GamePicker games={list} past onPick={(ev) => (window.location.hash = `/${ev}`)} />
      ) : (
        <p className="empty">
          No finished games {week === 0 ? 'yet this week' : 'that week'}.{' '}
          {week === 0 && (byWeek.get(1) || []).length > 0 && <a href="#/past/1">See last week</a>}
        </p>
      )}
    </>
  );
}

function ErrorBox({ message }) {
  return (
    <div className="error" role="alert">
      <strong>Something went wrong.</strong> {message}{' '}
      <button className="link" onClick={() => window.location.reload()}>
        Try again
      </button>{' '}
      <a href="#/">All games</a>
    </div>
  );
}

function GameView({ event }) {
  useEffect(() => {
    loadReplay().catch(() => {}); // warm the chunk; a failure surfaces via Suspense below
  }, []);
  const game = useLoad(() => fetchGame(event), [event]);
  const loading = <p className="loading mono">loading price history…</p>;
  if (game.status === 'loading') return loading;
  if (game.status === 'error') return <ErrorBox message={game.error} />;
  return (
    <Boundary>
      <Suspense fallback={loading}>
        <Replay game={game.data} />
      </Suspense>
    </Boundary>
  );
}

// Catches render errors and a failed chunk download (e.g. an old tab after a redeploy), so the
// user sees a message with a retry instead of a blank page.
class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    return this.state.error ? <ErrorBox message="The page failed to load. Reloading usually fixes this." /> : this.props.children;
  }
}
