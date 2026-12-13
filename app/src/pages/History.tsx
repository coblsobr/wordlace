import { Link } from 'react-router';
import type { HistoryDay } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { ErrorBox, PageHeader, Spinner } from '../components/ui';
import { useApi } from '../hooks';
import { formatDay, plural } from '../util';

export function History() {
  const today = localDay();
  const res = useApi<{ days: HistoryDay[] }>(`/me/history?day=${today}`);

  return (
    <div>
      <PageHeader title="Past boards" back />
      {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}
      {!res.data && !res.error && <Spinner />}
      {res.data && (
        <div className="list">
          {res.data.days.map((d) => {
            const isToday = d.day === today;
            const played = d.score !== null;
            const to = isToday && !played ? `/play/daily/${d.day}` : `/results/${d.day}`;
            return (
              <Link key={d.day} to={to} className={`list-row history-row ${played ? '' : 'missed'}`}>
                <span className="history-num">#{d.number}</span>
                <div className="grow">
                  <div className="row-title">{isToday ? 'Today' : formatDay(d.day)}</div>
                  <div className="row-sub">{plural(d.players, 'player')}</div>
                </div>
                {played ? (
                  <div className="history-score">
                    <strong>{d.score}</strong>
                    <span className="muted small">{plural(d.wordCount ?? 0, 'word')}</span>
                  </div>
                ) : (
                  <span className={`badge ${isToday ? 'good' : ''}`}>{isToday ? 'Play' : 'Missed'}</span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
