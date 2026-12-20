// Past games, on the Matches tab: the daily boards you played (days you missed aren't listed)
// and random boards kept on this phone. Each row opens that game's results (board, your words,
// missed words).
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { HistoryDay } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { useApi } from '../hooks';
import { randomGames } from '../randomHistory';
import { formatClock, formatDay, plural } from '../util';
import { ErrorBox, Segmented, Spinner } from './ui';

const PAGE = 7;

/** "Today, 3:12 PM" or "Dec 17, 3:12 PM". */
export function playedAt(ms: number): string {
  const d = new Date(ms);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return `Today, ${time}`;
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
}

export function HistorySection() {
  const today = localDay();
  const daily = useApi<{ days: HistoryDay[] }>(`/me/history?day=${today}`);
  const played = useMemo(() => (daily.data?.days ?? []).filter((d) => d.score !== null), [daily.data]);
  const randoms = useMemo(() => randomGames(), []);
  const [tab, setTab] = useState<'daily' | 'random'>('daily');
  const [shown, setShown] = useState(PAGE);
  const pickTab = (t: 'daily' | 'random') => {
    setTab(t);
    setShown(PAGE);
  };
  const total = tab === 'daily' ? played.length : randoms.length;

  return (
    <section id="history">
      <div className="section-head">
        <h3 className="section-title">History</h3>
        <Segmented
          value={tab}
          onChange={pickTab}
          label="Which games"
          options={[
            { value: 'daily', label: 'Daily' },
            { value: 'random', label: 'Random' },
          ]}
        />
      </div>

      {tab === 'daily' && (
        <>
          {daily.error && <ErrorBox message={daily.error} onRetry={daily.reload} />}
          {!daily.data && !daily.error && <Spinner />}
          {daily.data && played.length === 0 && (
            <div className="card soft muted">
              No daily boards yet. <Link to="/">Play today's</Link> and it'll show up here.
            </div>
          )}
          {played.length > 0 && (
            <div className="list">
              {played.slice(0, shown).map((d) => (
                <Link key={d.day} to={`/results/${d.day}`} className="list-row history-row">
                  <div className="grow">
                    <div className="row-title">{d.day === today ? 'Today' : formatDay(d.day)}</div>
                  </div>
                  <div className="history-score">
                    <strong>{d.score}</strong>
                    <span className="muted small">{plural(d.wordCount ?? 0, 'word')}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'random' &&
        (randoms.length === 0 ? (
          <div className="card soft muted">
            No random boards yet. <Link to="/random">Play one</Link> and it'll show up here.
          </div>
        ) : (
          <div className="list">
            {randoms.slice(0, shown).map((g) => (
              <Link key={g.id} to={`/random/game/${g.id}`} className="list-row history-row">
                <div className="grow">
                  <div className="row-title">{playedAt(g.at)}</div>
                  <div className="row-sub">
                    {g.size}×{g.size} · {g.seconds ? formatClock(g.seconds * 1000) : 'no timer'}
                  </div>
                </div>
                <div className="history-score">
                  <strong>{g.score}</strong>
                  <span className="muted small">{plural(g.found.length, 'word')}</span>
                </div>
              </Link>
            ))}
          </div>
        ))}

      {total > shown && (
        <button className="link-btn center-block" onClick={() => setShown((n) => n + 14)}>
          Show more ({total - shown} left)
        </button>
      )}
      {tab === 'random' && randoms.length > 0 && <p className="muted small center">Random boards are kept on this phone.</p>}
    </section>
  );
}
