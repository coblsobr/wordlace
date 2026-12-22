import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { PersonalBests, PlayerProfile, Stats, ThemeUnlock } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { useAuth, useMe } from '../auth';
import { PlayerCard } from '../cards/PlayerCard';
import { Credits } from '../components/Credits';
import { Icon } from '../components/icons';
import { ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useApi } from '../hooks';
import { ThemeSheet } from '../components/ThemeSheet';
import { hapticsOn, setHapticsOn } from '../haptics';
import { setSoundOn, soundOn } from '../sound';
import { applyTheme, currentTheme, myThemes, rememberThemes, THEMES } from '../theme';
import { formatDay, formatPct, upper } from '../util';
import { randomBest } from './RandomMode';

/** Your records, each linking to the game it came from. */
function PersonalBestsCard({ bests }: { bests: PersonalBests }) {
  const random = randomBest();
  const when = (day: string) => formatDay(day, { month: 'short', day: 'numeric' });
  const rows: { label: string; value: ReactNode; to?: string }[] = [];
  if (bests.score) rows.push({ label: 'Highest solo score', value: <><b>{bests.score.value} pts</b> · {when(bests.score.day)}</>, to: `/results/${bests.score.day}` });
  if (bests.share) rows.push({ label: 'Best percentage', value: <><b>{formatPct(bests.share.value)}</b> of the words · {when(bests.share.day)}</>, to: `/results/${bests.share.day}` });
  if (bests.words) rows.push({ label: 'Most words', value: <><b>{bests.words.value}</b> words · {when(bests.words.day)}</>, to: `/results/${bests.words.day}` });
  if (bests.rarest)
    rows.push({
      label: 'Best word',
      value: <><b>{upper(bests.rarest.word)}</b> · {Math.round((bests.rarest.pct * bests.rarest.players) / 100) === 1 ? `only you, of ${bests.rarest.players} players` : `${formatPct(bests.rarest.pct)} of players`}</>,
      to: `/results/${bests.rarest.day}`,
    });
  if (bests.longest)
    rows.push({ label: 'Longest word', value: <><b>{upper(bests.longest.word)}</b> · {bests.longest.word.length} letters</>, to: bests.longest.day ? `/results/${bests.longest.day}` : undefined });
  if (bests.round) rows.push({ label: 'Best match round', value: <><b>{bests.round.value} pts</b> · {bests.round.groupName}</>, to: `/round/${bests.round.roundId}` });
  if (random) rows.push({ label: 'Best random board', value: <><b>{random.score} pts</b> · {random.size}×{random.size}</> });
  if (!rows.length) return null;
  return (
    <section className="card">
      <h3 className="card-title">Personal bests</h3>
      <div className="pb-list">
        {rows.map((r) => {
          const inner = (
            <>
              <span className="pb-label">{r.label}</span>
              <span className="pb-value">{r.value}</span>
              {r.to && <Icon name="chevron" size={14} />}
            </>
          );
          return r.to ? (
            <Link key={r.label} to={r.to} className="pb-row">
              {inner}
            </Link>
          ) : (
            <div key={r.label} className="pb-row">
              {inner}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Profile() {
  const me = useMe();
  const { rename } = useAuth();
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
      <Link to="/card" className="my-card" aria-label="Edit your player card">
        <PlayerCard user={me} stats={profile.data?.stats ?? null} />
      </Link>
      <p className="muted small center">
        Friends can find you as <b>{me.username}#{me.id}</b>
      </p>

      <div className="list">
        <Link className="list-row" to="/card">
          <Icon name="card" />
          <span className="grow row-title">Player card</span>
          <span className="row-sub">Customize</span>
          <Icon name="chevron" size={16} />
        </Link>
        <Link className="list-row" to="/achievements">
          <Icon name="trophy" />
          <span className="grow row-title">Achievements</span>
          <span className="row-sub">{profile.data ? `${profile.data.stats.earned} of ${profile.data.stats.of}` : ''}</span>
          <Icon name="chevron" size={16} />
        </Link>
      </div>

      <div className="list">
        <button className="list-row" onClick={() => setOpen(open === 'theme' ? null : 'theme')} aria-expanded={open === 'theme'}>
          <Icon name="palette" />
          <span className="grow row-title">Theme</span>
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

      <h3 className="section-title">Your stats</h3>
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
              <strong>{s.totalWords}</strong>
              <span>Words found</span>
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
        </section>
      )}
      <Credits />
    </div>
  );
}
