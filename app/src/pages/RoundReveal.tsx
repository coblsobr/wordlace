import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { RevealPlayer, RoundReveal } from '../../../shared/api';
import { post } from '../api';
import { useMe } from '../auth';
import { Icon } from '../components/icons';
import { MiniBoard } from '../components/MiniBoard';
import { ChipFlow, WordDetail } from '../components/WordDetail';
import { Avatar, Confetti, ErrorBox, PageHeader, Spinner } from '../components/ui';
import { useBadgeCheck } from '../badges';
import { useApi, useCountUp } from '../hooks';
import { plural, upper } from '../util';
import { haptic } from '../haptics';

type Frame =
  | { t: 'intro'; dur: number }
  | { t: 'hit'; words: string[]; dur: number }
  | { t: 'cross'; words: string[]; dur: number }
  | { t: 'tally'; dur: number }
  | { t: 'lit'; n: number; dur: number }
  | { t: 'totals'; dur: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function sortedWords(p: RevealPlayer) {
  return [...p.words].sort((a, b) => b.word.length - a.word.length || a.word.localeCompare(b.word));
}

/** Builds the reveal timeline: cross off shared words one by one, then count up what's left. */
function buildFrames(data: RoundReveal): { frames: Frame[]; shared: string[]; finders: Map<string, number> } {
  const finders = new Map<string, number>();
  for (const p of data.players) for (const w of p.words) if (w.sharedWith.length) finders.set(w.word, w.sharedWith.length + 1);
  const shared = [...finders.keys()].sort((a, b) => finders.get(b)! - finders.get(a)! || b.length - a.length || a.localeCompare(b));

  const frames: Frame[] = [{ t: 'intro', dur: 1300 }];
  // Cross words off one at a time, or in small batches when lots were shared,
  // so this part never drags on for more than ~6 seconds.
  const steps = Math.min(shared.length, 16);
  const batches: string[][] = Array.from({ length: steps }, () => []);
  shared.forEach((w, i) => batches[Math.floor((i * steps) / shared.length)].push(w));
  const per = steps ? 5600 / steps : 0;
  for (const words of batches) {
    frames.push({ t: 'hit', words, dur: clamp(per * 0.58, 200, 650) });
    frames.push({ t: 'cross', words, dur: clamp(per * 0.42, 150, 420) });
  }
  frames.push({ t: 'tally', dur: 700 });
  const maxUnique = Math.max(0, ...data.players.map((p) => p.words.filter((w) => !w.sharedWith.length).length));
  const litDur = maxUnique ? clamp(4200 / maxUnique, 120, 420) : 0;
  for (let n = 1; n <= maxUnique; n++) frames.push({ t: 'lit', n, dur: litDur });
  frames.push({ t: 'totals', dur: 0 });
  return { frames, shared, finders };
}

function StandingRow({ p, target, run, rank, isMe, winner }: { p: RevealPlayer; target: number; run: boolean; rank: number; isMe: boolean; winner: boolean }) {
  const total = useCountUp(p.totalBefore, p.totalAfter, run, 1100);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (!run) return setGrown(false);
    const t = setTimeout(() => setGrown(true), 60);
    return () => clearTimeout(t);
  }, [run]);
  const pct = (v: number) => `${Math.min(100, (v / target) * 100)}%`;
  return (
    <div className={`standing reveal-standing ${isMe ? 'me' : ''} ${winner ? 'winner' : ''}`} style={{ animationDelay: `${rank * 90}ms` }}>
      <span className="rank">{winner ? <Icon name="trophy" size={20} className="gold" /> : rank + 1}</span>
      <Avatar user={p.user} size={30} />
      <div className="grow">
        <div className="standing-top">
          <span className="row-title">{isMe ? 'You' : p.user.username}</span>
          <span className="standing-total">
            <span className={`gain ${p.score ? '' : 'zero'}`}>+{p.score}</span>
            <b>{total}</b>
            <span className="muted">/{target}</span>
          </span>
        </div>
        <div className="progress">
          <div className="before" style={{ width: pct(p.totalBefore), background: p.user.color }} />
          <div className="after" style={{ width: grown ? pct(p.totalAfter) : pct(p.totalBefore), background: p.user.color }} />
        </div>
      </div>
    </div>
  );
}

