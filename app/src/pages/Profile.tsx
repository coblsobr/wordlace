import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Stats } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { isNativeApp, post, serverUrl } from '../api';
import { useAuth, useMe } from '../auth';
import { Icon } from '../components/icons';
import { Avatar, ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useApi } from '../hooks';
import { formatDay, upper } from '../util';

export function Profile() {
  const me = useMe();
  const { logout } = useAuth();
  const toast = useToast();
  const stats = useApi<Stats>(`/me/stats?day=${localDay()}`);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [showPw, setShowPw] = useState(false);
  const s = stats.data;
  const maxBucket = Math.max(1, ...(s?.distribution.map((d) => d.count) ?? [1]));

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await post('/auth/password', pw);
      toast('Password changed');
      setPw({ current: '', next: '' });
      setShowPw(false);
    } catch (err) {
      toast((err as Error).message);
    }
  };

  return (
    <div>
      <PageHeader title="Me" />
      <div className="profile-head">
        <Avatar user={me} size={64} />
        <div>
          <div className="profile-name">{me.username}</div>
          <div className="muted small">Tell friends to add you by this name</div>
        </div>
      </div>

      {stats.error && <ErrorBox message={stats.error} onRetry={stats.reload} />}
      {!s && !stats.error && <Spinner />}
      {s && (
        <>
          <div className="stat-grid">
            <div className="stat">
              <strong>{s.games}</strong>
              <span>Played</span>
            </div>
            <div className="stat">
              <strong>
                <Icon name="flame" size={18} className="flame" /> {s.currentStreak}
              </strong>
              <span>Streak</span>
            </div>
            <div className="stat">
              <strong>{s.maxStreak}</strong>
              <span>Best streak</span>
            </div>
            <div className="stat">
              <strong>{s.avgScore}</strong>
              <span>Avg score</span>
            </div>
            <div className="stat">
              <strong>{s.bestScore}</strong>
              <span>Best score</span>
            </div>
            <div className="stat">
              <strong>{s.groupWins}</strong>
              <span>Match wins</span>
            </div>
          </div>

          {s.games > 0 && (
            <section className="card">
              <h3 className="card-title">Score spread</h3>
              <div className="dist">
                {s.distribution.map((d) => (
                  <div key={d.label} className="dist-row">
                    <span className="dist-label">{d.label}</span>
                    <span className="dist-bar">
                      <span className={d.count ? '' : 'zero'} style={{ width: `${(d.count / maxBucket) * 100}%` }}>{d.count > 0 ? d.count : ''}</span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="fact-list">
                <div>
                  <span className="muted">Words found</span>
                  <b>{s.totalWords}</b>
                </div>
                {s.longestWord && (
                  <div>
                    <span className="muted">Longest word</span>
                    <b>{upper(s.longestWord)}</b>
                  </div>
                )}
                {s.bestDay && (
                  <div>
                    <span className="muted">Best day</span>
                    <Link to={`/results/${s.bestDay}`}>
                      {formatDay(s.bestDay)} · {s.bestScore} pts
                    </Link>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      <div className="list">
        <Link to="/history" className="list-row">
          <Icon name="history" />
          <span className="grow row-title">Past boards</span>
          <Icon name="chevron" size={16} />
        </Link>
        <button className="list-row" onClick={() => setShowPw((v) => !v)}>
          <Icon name="settings" />
          <span className="grow row-title">Change password</span>
          <Icon name="chevron" size={16} className={showPw ? 'turned' : ''} />
        </button>
        {showPw && (
          <form className="card soft" onSubmit={changePw}>
            <label className="field">
              <span>Current password</span>
              <input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required autoComplete="current-password" />
            </label>
            <label className="field">
              <span>New password</span>
              <input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} minLength={6} required autoComplete="new-password" />
            </label>
            <button className="btn">Save</button>
          </form>
        )}
        <button className="list-row" onClick={() => confirm('Log out?') && logout()}>
          <Icon name="logout" />
          <span className="grow row-title">Log out</span>
        </button>
      </div>
      {isNativeApp() && <p className="muted small center">Server: {serverUrl() || '(not set)'}</p>}
    </div>
  );
}
