import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { PersonalBests, PlayerProfile, Stats, ThemeUnlock, UserSummary } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { ApiError, post } from '../api';
import { useAuth, useMe } from '../auth';
import { forgetSeen } from '../badges';
import { PlayerCard } from '../cards/PlayerCard';
import { Credits } from '../components/Credits';
import { Icon } from '../components/icons';
import { StatsTable, timePlayed } from '../components/StatsTable';
import { ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useApi } from '../hooks';
import { ThemeSheet } from '../components/ThemeSheet';
import { hapticsOn, setHapticsOn } from '../haptics';
import { setSoundOn, soundOn } from '../sound';
import { applyTheme, currentTheme, myThemes, rememberThemes, resetThemes, THEMES } from '../theme';
import { formatDay, formatPct, upper } from '../util';

/** All-time bests that aren't in the stats table. */
function PersonalBestsCard({ bests }: { bests: PersonalBests }) {
  const when = (day: string) => formatDay(day, { month: 'short', day: 'numeric' });
  const rows: { label: string; value: ReactNode; to: string }[] = [];
  if (bests.rarest)
    rows.push({
      label: 'Rarest find',
      value: <><b>{upper(bests.rarest.word)}</b> · {Math.round((bests.rarest.pct * bests.rarest.players) / 100) === 1 ? `only you, of ${bests.rarest.players} players` : `${formatPct(bests.rarest.pct)} of players`}</>,
      to: `/results/${bests.rarest.day}`,
    });
  if (bests.score) rows.push({ label: 'Best daily score', value: <><b>{bests.score.value} pts</b> · {when(bests.score.day)}</>, to: `/results/${bests.score.day}` });
  if (bests.round) rows.push({ label: 'Best match round', value: <><b>{bests.round.value} pts</b> · {bests.round.groupName}</>, to: `/round/${bests.round.roundId}` });
  if (!rows.length) return null;
  return (
    <section className="card">
      <h3 className="card-title">Personal bests</h3>
      <div className="pb-list">
        {rows.map((r) => (
          <Link key={r.label} to={r.to} className="pb-row">
            <span className="pb-label">{r.label}</span>
            <span className="pb-value">{r.value}</span>
            <Icon name="chevron" size={14} />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function Profile() {
  const me = useMe();
  const { rename, keepUser } = useAuth();
  const toast = useToast();
  const stats = useApi<Stats>(`/me/stats?day=${localDay()}`);
  const profile = useApi<PlayerProfile>(`/users/${me.id}/card`);
  const [open, setOpen] = useState<'name' | 'theme' | null>(null);
  const [theme, setTheme] = useState(currentTheme);
  const themes = useApi<{ themes: ThemeUnlock[] }>('/me/themes');
  const [mine, setMine] = useState(myThemes);
  const locks = useMemo(() => new Map(themes.data?.themes.map((t) => [t.id, t])), [themes.data]);
  useEffect(() => {
    if (!themes.data) return;
    rememberThemes(themes.data.themes.filter((t) => t.unlocked).map((t) => t.id));
    setMine(myThemes());
  }, [themes.data]);
  const pickTheme = (id: string) => {
    applyTheme(id);
    setTheme(id);
  };
  const resetAchievements = async () => {
    if (!confirm('Reset your achievements? Every theme, title, emblem and background locks again, and only games from now on count. Your stats and history stay.')) return;
    try {
      const { user } = await post<{ user: UserSummary }>('/me/badges/reset', {});
      forgetSeen();
      resetThemes();
      setTheme(currentTheme());
      setMine(myThemes());
      keepUser(user);
      void themes.reload();
      void profile.reload();
      toast('Achievements reset');
    } catch (e) {
      toast(e instanceof ApiError && e.status === 404 ? 'The server needs to update first. Try again in a few minutes.' : "Couldn't reset them. Try again.");
    }
  };
  const closeTheme = useCallback(() => setOpen(null), []);
  const [haptics, setHaptics] = useState(hapticsOn);
  const [sounds, setSounds] = useState(soundOn);
  const toggleSounds = () => {
    setSoundOn(!sounds);
    setSounds(!sounds);
  };
  const toggleHaptics = () => {
    setHapticsOn(!haptics);
    setHaptics(!haptics);
  };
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
      <PageHeader title="Settings" />
      <Link to="/card" className="my-card" aria-label="Edit your profile">
        <PlayerCard user={me} stats={profile.data?.stats ?? null} />
      </Link>
      <p className="muted small center">
        Friends can find you as <b>{me.username}#{me.id}</b>
      </p>

      <div className="list">
        <Link className="list-row" to="/card">
          <Icon name="me" />
          <span className="grow row-title whole">Profile</span>
          <span className="row-sub">Emblem &amp; background</span>
          <Icon name="chevron" size={16} />
        </Link>
        <Link className="list-row" to="/achievements">
          <Icon name="trophy" />
          <span className="grow row-title whole">Achievements</span>
          <span className="row-sub">{profile.data ? `${profile.data.stats.earned}/${profile.data.stats.of}` : ''}</span>
          <Icon name="chevron" size={16} />
        </Link>
        <button className="list-row" onClick={resetAchievements}>
          <Icon name="replay" />
          <span className="grow row-title">Reset achievements</span>
        </button>
      </div>

      <div className="list">
        <button className="list-row" onClick={() => setOpen(open === 'theme' ? null : 'theme')} aria-expanded={open === 'theme'}>
          <Icon name="palette" />
          <span className="grow row-title whole">Theme</span>
          <span className="row-sub">{THEMES.find((t) => t.id === theme)?.name}</span>
          <Icon name="chevron" size={16} className={open === 'theme' ? 'turned' : ''} />
        </button>
        {open === 'theme' && <ThemeSheet current={theme} mine={mine} locks={locks} onPick={pickTheme} onClose={closeTheme} />}
        <button className="list-row" role="switch" aria-checked={sounds} onClick={toggleSounds}>
          <Icon name="sound" />
          <span className="grow row-title">Sound effects</span>
          <span className={`switch ${sounds ? 'on' : ''}`} aria-hidden>
            <i />
          </span>
        </button>
        <button className="list-row" role="switch" aria-checked={haptics} onClick={toggleHaptics}>
          <Icon name="phone" />
          <span className="grow row-title">Haptic feedback</span>
          <span className={`switch ${haptics ? 'on' : ''}`} aria-hidden>
            <i />
          </span>
        </button>
        <button className="list-row" onClick={() => setOpen(open === 'name' ? null : 'name')}>
          <Icon name="card" />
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

      <h3 className="section-title">Your stats</h3>
      {stats.error && <ErrorBox message={stats.error} onRetry={stats.reload} />}
      {!s && !stats.error && <Spinner />}
      {s && (
        <>
          {s.records?.all && <StatsTable records={s.records} />}
          <div className="stat-grid">
            <div className="stat">
              <strong>{s.records?.all?.games ?? s.games}</strong>
              <span>Games</span>
            </div>
            <div className="stat">
              <strong>{s.records?.all?.totalWords ?? s.totalWords}</strong>
              <span>Words found</span>
            </div>
            <div className="stat">
              <strong>{timePlayed(s.records?.all?.minutes ?? 0)}</strong>
              <span>Time played</span>
            </div>
            <div className="stat">
              <strong>
                <Icon name="flame" size={18} className="flame" /> {s.currentStreak}
              </strong>
              <span>Daily streak</span>
            </div>
            <div className="stat">
              <strong>{s.maxStreak}</strong>
              <span>Best streak</span>
            </div>
            <div className="stat">
              <strong>{s.groupWins}</strong>
              <span>Match wins</span>
            </div>
          </div>

          <PersonalBestsCard bests={s.bests} />
        </>
      )}

      {s && s.games > 0 && (
        <section className="card">
          <h3 className="card-title">Daily scores</h3>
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
        </section>
      )}
      <Credits />
    </div>
  );
}
