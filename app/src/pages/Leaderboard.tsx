import { useState } from 'react';
import { Link } from 'react-router';
import type { Leaderboard, LeaderboardPeriod, LeaderboardScope } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { useMe } from '../auth';
import { Avatar, Empty, ErrorBox, PageHeader, Segmented, Spinner } from '../components/ui';
import { useApi } from '../hooks';
import { plural } from '../util';

export function LeaderboardPage() {
  const me = useMe();
  const [scope, setScope] = useState<LeaderboardScope>('friends');
  const [period, setPeriod] = useState<LeaderboardPeriod>('today');
  const res = useApi<Leaderboard>(`/leaderboard?scope=${scope}&period=${period}&day=${localDay()}`, 60_000);
  const data = res.data;
  const meShown = data?.rows.some((r) => r.user.id === me.id);

  return (
    <div>
      <PageHeader title="Leaderboard" />
      <div className="lb-controls">
        <Segmented
          value={scope}
          onChange={setScope}
          options={[
            { value: 'friends', label: 'Friends' },
            { value: 'global', label: 'Everyone' },
          ]}
        />
        <Segmented
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'week', label: '7 days' },
            { value: 'all', label: 'All time' },
          ]}
        />
      </div>

      {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}
      {!data && !res.error && <Spinner />}
      {data && data.rows.length === 0 && (
        <Empty icon="trophy" title="No scores yet">
          {scope === 'friends' ? (
            <>
              Play today's board and <Link to="/friends">add some friends</Link> to fill this up.
            </>
          ) : (
            'Be the first to post a score!'
          )}
        </Empty>
      )}
      {data && data.rows.length > 0 && (
        <>
          <p className="muted small">
            {plural(data.totalPlayers, 'player')} · {period === 'today' ? 'score today' : 'total points'}
          </p>
          <div className="list leaderboard">
            {data.rows.map((r) => (
              <div key={r.user.id} className={`list-row ${r.user.id === me.id ? 'me' : ''} ${r.rank <= 3 ? `top top${r.rank}` : ''}`}>
                <span className="rank">{r.rank}</span>
                <Avatar user={r.user} size={34} />
                <div className="grow">
                  <div className="row-title">{r.user.username}</div>
                  {period !== 'today' && <div className="row-sub">{plural(r.games, 'game')}</div>}
                </div>
                <strong className="lb-score">{r.score}</strong>
              </div>
            ))}
          </div>
          {!meShown && data.me && (
            <div className="list">
              <div className="list-row me">
                <span className="rank">{data.me.rank}</span>
                <Avatar user={data.me.user} size={34} />
                <div className="grow row-title">You</div>
                <strong className="lb-score">{data.me.score}</strong>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
