import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Stats } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { isNativeApp, serverUrl } from '../api';
import { useAuth, useMe } from '../auth';
import { Icon } from '../components/icons';
import { Avatar, ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useApi } from '../hooks';
import { formatDay, shareText, upper } from '../util';

export function Profile() {
  const me = useMe();
  const { logout, rename, makeTransferCode, hasTransferCode } = useAuth();
  const toast = useToast();
  const stats = useApi<Stats>(`/me/stats?day=${localDay()}`);
  const [open, setOpen] = useState<'name' | 'move' | null>(null);
  const [newName, setNewName] = useState(me.username);
  const [code, setCode] = useState<string | null>(null);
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

  const getCode = async () => {
    setBusy(true);
    try {
      setCode(await makeTransferCode());
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    const warning = hasTransferCode
      ? 'Sign out of this phone? To come back you will need your transfer code.'
      : "Sign out of this phone? You haven't made a transfer code, so you won't be able to get this account back. Make one first under Move to a new phone.";
    if (confirm(warning)) logout();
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
        <button className="list-row" onClick={() => setOpen(open === 'move' ? null : 'move')}>
          <Icon name="phone" />
          <div className="grow">
            <div className="row-title">Move to a new phone</div>
            <div className="row-sub">{hasTransferCode ? 'You have a transfer code' : 'Get a code to keep your account safe'}</div>
          </div>
          <Icon name="chevron" size={16} className={open === 'move' ? 'turned' : ''} />
        </button>
        {open === 'move' && (
          <div className="inset-panel">
            {code ? (
              <>
                <div className="transfer-code">{code}</div>
                <p className="muted small">
                  On the new phone, tap <b>Played on another phone?</b> and enter this code. Keep it somewhere safe: anyone with it can
                  play as you. It's only shown now; getting a new one cancels this one.
                </p>
                <button
                  className="btn ghost"
                  onClick={async () => (await shareText(`My Wordlace transfer code: ${code}`)) === 'copied' && toast('Copied')}
                >
                  <Icon name="share" size={16} /> Save or share it
                </button>
              </>
            ) : (
              <>
                <p className="muted small">
                  Your account lives on this phone. A transfer code lets you bring it to a new phone (or get it back if this one is lost or
                  reset).{hasTransferCode && ' Making a new code cancels your old one.'}
                </p>
                <button className="btn" onClick={getCode} disabled={busy}>
                  {hasTransferCode ? 'Make a new transfer code' : 'Get my transfer code'}
                </button>
              </>
            )}
          </div>
        )}
        <button className="list-row" onClick={signOut}>
          <Icon name="logout" />
          <span className="grow row-title">Sign out of this phone</span>
        </button>
      </div>
      {isNativeApp() && <p className="muted small center">Server: {serverUrl() || '(not set)'}</p>}
    </div>
  );
}
