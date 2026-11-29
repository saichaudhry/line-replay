import { Component, lazy, Suspense, useEffect, useState } from 'react';
import { fetchGames, fetchGame } from './api.js';
import GamePicker from './components/GamePicker.jsx';

// Code-split: the replay page (and recharts) loads on demand. GameView starts the download
// at the same time as the data fetch, so the two happen in parallel instead of one after the other.
const loadReplay = () => import('./components/Replay.jsx');
const Replay = lazy(loadReplay);

// Route lives in the URL hash so a game view can be shared or bookmarked: #/KXNFLGAME-26NOV29BALHOU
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
      <main>{event ? <GameView event={event} key={event} /> : <Home />}</main>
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

function Home() {
  const games = useLoad(fetchGames, []);
  if (games.status === 'loading') return <p className="loading mono">loading games…</p>;
  if (games.status === 'error') return <ErrorBox message={games.error} />;
  return <GamePicker games={games.data} onPick={(ev) => (window.location.hash = `/${ev}`)} />;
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
