import { Link, useNavigate } from 'react-router';
import type { DailyStatus, GroupSummary, Leaderboard, Stats } from '../../../shared/api';
import { DAILY_SECONDS, localDay } from '../../../shared/game';
import { useMe } from '../auth';
import { Icon, Logo } from '../components/icons';
import { Avatar, AvatarStack, ErrorBox, Spinner } from '../components/ui';
import { useApi, useNow } from '../hooks';
import { formatDay, formatDuration, msUntilLocalMidnight, plural } from '../util';
import { groupStatusText } from './Groups';

export function Home() {
  const me = useMe();
  const today = localDay();
  const status = useApi<DailyStatus>(`/daily/${today}`, 60_000);
  const groups = useApi<{ groups: GroupSummary[] }>('/groups', 45_000);
  const board = useApi<Leaderboard>(`/leaderboard?scope=friends&period=today&day=${today}`, 60_000);
  const stats = useApi<Stats>(`/me/stats?day=${today}`);
  const now = useNow(30_000);
  const nav = useNavigate();

  const attention = (groups.data?.groups ?? []).filter((g) => g.match && ['play', 'playing', 'reveal'].includes(g.match.myState));

  return (
    <div className="home">
      <header className="home-header">
        <Logo size={34} />
        <div className="home-hello">
          <span className="muted">Game night, {me.username}</span>
          <strong>Wordlace</strong>
        </div>
        {!!stats.data?.currentStreak && (
          <Link to="/me" className="streak" title="Daily streak">
            <Icon name="flame" size={18} />
            {stats.data.currentStreak}
          </Link>
        )}
      </header>

      {status.error && <ErrorBox message={status.error} onRetry={status.reload} />}
      {!status.data && !status.error && <Spinner />}
      {status.data && (
        <section className={`daily-card state-${status.data.state}`}>
          <div className="daily-card-top">
            <span className="tag">Daily #{status.data.number}</span>
            <span className="muted">{formatDay(today, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
          </div>
          {status.data.state === 'done' ? (
            <>
              <div className="daily-score">
                <strong>{status.data.score}</strong>
                <span>points · {plural(status.data.wordCount ?? 0, 'word')}</span>
              </div>
              <button className="btn big" onClick={() => nav(`/results/${today}`)}>
                See results & word stats
              </button>
              <div className="daily-foot muted">Next board in {formatDuration(msUntilLocalMidnight(now))}</div>
            </>
          ) : (
            <>
              <h2 className="daily-cta">{status.data.state === 'playing' ? 'Your game is still running!' : "Today's board is ready"}</h2>
              <div className="daily-meta">
                <span>
                  {status.data.size}×{status.data.size} grid
                </span>
                <span>{Math.round(DAILY_SECONDS / 60)} minutes</span>
                <span>{plural(status.data.players, 'player')} so far</span>
              </div>
              <button className="btn big pulse" onClick={() => nav(`/play/daily/${today}`)}>
                <Icon name="play" size={20} /> {status.data.state === 'playing' ? 'Resume' : 'Play'}
              </button>
            </>
          )}
        </section>
      )}

      <Link to="/random" className="random-card">
        <span className="random-icon">
          <Icon name="dice" size={24} />
        </span>
        <div className="grow">
          <div className="row-title">Random boards</div>
          <div className="row-sub">Endless practice. A new board every time, even offline.</div>
        </div>
        <Icon name="chevron" size={18} />
      </Link>

      {attention.length > 0 && (
        <section>
          <h3 className="section-title">Your turn</h3>
          <div className="list">
            {attention.map((g) => (
              <Link
                key={g.id}
                to={g.match?.myState === 'reveal' ? `/groups/${g.id}?reveal=1` : `/groups/${g.id}`}
                className="list-row"
              >
                <AvatarStack users={g.members} max={4} size={26} />
                <div className="grow">
                  <div className="row-title">{g.name}</div>
                  <div className="row-sub">{groupStatusText(g)}</div>
                </div>
                <span className={`badge ${g.match?.myState === 'reveal' ? 'accent' : 'good'}`}>
                  {g.match?.myState === 'reveal' ? 'Results!' : 'Play'}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="section-head">
          <h3 className="section-title">Friends today</h3>
          <Link to="/leaderboard" className="link-btn">
            All ranks
          </Link>
        </div>
        {board.data && board.data.rows.length > 0 ? (
          <div className="list">
            {board.data.rows.slice(0, 5).map((r) => (
              <div key={r.user.id} className={`list-row ${r.user.id === me.id ? 'me' : ''}`}>
                <span className="rank">{r.rank}</span>
                <Avatar user={r.user} size={30} />
                <div className="grow row-title">{r.user.id === me.id ? 'You' : r.user.username}</div>
                <strong>{r.score}</strong>
              </div>
            ))}
          </div>
        ) : (
          <div className="card soft muted">
            {board.data ? (
              <>
                Nobody's posted a score yet today. <Link to="/friends">Add friends</Link> to compare.
              </>
            ) : (
              <Spinner />
            )}
          </div>
        )}
      </section>

      <section className="home-links">
        <Link to="/history" className="tile-link">
          <Icon name="history" />
          <span>Past boards</span>
        </Link>
        <Link to="/groups" className="tile-link">
          <Icon name="groups" />
          <span>Group matches</span>
        </Link>
      </section>
    </div>
  );
}