export function RoundRevealPage() {
  const { id } = useParams();
  const me = useMe();
  const nav = useNavigate();
  const res = useApi<RoundReveal>(`/rounds/${id}`);
  const data = res.data;
  const [idx, setIdx] = useState(0);
  // The tapped word and whose sheet it was tapped on (its panel opens there). Tap again to close.
  const [picked, setPicked] = useState<{ word: string; player: number } | null>(null);
  const traced = picked?.word ?? null;

  const plan = useMemo(() => (data && data.status === 'resolved' ? buildFrames(data) : null), [data]);

  // Mark as watched.
  useEffect(() => {
    if (data?.status === 'resolved') post(`/rounds/${data.id}/seen`).catch(() => {});
  }, [data?.id, data?.status]);

  // Play the timeline.
  useEffect(() => {
    if (!plan || idx >= plan.frames.length - 1) return;
    const t = setTimeout(() => setIdx((i) => i + 1), plan.frames[idx].dur);
    return () => clearTimeout(t);
  }, [plan, idx]);

  useEffect(() => setIdx(0), [id]);

  // A tick as each shared word is crossed off.
  useEffect(() => {
    if (plan?.frames[idx]?.t === 'cross') haptic('cross');
  }, [plan, idx]);

  // Once the standings are in, announce any badge this round earned (a first win, say).
  const checkBadges = useBadgeCheck();
  const standingsIn = plan?.frames[idx]?.t === 'totals';
  useEffect(() => {
    if (standingsIn) checkBadges(900);
  }, [standingsIn, checkBadges]);

  if (res.error) return <><PageHeader title="Round" back="/groups" /><ErrorBox message={res.error} onRetry={res.reload} /></>;
  if (!data) return <Spinner />;

  if (data.status !== 'resolved' || !plan) {
    const mine = data.players.find((p) => p.user.id === me.id);
    return (
      <div>
        <PageHeader title={`Round ${data.number}`} sub={data.groupName} back={`/groups/${data.groupId}`} />
        <div className="card center">
          <h2>Not everyone has played yet</h2>
          <p className="muted">The reveal starts as soon as the last player finishes.</p>
          {mine && mine.words.length > 0 && (
            <div className="chips">
              {sortedWords(mine).map((w) => (
                <span key={w.word} className="chip">{upper(w.word)}</span>
              ))}
            </div>
          )}
          <Link className="btn" to={`/groups/${data.groupId}`}>Back to group</Link>
        </div>
      </div>
    );
  }

  const { frames, shared, finders } = plan;
  const frame = frames[idx];
  const crossed = new Set<string>();
  let lit = 0;
  for (let i = 0; i <= idx; i++) {
    const f = frames[i];
    if (f.t === 'cross') for (const w of f.words) crossed.add(w);
    if (f.t === 'lit') lit = f.n;
  }
  const hitWords = frame.t === 'hit' || frame.t === 'cross' ? frame.words : [];
  const hitSet = new Set(hitWords);
  const hitWord = hitWords[0] ?? null;
  const phase = frame.t === 'intro' ? 'intro' : frame.t === 'hit' || frame.t === 'cross' ? 'cross' : frame.t === 'totals' ? 'totals' : 'tally';
  const done = frame.t === 'totals';
  const ranked = [...data.players].sort((a, b) => b.totalAfter - a.totalAfter || b.score - a.score);
  const iWon = data.match.winnerId === me.id;
  const winner = data.players.find((p) => p.user.id === data.match.winnerId);
  const amPlaying = data.players.some((p) => p.user.id === me.id);
  const names = (word: string) =>
    data.players.filter((p) => p.words.some((w) => w.word === word)).map((p) => (p.user.id === me.id ? 'you' : p.user.username));

  let caption: ReactNode;
  if (phase === 'intro') caption = <>Here's what everyone found…</>;
  else if (phase === 'cross' && hitWord) {
    caption = (
      <>
        <span className={`caption-word ${frame.t === 'cross' ? 'struck' : ''}`}>{upper(hitWord)}</span>
        <span className="caption-sub">
          {hitWords.length > 1
            ? `+ ${plural(hitWords.length - 1, 'more shared word')}: crossed off`
            : `found by ${names(hitWord).join(' & ')}: crossed off`}
        </span>
      </>
    );
  } else if (phase === 'tally') caption = shared.length ? <>Unique words score!</> : <>No shared words this round. Everything counts!</>;
  else caption = data.match.status === 'finished' ? <>Final standings</> : <>Standings after round {data.number}</>;

  return (
    <div className={`reveal phase-${phase}`}>
      <div className="reveal-top">
        <button className="icon-btn" aria-label="Back to group" onClick={() => nav(`/groups/${data.groupId}`)}>
          <Icon name="back" />
        </button>
        <div className="grow">
          <div className="reveal-title">Round {data.number}</div>
          <div className="muted small">{data.groupName}</div>
        </div>
        {!done ? (
          <button className="btn small ghost" onClick={() => setIdx(frames.length - 1)}>
            Skip <Icon name="skip" size={14} />
          </button>
        ) : (
          <button className="btn small ghost" onClick={() => setIdx(0)}>
            <Icon name="replay" size={16} /> Replay
          </button>
        )}
      </div>

      <div className="reveal-stage">
        <MiniBoard tiles={data.board.tiles} size={data.board.size} word={traced ?? hitWord} className="reveal-board" />
        <div className="reveal-caption" key={`${phase}-${hitWord ?? ''}`}>
          {caption}
        </div>
      </div>

      {done && (
        <section className="card reveal-standings">
          {data.match.status === 'finished' && winner && (
            <div className="winner-banner big">
              <span className="trophy">
                <Icon name="trophy" size={30} />
              </span>
              <div>
                <strong>{iWon ? 'You win the game!' : `${winner.user.username} wins the game!`}</strong>
                <div className="muted small">First to {data.match.targetScore}</div>
              </div>
            </div>
          )}
          {ranked.map((p, i) => (
            <StandingRow key={p.user.id} p={p} rank={i} target={data.match.targetScore} run={done} isMe={p.user.id === me.id} winner={p.user.id === data.match.winnerId} />
          ))}
          <div className="reveal-actions">
            {data.match.status === 'active' && data.match.nextRoundId && amPlaying && (
              <button className="btn big pulse" onClick={() => nav(`/play/round/${data.match.nextRoundId}`)}>
                <Icon name="play" size={18} /> Play round {data.number + 1}
              </button>
            )}
            <Link className="btn ghost" to={`/groups/${data.groupId}`}>
              Back to group
            </Link>
          </div>
        </section>
      )}

      <div className={`sheets n${Math.min(data.players.length, 8)}`}>
        {data.players.map((p, pi) => {
          const words = sortedWords(p);
          const unique = words.filter((w) => !w.sharedWith.length);
          const litWords = new Set(unique.slice(0, lit).map((w) => w.word));
          const roundSoFar = unique.slice(0, lit).reduce((s, w) => s + w.points, 0);
          return (
            <div key={p.user.id} className={`sheet ${p.user.id === me.id ? 'me' : ''}`} style={{ animationDelay: `${pi * 110}ms`, borderTopColor: p.user.color }}>
              <div className="sheet-head">
                <Avatar user={p.user} size={24} />
                <span className="sheet-name">{p.user.id === me.id ? 'You' : p.user.username}</span>
                <span className={`sheet-score ${phase === 'tally' || done ? 'on' : ''}`}>+{done ? p.score : roundSoFar}</span>
              </div>
              {p.missed ? (
                <div className="sheet-empty">Didn't play this round</div>
              ) : words.length === 0 ? (
                <div className="sheet-empty">No words</div>
              ) : (
                <ChipFlow
                  className="sheet-words"
                  selectedIndex={picked?.player === p.user.id ? words.findIndex((w) => w.word === picked.word) : -1}
                  detail={picked?.player === p.user.id && <WordDetail compact word={picked.word} tiles={data.board.tiles} size={data.board.size} />}
                >
                  {words.map((w) => {
                    const isShared = w.sharedWith.length > 0;
                    const cls = [
                      'rchip',
                      isShared && hitSet.has(w.word) && !crossed.has(w.word) ? 'hit' : '',
                      isShared && crossed.has(w.word) ? 'crossed' : '',
                      litWords.has(w.word) ? 'lit' : '',
                      done && !isShared ? 'lit' : '',
                    ].join(' ');
                    return (
                      <button
                        key={w.word}
                        className={cls}
                        aria-expanded={picked?.player === p.user.id && picked.word === w.word}
                        onClick={() =>
                          setPicked((cur) => (cur?.word === w.word && cur.player === p.user.id ? null : { word: w.word, player: p.user.id }))
                        }
                      >
                        {upper(w.word)}
                        {isShared && crossed.has(w.word) && <sup>×{finders.get(w.word)}</sup>}
                        {(litWords.has(w.word) || (done && !isShared)) && <small>+{w.points}</small>}
                      </button>
                    );
                  })}
                </ChipFlow>
              )}
              <div className="sheet-foot muted small">
                {plural(words.length, 'word')} found
                {done && p.rawScore !== p.score && ` · ${p.rawScore - p.score} pts crossed off`}
              </div>
            </div>
          );
        })}
      </div>

      {done && data.match.status === 'finished' && <Confetti key={idx} />}
    </div>
  );
}
