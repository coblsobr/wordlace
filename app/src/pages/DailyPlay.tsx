import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import type { DailyStatus, PlaySession } from '../../../shared/api';
import { minWordLength } from '../../../shared/game';
import { post } from '../api';
import { Icon } from '../components/icons';
import { ErrorBox, PageHeader, Spinner } from '../components/ui';
import { GameScreen, setupFromSession, type Times } from '../game/GameScreen';
import { useApi } from '../hooks';
import { formatDay } from '../util';

export function DailyPlay() {
  const { day = '' } = useParams();
  const nav = useNavigate();
  const status = useApi<DailyStatus>(`/daily/${day}`);
  const [session, setSession] = useState<PlaySession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const start = useCallback(async () => {
    setStarting(true);
    setError(null);
    try {
      setSession(await post<PlaySession>(`/daily/${day}/start`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }, [day]);

  // Jump straight back into a game in progress.
  const resumable = status.data?.state === 'playing';
  useEffect(() => {
    if (resumable) void start();
  }, [resumable, start]);

  const onSave = useCallback((words: string[], tries: string[], times: Times) => post(`/daily/${day}/words`, { words, tries, times }), [day]);
  const onFinish = useCallback((words: string[], tries: string[], times: Times) => post(`/daily/${day}/finish`, { words, tries, times }), [day]);
  const onDone = useCallback(() => nav(`/results/${day}`, { replace: true }), [nav, day]);
  const game = useMemo(() => (session ? setupFromSession(session) : null), [session]);

  if (game) {
    return (
      <GameScreen
        game={game}
        storageKey={`wl.daily.${day}`}
        title="Daily board"
        onSave={onSave}
        onFinish={onFinish}
        onDone={onDone}
      />
    );
  }

  if (status.error) return <ErrorBox message={status.error} onRetry={status.reload} />;
  if (!status.data) return <Spinner />;
  if (status.data.state === 'done') return <Navigate to={`/results/${day}`} replace />;

  const resuming = status.data.state === 'playing';

  return (
    <div className="pregame">
      <PageHeader title="Daily board" sub={formatDay(day)} back="/" />
      <div className="card pregame-card">
        <h2>{resuming ? 'Picking up where you left off…' : 'One shot per day'}</h2>
        <ul className="rules">
          <li>
            <b>{Math.round(status.data.seconds / 60)} minutes</b> to find as many words as you can.
          </li>
          <li>Drag across touching letters, diagonals too. Each tile once per word.</li>
          <li>
            Words need <b>{minWordLength(status.data.size)}+ letters</b>. Longer words score more:
            <div className="score-table">
              <span>3–4: 1</span>
              <span>5: 2</span>
              <span>6: 3</span>
              <span>7: 5</span>
              <span>8+: 11</span>
            </div>
          </li>
          <li>Afterwards, see what percent of players found each of your words.</li>
        </ul>
        {error && <ErrorBox message={error} />}
        <button className="btn big" onClick={start} disabled={starting}>
          <Icon name="play" size={20} /> {starting ? 'Starting…' : resuming ? 'Resume' : 'Start the clock'}
        </button>
      </div>
    </div>
  );
}
