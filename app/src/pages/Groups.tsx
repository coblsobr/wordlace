import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { GroupDetail, GroupSettings, GroupSummary } from '../../../shared/api';
import { GROUP_SECONDS, GROUP_TARGETS, MAX_GROUP_MEMBERS } from '../../../shared/game';
import { post } from '../api';
import { HistorySection } from '../components/HistorySection';
import { Icon } from '../components/icons';
import { AvatarStack, Empty, ErrorBox, PageHeader, Segmented, Spinner, useToast } from '../components/ui';
import { useBadgeCheck } from '../badges';
import { useApi } from '../hooks';
import { formatClock, plural } from '../util';

export function groupStatusText(g: GroupSummary): string {
  const m = g.match;
  if (!m) return plural(g.members.length, 'player') + ' · no game yet';
  if (m.status !== 'active') {
    if (m.myState === 'reveal') return 'Final results are in!';
    return m.leader ? `${m.leader.user.username} won the last game` : 'Game ended';
  }
  switch (m.myState) {
    case 'reveal':
      return 'New round results!';
    case 'play':
      return `Round ${m.round} is waiting for you`;
    case 'playing':
      return `You're mid-round in round ${m.round}`;
    case 'waiting':
      return `Round ${m.round} · waiting on ${plural(m.waitingOn, 'player')}`;
    default:
      return `Round ${m.round} in progress`;
  }
}

export function SettingsFields({ value, onChange }: { value: GroupSettings; onChange: (s: GroupSettings) => void }) {
  return (
    <>
      <div className="field">
        <span>First to</span>
        <Segmented
          value={value.targetScore}
          onChange={(v) => onChange({ ...value, targetScore: v })}
          options={GROUP_TARGETS.map((t) => ({ value: t, label: `${t} pts` }))}
        />
      </div>
      <div className="field">
        <span>Board</span>
        <Segmented
          value={value.boardSize}
          onChange={(v) => onChange({ ...value, boardSize: v })}
          options={[
            { value: 4, label: '4×4' },
            { value: 5, label: '5×5 (4+ letters)' },
          ]}
        />
      </div>
      <div className="field">
        <span>Round timer</span>
        <Segmented
          value={value.roundSeconds}
          onChange={(v) => onChange({ ...value, roundSeconds: v })}
          options={GROUP_SECONDS.map((s) => ({ value: s, label: formatClock(s * 1000) }))}
        />
      </div>
    </>
  );
}

export function Groups() {
  const res = useApi<{ groups: GroupSummary[] }>('/groups', 30_000);
  // Arriving from a "Past boards" link: go straight to History once the matches above it
  // have loaded (before that the page would still grow and push it down).
  const [search] = useSearchParams();
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !res.data || search.get('show') !== 'history') return;
    jumped.current = true;
    requestAnimationFrame(() => document.getElementById('history')?.scrollIntoView({ block: 'start' }));
  }, [search, res.data]);
  const nav = useNavigate();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [settings, setSettings] = useState<GroupSettings>({ targetScore: 50, boardSize: 4, roundSeconds: 180 });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const checkBadges = useBadgeCheck();

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const g = await post<GroupDetail>('/groups', { name: name.trim(), ...settings });
      nav(`/groups/${g.id}`);
      checkBadges(600);
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const join = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await post<{ id: number }>('/groups/join', { code });
      nav(`/groups/${r.id}`);
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Private matches"
        right={
          !creating && (
            <button className="btn small" onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} /> New
            </button>
          )
        }
      />

      {creating && (
        <form className="card" onSubmit={create}>
          <h2 className="card-title">New private match</h2>
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Family Word Night" maxLength={40} required autoFocus />
          </label>
          <SettingsFields value={settings} onChange={setSettings} />
          <p className="muted small">
            Up to {MAX_GROUP_MEMBERS} players. Everyone plays each round on their own time; words two or more people found are crossed off. First to the target wins.
          </p>
          <div className="dialog-actions">
            <button type="button" className="btn ghost" onClick={() => setCreating(false)}>
              Cancel
            </button>
            <button className="btn" disabled={busy || !name.trim()}>
              Create
            </button>
          </div>
        </form>
      )}

      {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}
      {!res.data && !res.error && <Spinner />}
      {res.data && res.data.groups.length === 0 && !creating && (
        <Empty icon="dice" title="No private matches yet">
          Start a private match with up to {MAX_GROUP_MEMBERS} friends. Each round, everyone plays the same board. Shared words get crossed off and only your unique finds score.
        </Empty>
      )}
      {res.data && res.data.groups.length > 0 && (
        <div className="group-cards">
          {res.data.groups.map((g) => {
            const state = g.match?.myState ?? 'none';
            return (
              <Link key={g.id} to={state === 'reveal' ? `/groups/${g.id}?reveal=1` : `/groups/${g.id}`} className={`group-card state-${state}`}>
                <div className="group-card-top">
                  <div className="row-title">{g.name}</div>
                  {state === 'play' && <span className="badge good">Your turn</span>}
                  {state === 'playing' && <span className="badge good">Resume</span>}
                  {state === 'reveal' && <span className="badge accent">Results!</span>}
                </div>
                <AvatarStack users={g.members} max={8} size={28} />
                <div className="row-sub">{groupStatusText(g)}</div>
                {g.match?.status === 'active' && g.match.leader && (
                  <div className="group-leader muted small">
                    Leading: {g.match.leader.user.username} · {g.match.leader.total}/{g.match.targetScore}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}

      <form className="card join-card" onSubmit={join}>
        <label className="field">
          <span>Got an invite code?</span>
          <div className="input-row">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABC123"
              maxLength={8}
              autoCapitalize="characters"
              autoCorrect="off"
              className="code-input"
            />
            <button className="btn" disabled={busy || code.trim().length < 4}>
              Join
            </button>
          </div>
        </label>
      </form>

      <HistorySection />
    </div>
  );
}
