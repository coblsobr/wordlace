import { Link, useNavigate } from 'react-router';
import type { DailyStatus, Leaderboard } from '../../../shared/api';
import { DAILY_SECONDS, localDay } from '../../../shared/game';
import { useMe } from '../auth';
import { useShowCard } from '../cards/CardSheet';
import { TitleLine } from '../cards/PlayerCard';
import { Icon, Logo } from '../components/icons';
import { Avatar, ErrorBox, Spinner } from '../components/ui';
import { useApi, useNow } from '../hooks';
import { formatDay, formatDuration, msUntilLocalMidnight, plural } from '../util';

/** The Today tab: the daily board, and how your friends did on it. */
export function Home() {
  const me = useMe();
  const showCard = useShowCard();
  const today = localDay();
  const status = useApi<DailyStatus>(`/daily/${today}`, 60_000);
  const board = useApi<Leaderboard>(`/leaderboard?scope=friends&period=today&day=${today}`, 60_000);
  const now = useNow(30_000);
  const nav = useNavigate();

  return (
    <div className="home">
      <header className="home-header">
        <Logo size={34} />
        <div className="home-hello">
          <span className="muted">Game night, {me.username}</span>
          <strong>Wordhoard</strong>
        </div>
      </header>

      {status.error && <ErrorBox message={status.error} onRetry={status.reload} />}
      {!status.data && !status.error && <Spinner />}
      {status.data && (
        <section className={`daily-card state-${status.data.state}`}>
          <div className="daily-card-top">
            <span className="tag">Daily board</span>
            <span className="muted">{formatDay(today, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
          </div>
          {status.data.state === 'done' ? (
            <div className="daily-body">
              <div className="grow">
                <div className="daily-score">
                  <strong>{status.data.score}</strong>
                  <span>points</span>
                </div>
                <div className="daily-meta">
                  <span>{plural(status.data.wordCount ?? 0, 'word')}</span>
                  <span>Next board in {formatDuration(msUntilLocalMidnight(now))}</span>
                </div>
              </div>
              <button className="round-token ghost" onClick={() => nav(`/results/${today}`)}>
                <Icon name="trophy" size={26} />
                <span>Results</span>
              </button>
            </div>
          ) : (
            <div className="daily-body">
              <div className="grow">
                <h2 className="daily-cta">{status.data.state === 'playing' ? 'Your game is still going!' : "Today's board is ready"}</h2>
                <div className="daily-meta">
                  <span>
                    {status.data.size}×{status.data.size}
                  </span>
                  <span>{Math.round(DAILY_SECONDS / 60)} min</span>
                </div>
              </div>
              <button className="round-token pulse" onClick={() => nav(`/play/daily/${today}`)} data-nosound>
                <Icon name="play" size={30} />
                <span>{status.data.state === 'playing' ? 'Resume' : 'Play'}</span>
              </button>
            </div>
          )}
        </section>
      )}

      <section>
        <h3 className="section-title">Friends today</h3>
        {board.data && board.data.rows.length > 0 ? (
          <div className="list">
            {board.data.rows.map((r) => (
              <button key={r.user.id} className={`list-row ${r.user.id === me.id ? 'me' : ''}`} onClick={() => showCard(r.user)}>
                <span className="rank">{r.rank}</span>
                <Avatar user={r.user} size={34} />
                <div className="grow">
                  <div className="row-title">{r.user.id === me.id ? 'You' : r.user.username}</div>
                  <TitleLine user={r.user} />
                </div>
                <strong>{r.score}</strong>
              </button>
            ))}
          </div>
        ) : (
          <div className="card soft muted">
            {board.data ? (
              <span>
                Nobody's posted a score yet today. <Link to="/friends">Add friends</Link> to compare.
              </span>
            ) : (
              <Spinner />
            )}
          </div>
        )}
      </section>

    </div>
  );
}
