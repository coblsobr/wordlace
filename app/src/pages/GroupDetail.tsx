import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import type { FriendsList, GroupDetail, GroupSettings, MatchDetail, UserSummary } from '../../../shared/api';
import { localDay, MAX_GROUP_MEMBERS } from '../../../shared/game';
import { del, patch, post } from '../api';
import { useMe } from '../auth';
import { useShowCard } from '../cards/CardSheet';
import { PlayerCard, TitleLine } from '../cards/PlayerCard';
import { Icon } from '../components/icons';
import { Avatar, ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useApi, useNow } from '../hooks';
import { formatClock, formatDuration, plural, shareText } from '../util';
import { SettingsFields } from '../components/MatchesSection';

function StatusDot({ state }: { state: 'waiting' | 'playing' | 'done' | undefined }) {
  if (state === 'done') return <span className="status-dot done" title="Played"><Icon name="check" size={14} /></span>;
  if (state === 'playing') return <span className="status-dot playing" title="Playing now">…</span>;
  return <span className="status-dot waiting" title="Hasn't played yet" />;
}

function MatchPanel({ group, match, onChanged }: { group: GroupDetail; match: MatchDetail; onChanged: () => void }) {
  const me = useMe();
  const nav = useNavigate();
  const toast = useToast();
  const now = useNow(30_000);
  const target = match.settings.targetScore;
  const states = new Map(match.current?.players.map((p) => [p.userId, p.state]));
  const players = [...match.players].filter((p) => p.active || p.total > 0).sort((a, b) => b.total - a.total);
  const winner = match.players.find((p) => p.user.id === match.winnerId);
  const isOwner = group.ownerId === me.id;
  const waitingNames = match.current
    ? match.current.players.filter((p) => p.state !== 'done').map((p) => match.players.find((x) => x.user.id === p.userId)?.user.username ?? '?')
    : [];

  const newMatch = async () => {
    try {
      await post(`/groups/${group.id}/matches`);
      onChanged();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <section className="card match-card">
      <div className="match-head">
        <div>
          <div className="tag">{match.status === 'active' ? `Round ${match.current?.number ?? match.rounds.length}` : match.status === 'finished' ? 'Game over' : 'Game ended'}</div>
          <div className="muted small">
            First to {target} · {match.settings.boardSize}×{match.settings.boardSize} · {formatClock(match.settings.roundSeconds * 1000)}
          </div>
        </div>
        {match.current && <div className="muted small">Closes in {formatDuration(match.current.deadlineAt - now)}</div>}
      </div>

      {match.status === 'finished' && winner && (
        <div className="winner-banner">
          <span className="trophy">
            <Icon name="trophy" size={30} />
          </span>
          <div>
            <strong>{winner.user.id === me.id ? 'You won!' : `${winner.user.username} won!`}</strong>
            <div className="muted small">{winner.total} points in {plural(match.rounds.filter((r) => r.status === 'resolved').length, 'round')}</div>
          </div>
        </div>
      )}
      {match.status === 'finished' && winner && <PlayerCard user={winner.user} />}

      <div className="standings">
        {players.map((p) => (
          <div key={p.user.id} className={`standing ${p.user.id === me.id ? 'me' : ''} ${!p.active ? 'left' : ''}`}>
            <Avatar user={p.user} size={30} />
            <div className="grow">
              <div className="standing-top">
                <span className="row-title">{p.user.id === me.id ? 'You' : p.user.username}</span>
                <span className="standing-total">
                  <b>{p.total}</b>
                  <span className="muted">/{target}</span>
                </span>
              </div>
              <div className="progress">
                <div style={{ width: `${Math.min(100, (p.total / target) * 100)}%`, background: p.user.color }} />
              </div>
            </div>
            {match.current && p.active && <StatusDot state={states.get(p.user.id)} />}
          </div>
        ))}
      </div>

      {match.unseenRoundId && (
        <button className="btn big accent" onClick={() => nav(`/round/${match.unseenRoundId}`)}>
          <Icon name="play" size={18} /> Watch the round results
        </button>
      )}

      {!match.unseenRoundId && match.current && (
        <>
          {match.current.myState === 'play' && (
            <button className="btn big pulse" onClick={() => nav(`/play/round/${match.current!.id}`)}>
              <Icon name="play" size={18} /> Play round {match.current.number}
            </button>
          )}
          {match.current.myState === 'playing' && (
            <button className="btn big" onClick={() => nav(`/play/round/${match.current!.id}`)}>
              Resume round {match.current.number}
            </button>
          )}
          {match.current.myState === 'waiting' && (
            <div className="waiting-note">
              <span className="spinner small" /> Waiting for {waitingNames.join(', ')}
            </div>
          )}
          {match.current.myState === 'spectating' && <div className="waiting-note">You joined mid-game. You'll be in the next one!</div>}
        </>
      )}

      {match.status !== 'active' && !match.unseenRoundId && (
        <button className="btn big" onClick={newMatch} disabled={group.members.length < 2}>
          Start a new game
        </button>
      )}

      {match.rounds.some((r) => r.status === 'resolved') && (
        <div className="rounds">
          <div className="muted small">Rounds</div>
          {match.rounds
            .filter((r) => r.status === 'resolved')
            .reverse()
            .map((r) => {
              const best = [...r.scores].sort((a, b) => b.score - a.score)[0];
              const bestUser = best && match.players.find((p) => p.user.id === best.userId)?.user;
              const mine = r.scores.find((s) => s.userId === me.id);
              return (
                <Link key={r.id} to={`/round/${r.id}`} className="round-row">
                  <span>Round {r.number}</span>
                  <span className="muted small grow">
                    {bestUser && best.score > 0 ? `Top: ${bestUser.id === me.id ? 'you' : bestUser.username} +${best.score}` : 'No points'}
                  </span>
                  {mine && <b>+{mine.score}</b>}
                  <Icon name="replay" size={16} />
                </Link>
              );
            })}
        </div>
      )}

      {match.status === 'active' && isOwner && (
        <button
          className="link-btn danger"
          onClick={async () => {
            if (!confirm('End this game now? Nobody will win it.')) return;
            await post(`/groups/${group.id}/matches/end`).catch((e) => toast(e.message));
            onChanged();
          }}
        >
          End game
        </button>
      )}
    </section>
  );
}

export function GroupDetailPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const me = useMe();
  const nav = useNavigate();
  const showCard = useShowCard();
  const toast = useToast();
  // Check often only while you're waiting on others to finish a round.
  const [waiting, setWaiting] = useState(false);
  const res = useApi<GroupDetail>(`/groups/${id}`, waiting ? 10_000 : 30_000);
  const nowWaiting = res.data?.match?.current?.myState === 'waiting';
  useEffect(() => setWaiting(nowWaiting), [nowWaiting]);
  const friends = useApi<FriendsList>(`/friends?day=${localDay()}`);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<GroupSettings & { name: string }>({ name: '', targetScore: 50, boardSize: 4, roundSeconds: 180 });

  const g = res.data;
  const unseen = g?.match?.unseenRoundId;

  // Arriving from a "Results!" badge: go straight to the reveal.
  useEffect(() => {
    if (search.get('reveal') && unseen) nav(`/round/${unseen}`, { replace: true });
  }, [search, unseen, nav]);

  if (res.error) return <><PageHeader title="Private match" back="/friends" /><ErrorBox message={res.error} onRetry={res.reload} /></>;
  if (!g) return <Spinner />;

  const isOwner = g.ownerId === me.id;
  const memberIds = new Set(g.members.map((m) => m.id));
  const addable = (friends.data?.friends ?? []).filter((f) => !memberIds.has(f.id));
  const full = g.members.length >= MAX_GROUP_MEMBERS;

  const run = async (fn: () => Promise<unknown>, msg?: string) => {
    try {
      await fn();
      if (msg) toast(msg);
      await res.reload();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  /** What leaving does, which depends on who's left and whether a game is going. */
  const leaveQuestion = () => {
    const others = g.members.filter((m) => m.id !== me.id);
    if (!others.length) return `Leave ${g.name}? You're the only one here, so it will be deleted along with its past games.`;
    const playing = g.match?.status === 'active' ? g.match.players.filter((p) => p.active) : [];
    const rest = playing.filter((p) => p.user.id !== me.id);
    const parts = [`Leave ${g.name}?`];
    if (rest.length && rest.length < playing.length) parts.push(rest.length === 1 ? `${rest[0].user.username} will win the game you're in.` : "You'll be out of the game that's going, and the others will finish it without you.");
    if (isOwner) parts.push('Someone else will become the host.');
    parts.push("You'll need an invite to come back.");
    return parts.join(' ');
  };
  const leave = async () => {
    if (!confirm(leaveQuestion())) return;
    try {
      await del(`/groups/${g.id}/members/${me.id}`);
      nav('/friends', { replace: true });
      toast(`You left ${g.name}`);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const invite = async () => {
    const r = await shareText(`Join my Wordhoard private match "${g.name}"! Open the app, go to Friends and enter code ${g.inviteCode}`);
    if (r === 'copied') toast('Invite copied');
  };

  const addFriend = (u: UserSummary) => run(() => post(`/groups/${g.id}/members`, { userId: u.id }), `Added ${u.username}`);

  return (
    <div className="group-page">
      <PageHeader
        title={g.name}
        sub={`${plural(g.members.length, 'player')} of ${MAX_GROUP_MEMBERS}`}
        back="/friends"
        right={
          isOwner && (
            <button
              className="icon-btn"
              aria-label="Match settings"
              onClick={() => {
                setDraft({ name: g.name, ...g.settings });
                setEditing(true);
              }}
            >
              <Icon name="settings" />
            </button>
          )
        }
      />

      {editing && (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => patch(`/groups/${g.id}`, draft), 'Saved. Applies to the next game.').then(() => setEditing(false));
          }}
        >
          <h2 className="card-title">Match settings</h2>
          <label className="field">
            <span>Name</span>
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={40} required />
          </label>
          <SettingsFields value={draft} onChange={(s) => setDraft({ ...draft, ...s })} />
          <div className="dialog-actions">
            <button type="button" className="btn ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="btn">Save</button>
          </div>
        </form>
      )}

      {g.match ? (
        <MatchPanel group={g} match={g.match} onChanged={res.reload} />
      ) : (
        <section className="card match-card">
          <h2 className="card-title">Ready when you are</h2>
          <p className="muted">
            First to {g.settings.targetScore} points · {g.settings.boardSize}×{g.settings.boardSize} board · {formatClock(g.settings.roundSeconds * 1000)} rounds.
            Everyone plays each round whenever they like (within 24h). Words two or more of you found are crossed off.
          </p>
          <button className="btn big" disabled={g.members.length < 2} onClick={() => run(() => post(`/groups/${g.id}/matches`))}>
            Start the game
          </button>
          {g.members.length < 2 && <p className="muted small center">Invite at least one more player first.</p>}
        </section>
      )}

      <section>
        <div className="section-head">
          <h3 className="section-title">Players</h3>
          {!full && (
            <button className="link-btn" onClick={() => setAdding((a) => !a)}>
              {adding ? 'Done' : '+ Add friends'}
            </button>
          )}
        </div>

        {adding && !full && (
          <div className="card soft">
            {addable.length === 0 ? (
              <p className="muted small">All your friends are already here. Share the invite code below to bring in others.</p>
            ) : (
              <div className="chips">
                {addable.map((f) => (
                  <button key={f.id} className="chip person" onClick={() => addFriend(f)}>
                    <Avatar user={f} size={20} /> {f.username} <Icon name="plus" size={14} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="list">
          {g.members.map((m) => (
            <div key={m.id} className="list-row">
              <button className="who" onClick={() => showCard(m)} aria-label={`See ${m.username}'s card`}>
                <Avatar user={m} size={38} />
                <div className="grow">
                  <div className="row-title">
                    {m.id === me.id ? 'You' : m.username}
                    {m.id === g.ownerId && <span className="badge tiny">host</span>}
                  </div>
                  <TitleLine user={m} />
                  <div className="row-sub">
                    {m.wins ? (
                      <span className="wins">
                        <Icon name="trophy" size={14} /> {plural(m.wins, 'win')}
                      </span>
                    ) : (
                      'No wins yet'
                    )}
                  </div>
                </div>
              </button>
              {m.id === me.id && (
                <button className="btn small ghost" aria-label={`Leave ${g.name}`} onClick={leave}>
                  Leave
                </button>
              )}
              {isOwner && m.id !== me.id && (
                <button
                  className="btn small ghost"
                  aria-label={`Remove ${m.username}`}
                  onClick={() => confirm(`Remove ${m.username} from this match?`) && run(() => del(`/groups/${g.id}/members/${m.id}`))}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="invite">
          <div>
            <div className="muted small">Invite code</div>
            <div className="code">{g.inviteCode}</div>
          </div>
          <button className="btn small ghost" onClick={invite} disabled={full}>
            <Icon name="share" size={16} /> {full ? 'Full' : 'Share'}
          </button>
        </div>
      </section>

      {g.pastMatches.length > 0 && (
        <section>
          <h3 className="section-title">Past games</h3>
          <div className="list">
            {g.pastMatches.map((m) => (
              <div key={m.id} className="list-row">
                <span className="trophy-small">{m.winner ? <Icon name="trophy" size={20} /> : '—'}</span>
                <div className="grow">
                  <div className="row-title">{m.winner ? `${m.winner.id === me.id ? 'You' : m.winner.username} won` : 'Ended early'}</div>
                  <div className="row-sub">
                    {plural(m.rounds, 'round')} · {m.standings.map((s) => `${s.user.username} ${s.total}`).join(' · ')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
