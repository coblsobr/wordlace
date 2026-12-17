import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Stats } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { useAuth, useMe } from '../auth';
import { Credits } from '../components/Credits';
import { Icon } from '../components/icons';
import { Avatar, ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useApi } from '../hooks';
import { formatDay, upper } from '../util';

export function Profile() {
  const me = useMe();
  const { rename } = useAuth();
  const toast = useToast();
  const stats = useApi<Stats>(`/me/stats?day=${localDay()}`);
  const [open, setOpen] = useState<'name' | null>(null);
  const [newName, setNewName] = useState(me.username);
  const [busy, setBusy] = useState(false);
  const s = stats.data;
  const maxBucket = Math.max(1, ...(s?.distribution.map((d) => d.count) ?? [1]));

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await rename(newName.trim());
      toast('Username changed');
      setOpen(null);
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Me" />
      <div className="profile-head">
        <Avatar user={me} size={64} />
        <div>
          <div className="profile-name">
            {me.username} <span className="name-tag">#{me.id}</span>
          </div>
          <div className="muted small">
            Friends can find you as <b>{me.username}#{me.id}</b>
          </div>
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
        <button className="list-row" onClick={() => setOpen(open === 'name' ? null : 'name')}>
          <Icon name="me" />
          <span className="grow row-title">Change username</span>
          <Icon name="chevron" size={16} className={open === 'name' ? 'turned' : ''} />
        </button>
        {open === 'name' && (
          <form className="inset-panel" onSubmit={saveName}>
            <label className="field">
              <span>New username</span>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} autoCapitalize="none" autoCorrect="off" maxLength={20} required />
            </label>
            <button className="btn" disabled={busy || newName.trim() === me.username}>
              Save
            </button>
          </form>
        )}
      </div>
      <Credits />
    </div>
  );
}
