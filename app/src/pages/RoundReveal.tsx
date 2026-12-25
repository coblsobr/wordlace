import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { RevealPlayer, RoundReveal, UserSummary } from '../../../shared/api';
import { post } from '../api';
import { useMe } from '../auth';
import { PlayerCard } from '../cards/PlayerCard';
import { Icon } from '../components/icons';
import { MiniBoard } from '../components/MiniBoard';
import { ChipFlow, WordDetail } from '../components/WordDetail';
import { Avatar, AvatarStack, Confetti, ErrorBox, PageHeader, Spinner } from '../components/ui';
import { useBadgeCheck } from '../badges';
import { useApi, useCountUp } from '../hooks';
import { plural, upper } from '../util';
import { haptic } from '../haptics';
import { revealSound, sound } from '../sound';

/** How your shared words get knocked out, old-bowling-alley-cartoon style. Every hit uses the
    next one in a shuffled deck, so even a one-on-one shows a good mix, never the same twice in
    a row; the shuffle is fixed per round, so a replay looks the same. */
const STYLES = ['bowl', 'bomb', 'mallet', 'ufo', 'anvil', 'glove', 'teeth', 'cloud'] as const;
type Style = (typeof STYLES)[number];

/** What flashes up on the screen with each hit. */
const SHOUTS: Record<Style, string[]> = {
  bowl: ['STRIKE!', 'BONK!', 'PIN POW!', 'KER-PLUNK!'],
  bomb: ['KA-BOOM!', 'KABLAM!', 'BOOM!'],
  mallet: ['WHAM!', 'SPLAT!', 'THWACK!', 'BOINK!'],
  ufo: ['YOINK!', 'ZWOOP!', 'BEAM ME UP!', 'ABDUCTED!'],
  anvil: ['CLANG!', 'KLONK!', 'THUD!', 'CLUNK!'],
  glove: ['POW!', 'SOCK!', 'KAPOW!', 'BIFF!'],
  teeth: ['CHOMP!', 'MUNCH!', 'NOM NOM!', 'CRUNCH!'],
  cloud: ['KRAKOOM!', 'FZZZT!', 'CRACKLE!', 'ZZZAP!'],
};

/** Deals styles from a shuffled deck seeded by the round, reshuffling when it runs out. */
function styleDealer(seed: number) {
  // mulberry32: well mixed even for neighbouring seeds, so round 2 doesn't start like round 1
  let s = Math.imul(seed, 0x9e3779b1) >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  let deck: Style[] = [];
  let last: Style | null = null;
  return (): Style => {
    if (!deck.length) {
      deck = [...STYLES];
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      if (deck[deck.length - 1] === last) [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
    }
    last = deck.pop()!;
    return last;
  };
}

type Frame =
  | { t: 'intro'; dur: number }
  | { t: 'enter'; o: number; dur: number } // a player steps up
  // ...and knocks out words you both found. `hold` is the wind-up before the prop moves
  // (bigger words get one), `fall` how long it takes to arrive; it hits at hold + fall.
  | { t: 'strike'; o: number; words: string[]; style: Style; tier: Tier; hold: number; fall: number; dur: number }
  | { t: 'clear'; o: number; dur: number } // they had none of yours (left)
  | { t: 'sweep'; dur: number } // words the others shared between themselves go too
  | { t: 'lit'; n: number; dur: number } // your words that score light up
  | { t: 'totals'; dur: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Bigger words are a bigger deal: 1-point words, 2-3 point words, and 5+ point words. */
type Tier = 'small' | 'medium' | 'big';
const tierOf = (points: number): Tier => (points >= 5 ? 'big' : points >= 2 ? 'medium' : 'small');
const TIMING: Record<Tier, { hold: number; fall: number; after: number }> = {
  small: { hold: 0, fall: 560, after: 700 },
  medium: { hold: 260, fall: 700, after: 820 },
  // a long, fizzing hesitation, then a bigger drop and a bigger bang
  big: { hold: 950, fall: 820, after: 1150 },
};
const impactAt = (f: { hold: number; fall: number }) => f.hold + f.fall;

function sortedWords(p: RevealPlayer) {
  return [...p.words].sort((a, b) => b.word.length - a.word.length || a.word.localeCompare(b.word));
}

interface Plan {
  frames: Frame[];
  focus: RevealPlayer;
  /** The other players who played, in the order they step up. */
  opps: RevealPlayer[];
  /** How many of the focus player's words each opponent also found. */
  sharedCount: number[];
}

/**
 * The reveal timeline. It's told from one sheet (yours, or the leader's if you didn't play):
 * your words go up, then each other player steps up in turn and knocks out the words you
 * both found, then what's left scores.
 */
function buildPlan(data: RoundReveal, meId: number): Plan {
  const played = data.players.filter((p) => !p.missed && p.words.length);
  const mine = played.find((p) => p.user.id === meId);
  const focus = mine ?? [...played].sort((a, b) => b.totalAfter - a.totalAfter)[0] ?? data.players[0];
  const sharedWith = (o: RevealPlayer) =>
    sortedWords(focus).filter((w) => w.sharedWith.includes(o.user.id)).map((w) => w.word);
  const opps = played
    .filter((p) => p.user.id !== focus.user.id)
    .sort((a, b) => sharedWith(b).length - sharedWith(a).length || a.user.username.localeCompare(b.user.username));
  const deal = styleDealer(data.id);

  const frames: Frame[] = [{ t: 'intro', dur: 1400 }];
  const gone = new Set<string>();
  const points = new Map(focus.words.map((w) => [w.word, w.points]));
  opps.forEach((o, i) => {
    // Lowest points first, building up to their biggest hit.
    const fresh = sharedWith(o)
      .filter((w) => !gone.has(w))
      .sort((a, b) => points.get(a)! - points.get(b)! || a.length - b.length || a.localeCompare(b));
    frames.push({ t: 'enter', o: i, dur: 1700 });
    if (!fresh.length) {
      frames.push({ t: 'clear', o: i, dur: 1900 });
      return;
    }
    // Every word gets its own hit, except when there are lots of 1-pointers: those go in twos
    // and threes so it doesn't drag.
    const small = fresh.filter((w) => tierOf(points.get(w)!) === 'small');
    const groups: string[][] = [];
    const per = small.length > 6 ? 3 : small.length > 3 ? 2 : 1;
    for (let k = 0; k < small.length; k += per) groups.push(small.slice(k, k + per));
    for (const w of fresh) if (tierOf(points.get(w)!) !== 'small') groups.push([w]);
    for (const words of groups) {
      const tier = tierOf(Math.max(...words.map((w) => points.get(w)!)));
      const { hold, fall, after } = TIMING[tier];
      frames.push({ t: 'strike', o: i, words, style: deal(), tier, hold, fall, dur: hold + fall + after });
      words.forEach((w) => gone.add(w));
    }
  });
  const othersShared = data.players.some((p) => p.user.id !== focus.user.id && p.words.some((w) => w.sharedWith.some((id) => id !== focus.user.id)));
  if (othersShared) frames.push({ t: 'sweep', dur: 1100 });
  const unique = focus.words.filter((w) => !w.sharedWith.length).length;
  const litDur = unique ? clamp(4200 / unique, 220, 420) : 0;
  for (let n = 1; n <= unique; n++) frames.push({ t: 'lit', n, dur: litDur });
  frames.push({ t: 'totals', dur: 0 });
  return { frames, focus, opps, sharedCount: opps.map((o) => sharedWith(o).length) };
}

/** When a split-flap tile settles: the first after `FLIP_START`, the rest `flipStep(n)` apart. */
const FLIP_START = 150;
const flipStep = (n: number) => Math.min(75, 650 / n);
const FLAPS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/**
 * A long name goes on two rows, broken where it naturally splits ("Bartholomew_Jenkins9" ->
 * BARTHOLOMEW / JENKINS9; "BigSamTheMan" -> BIGSAM / THEMAN), else in half. The underscore
 * at a break is dropped.
 */
function nameRows(name: string): string[][] {
  const chars = name.split('');
  if (chars.length <= 10) return [chars];
  let best = Math.ceil(chars.length / 2);
  let bestCost = Infinity;
  for (let k = 1; k < chars.length; k++) {
    const a = chars[k - 1], b = chars[k];
    const natural = b === '_' || a === '_' || (/[a-z]/.test(a) && /[A-Z]/.test(b)) || (/[A-Za-z]/.test(a) && /\d/.test(b));
    if (!natural) continue;
    const cost = Math.max(k, chars.length - k);
    if (cost < bestCost) [best, bestCost] = [k, cost];
  }
  if (bestCost > 13) best = Math.ceil(chars.length / 2);
  const rows = [chars.slice(0, best), chars.slice(best)].map((r) => r.filter((c, i, all) => !(c === '_' && (i === 0 || i === all.length - 1))));
  return rows.filter((r) => r.length);
}

/**
 * A player's name stepping up, old-scoreboard style: spelled in letter tiles that flutter
 * through random letters and click into place one by one, left to right. `settled` shows
 * it already in place.
 */
function NameFlip({ name, color, settled = false }: { name: string; color: string; settled?: boolean }) {
  const rows = nameRows(name);
  const chars = rows.flat();
  const cols = Math.max(...rows.map((r) => r.length));
  const step = flipStep(chars.length);
  const end = FLIP_START + (chars.length - 1) * step;
  const [t, setT] = useState(settled ? Infinity : 0);
  useEffect(() => {
    if (settled) return;
    const t0 = performance.now();
    const id = setInterval(() => {
      const e = performance.now() - t0;
      setT(e);
      if (e > end) clearInterval(id);
    }, 45);
    return () => clearInterval(id);
  }, [settled, end]);
  return (
    <span className="name-flip" style={{ ['--cols' as string]: cols, ['--c' as string]: color }} aria-label={name}>
      {rows.map((row, r) =>
        row.map((ch, j) => {
          const i = r ? rows[0].length + j : j;
          const set = t >= FLIP_START + i * step;
          const shown = set ? ch.toUpperCase() : FLAPS[(Math.floor(t / 45) * 7 + i * 11) % FLAPS.length];
          return (
            <span key={i} className={`mini-tile flap ${set ? 'set' : 'spin'}`} style={j === 0 && r ? { gridColumnStart: 1 } : undefined} aria-hidden>
              <b>{shown}</b>
            </span>
          );
        }),
      )}
    </span>
  );
}

/** "you", "Sam" and "you, Sam and Jo". */
function nameList(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Stands in for the winner until it's known. */
const FACE_DOWN: UserSummary = { id: 0, username: '?', color: '#6b7285', card: { title: null, emblem: 'letter', style: 'slate' } };

function StandingRow({ p, target, run, rank, isMe, winner }: { p: RevealPlayer; target: number; run: boolean; rank: number; isMe: boolean; winner: boolean }) {
  // On screen from the start of the reveal with last round's totals; this round's points fill in
  // at the end, in space already held for them, so nothing around it moves.
  const total = useCountUp(p.totalBefore, p.totalAfter, run, 1100);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (!run) return setGrown(false);
    const t = setTimeout(() => setGrown(true), 60);
    return () => clearTimeout(t);
  }, [run]);
  const pct = (v: number) => `${Math.min(100, (v / target) * 100)}%`;
  return (
    <div data-uid={p.user.id} className={`standing reveal-standing ${isMe ? 'me' : ''} ${winner && run ? 'winner' : ''}`} style={{ animationDelay: `${rank * 90}ms` }}>
      <span className="rank">{winner && run ? <Icon name="trophy" size={20} className="gold" /> : rank + 1}</span>
      <Avatar user={p.user} size={30} />
      <div className="grow">
        <div className="standing-top">
          <span className="row-title">{isMe ? 'You' : p.user.username}</span>
          <span className="standing-total">
            <span className={`gain ${p.score ? '' : 'zero'} ${run ? '' : 'later'}`}>+{p.score}</span>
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

  const plan = useMemo(() => (data && data.status === 'resolved' ? buildPlan(data, me.id) : null), [data, me.id]);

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

  // Sounds for each step. A hit's run-up sound starts with it; the bang, the thump in your hand
  // and the shake all wait for the moment of impact.
  const stage = useRef<HTMLElement>(null);
  useEffect(() => {
    const f = plan?.frames[idx];
    if (!f) return;
    if (f.t === 'enter') sound('nowup', nameRows(plan.opps[f.o].user.username).flat().length);
    if (f.t === 'clear' && plan.sharedCount[f.o] === 0) sound('gutter');
    if (f.t === 'lit' && f.n === 1) sound('standing');
    if (f.t === 'lit' && f.n > 1) sound('lit', f.n);
    if (f.t === 'totals' && data?.match.status === 'finished') sound('win');
    if (f.t !== 'strike') return;
    const style = f.style;
    const big = f.tier === 'big';
    revealSound(style, 'approach', { ms: impactAt(f), big });
    const t = setTimeout(() => {
      revealSound(style, 'impact', { big });
      haptic(big ? 'bigBoom' : 'boom');
      const shake = big
        ? [0, -9, 8, -6, 5, -3, 2, 0]
        : f.tier === 'medium'
          ? [0, -4, 3, -2, 0]
          : [0, -2, 1, 0];
      stage.current?.animate(
        shake.map((x, k) => ({ transform: `translate(${x}px, ${k % 2 ? -x / 2 : x / 3}px)` })),
        { duration: big ? 520 : 300, easing: 'ease-out' },
      );
    }, impactAt(f));
    return () => clearTimeout(t);
  }, [plan, idx, data?.match.status]);

  // Where each of the focus sheet's words sits: props that come in from the side come from the
  // side with more room. Words never move during the reveal, so this only needs measuring once.
  const sides = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const sheet = stage.current?.querySelector<HTMLElement>('.showdown-sheet');
    if (!sheet || sides.current.size) return;
    const mid = sheet.offsetWidth / 2;
    for (const el of sheet.querySelectorAll<HTMLElement>('.rchip[data-word]')) {
      sides.current.set(el.dataset.word!, el.offsetLeft + el.offsetWidth / 2 < mid ? 1 : -1);
    }
  });

  // The scoreboard re-sorts when this round's points go in: rows slide to their new places.
  const board = useRef<HTMLDivElement>(null);
  const rowTops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const rows = board.current ? [...board.current.querySelectorAll<HTMLElement>('[data-uid]')] : [];
    for (const r of rows) {
      const top = r.offsetTop;
      const was = rowTops.current.get(r.dataset.uid!);
      if (was !== undefined && was !== top) {
        r.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(0.3, 0.8, 0.3, 1)' });
      }
      rowTops.current.set(r.dataset.uid!, top);
    }
  });

  // Once the standings are in, announce any badge this round earned (a first win, say).
  const checkBadges = useBadgeCheck();
  const standingsIn = plan?.frames[idx]?.t === 'totals';
  useEffect(() => {
    if (standingsIn) checkBadges(900);
  }, [standingsIn, checkBadges]);

  if (res.error) return <><PageHeader title="Round" back="/friends" /><ErrorBox message={res.error} onRetry={res.reload} /></>;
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
          <Link className="btn" to={`/groups/${data.groupId}`}>Back to the match</Link>
        </div>
      </div>
    );
  }

  const { frames, focus, opps, sharedCount } = plan;
  const frame = frames[idx];
  // Which of the focus player's words have been knocked out so far, and by whom.
  const outBy = new Map<string, number>();
  const styleOf = new Map<string, Style>();
  let lit = 0;
  let swept = false;
  let active = -1;
  for (let i = 0; i <= idx; i++) {
    const f = frames[i];
    if (f.t === 'strike') for (const w of f.words) (outBy.set(w, f.o), styleOf.set(w, f.style));
    if (f.t === 'enter') active = f.o;
    if (f.t === 'lit') lit = f.n;
    if (f.t === 'sweep') swept = true;
  }
  const done = frame.t === 'totals';
  if (frame.t === 'sweep' || frame.t === 'lit' || done) active = -1;
  const phase = frame.t === 'intro' ? 'intro' : frame.t === 'lit' ? 'tally' : done ? 'totals' : 'cross';
  const striking = frame.t === 'strike' ? new Set(frame.words) : new Set<string>();
  const hitWord = frame.t === 'strike' ? frame.words[0] : null;
  const isMe = focus.user.id === me.id;
  const nameOf = (p: RevealPlayer) => (p.user.id === me.id ? 'You' : p.user.username);
  const focusWords = sortedWords(focus);
  const focusUnique = focusWords.filter((w) => !w.sharedWith.length);
  const litWords = new Set(focusUnique.slice(0, done ? focusUnique.length : lit).map((w) => w.word));
  const running = focusUnique.slice(0, done ? focusUnique.length : lit).reduce((n, w) => n + w.points, 0);
  const ranked = [...data.players].sort((a, b) => b.totalAfter - a.totalAfter || b.score - a.score);
  // The scoreboard shows last round's order until the points are in, then re-sorts.
  const rankedBefore = [...data.players].sort((a, b) => b.totalBefore - a.totalBefore || a.user.username.localeCompare(b.user.username));
  const iWon = data.match.winnerId === me.id;
  const winner = data.players.find((p) => p.user.id === data.match.winnerId);
  const amPlaying = data.players.some((p) => p.user.id === me.id);

  let caption: ReactNode;
  if (frame.t === 'intro') caption = <>{isMe ? 'Your words…' : `${focus.user.username}'s words…`}</>;
  else if (frame.t === 'enter' || frame.t === 'clear') {
    const o = opps[frame.o];
    const n = sharedCount[frame.o];
    caption = (
      <>
        <span className="caption-up">{frame.t === 'enter' ? 'Now up' : 'Up'}</span>
        <NameFlip name={nameOf(o)} color={o.user.color} settled={frame.t === 'clear'} />
        <span className="caption-sub">
          {frame.t === 'clear'
            ? n
              ? `also had ${n === 1 ? 'one' : n} of ${isMe ? 'yours' : 'theirs'}, already crossed off`
              : `didn't find any of ${isMe ? 'your' : 'their'} words`
            : n
              ? `found ${plural(n, 'word')} ${isMe ? 'you' : focus.user.username} found too`
              : 'steps up…'}
        </span>
      </>
    );
  } else if (frame.t === 'strike' && hitWord) {
    const o = opps[frame.o];
    caption = (
      <>
        <span className="caption-word struck" style={{ ['--impact' as string]: `${impactAt(frame)}ms` }}>
          {upper(hitWord)}
        </span>
        <span className="caption-sub">
          {frame.words.length > 1 ? `+ ${plural(frame.words.length - 1, 'more')}: ` : ''}
          {nameOf(o)} had {frame.words.length > 1 ? 'them' : 'it'} too
        </span>
      </>
    );
  } else if (frame.t === 'sweep') caption = <>Words the others shared go too</>;
  else if (frame.t === 'lit')
    caption = focusUnique.length ? <>{isMe ? 'Your' : `${focus.user.username}'s`} unique words score!</> : <>Nothing left to score</>;
  else caption = data.match.status === 'finished' ? <>Final standings</> : <>Standings after round {data.number}</>;

  // The big goofy shout for this moment, bowling-alley scoreboard style.
  let shout: { kind: string; text: string; color?: string } | null = null;
  if (frame.t === 'strike') {
    const list = SHOUTS[frame.style];
    shout = { kind: 'pow', text: list[idx % list.length], color: opps[frame.o].user.color };
  } else if (frame.t === 'clear') shout = { kind: 'pow', text: sharedCount[frame.o] ? 'TOO LATE!' : 'GUTTER BALL!', color: opps[frame.o].user.color };
  else if (frame.t === 'lit' && frame.n === 1) shout = { kind: 'pow', text: 'STILL STANDING!', color: '#2fa36b' };

  // Words more than one person tried, for the section under the standings.
  const finders = new Map<string, number[]>();
  for (const p of data.players) for (const w of p.words) finders.set(w.word, [...(finders.get(w.word) ?? []), p.user.id]);
  const realShared = [...finders].filter(([, by]) => by.length > 1).sort(([a, x], [b, y]) => y.length - x.length || b.length - a.length);
  const who = (ids: number[]) =>
    nameList([...ids].sort((a, b) => (a === me.id ? -1 : b === me.id ? 1 : 0)).map((uid) => (uid === me.id ? 'you' : data.players.find((p) => p.user.id === uid)?.user.username ?? '?')));
  const usersOf = (ids: number[]) => ids.map((uid) => data.players.find((p) => p.user.id === uid)!.user);

  return (
    <div className={`reveal phase-${phase}`}>
      <div className="reveal-top">
        <button className="icon-btn" aria-label="Back to the match" onClick={() => nav(`/groups/${data.groupId}`)}>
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

      <section className="reveal-stage showdown" ref={stage}>
        <div className="showdown-top">
          <MiniBoard tiles={data.board.tiles} size={data.board.size} word={traced ?? hitWord} className="reveal-board" />
          <div className="reveal-caption" key={`${idx}-${frame.t}`}>
            {caption}
          </div>
          {shout && shout.kind === 'pow' && (
            <div
              key={idx}
              className={`bam bam-pow ${frame.t === 'strike' ? `tier-${frame.tier}` : ''}`}
              style={{
                animationDelay: frame.t === 'strike' ? `${impactAt(frame)}ms` : '0ms',
                animationDuration: `${frame.t === 'strike' ? frame.dur - impactAt(frame) : frame.dur}ms`,
                ['--c' as string]: shout.color,
              }}
              aria-hidden
            >
              <span>{shout.text}</span>
            </div>
          )}
        </div>

        {opps.length > 0 && (
          <div className="attackers">
            {opps.map((o, i) => (
              <div
                key={`${o.user.id}-${frame.t === 'strike' && frame.o === i ? idx : 'x'}`}
                className={`attacker ${active === i ? 'on' : ''} ${frame.t === 'strike' && frame.o === i ? 'lunge' : ''} ${active > i || (active === -1 && idx > 0) ? 'been' : ''}`}
                style={{ ['--c' as string]: o.user.color }}
              >
                <Avatar user={o.user} size={34} />
                <span className="attacker-name">{nameOf(o)}</span>
              </div>
            ))}
          </div>
        )}

        {frame.t === 'clear' && sharedCount[frame.o] === 0 && <span key={`g${idx}`} className="gutter-ball" style={{ animationDuration: `${frame.dur}ms` }} aria-hidden />}

        <div className={`sheet showdown-sheet ${isMe ? 'me' : ''}`} style={{ borderTopColor: focus.user.color }}>
          <div className="sheet-head">
            <Avatar user={focus.user} size={26} />
            <span className="sheet-name">{isMe ? 'Your words' : `${focus.user.username}'s words`}</span>
            <span className={`sheet-score ${phase === 'tally' || done ? 'on' : ''}`}>+{done ? focus.score : running}</span>
          </div>
          {focusWords.length === 0 ? (
            <div className="sheet-empty">No words this round</div>
          ) : (
            <ChipFlow
              className="sheet-words big"
              selectedIndex={picked?.player === focus.user.id ? focusWords.findIndex((w) => w.word === picked.word) : -1}
              detail={picked?.player === focus.user.id && <WordDetail compact word={picked.word} tiles={data.board.tiles} size={data.board.size} />}
            >
              {focusWords.map((w) => {
                const by = outBy.get(w.word);
                const out = by !== undefined || (done && w.sharedWith.length > 0);
                const o = by !== undefined ? opps[by] : opps.find((x) => w.sharedWith.includes(x.user.id));
                const style = styleOf.get(w.word) ?? 'bowl';
                const also = w.sharedWith.filter((uid) => uid !== o?.user.id);
                const hitting = frame.t === 'strike' && striking.has(w.word);
                const vars: Record<string, string> = {};
                if (o) vars['--c'] = o.user.color;
                if (hitting) {
                  // which side has more room for things that come in from the side
                  vars['--side'] = String(sides.current.get(w.word) ?? 1);
                  vars['--hold'] = `${frame.hold}ms`;
                  vars['--fall'] = `${frame.fall}ms`;
                  vars['--impact'] = `${impactAt(frame)}ms`;
                }
                return (
                  <button
                    key={w.word}
                    data-word={w.word}
                    className={[
                      'rchip',
                      out ? `out out-${style}` : '',
                      hitting ? `striking tier-${frame.tier}` : '',
                      litWords.has(w.word) ? 'lit' : '',
                    ].join(' ')}
                    style={vars}
                    aria-expanded={picked?.player === focus.user.id && picked.word === w.word}
                    onClick={() => setPicked((cur) => (cur?.word === w.word && cur.player === focus.user.id ? null : { word: w.word, player: focus.user.id }))}
                  >
                    <span className="w">{upper(w.word)}</span>
                    {striking.has(w.word) && (
                      <>
                        <i className="fx" aria-hidden />
                        <i className="fx2" aria-hidden />
                      </>
                    )}
                    {/* The dots and the points always take up their space, so nothing shifts when they appear. */}
                    {w.sharedWith.length > 1 && (
                      <span className="also" aria-label={out ? `also ${who(also)}` : undefined}>
                        {usersOf(also).map((u) => (
                          <span key={u.id} style={{ background: u.color }} />
                        ))}
                      </span>
                    )}
                    {!w.sharedWith.length && <small className="pts">+{w.points}</small>}
                  </button>
                );
              })}
            </ChipFlow>
          )}
        </div>
      </section>

      {!done && (
        <button className="reveal-skip" onClick={() => setIdx(frames.length - 1)}>
          Skip to the scores <Icon name="skip" size={16} />
        </button>
      )}

      {/* The scoreboard is there all along, so the sheets below it never get pushed down; this
          round's points fill in at the end. */}
      <section className={`card reveal-standings ${done ? 'in' : ''}`}>
        {data.match.status === 'finished' && winner && (
          <div className={`winner-banner big ${done ? '' : 'waiting'}`}>
            <span className="trophy">
              <Icon name="trophy" size={30} />
            </span>
            <div>
              <strong>{done ? (iWon ? 'You win the game!' : `${winner.user.username} wins the game!`) : 'Final round…'}</strong>
              <div className="muted small">First to {data.match.targetScore}</div>
            </div>
          </div>
        )}
        {/* The winner's card, face down (and the same size) until the scores are in. */}
        {data.match.status === 'finished' && winner && (
          <div key={done ? 'won' : 'waiting'} className={`winner-card ${done ? 'won' : ''}`}>
            {done ? <PlayerCard user={winner.user} /> : <PlayerCard user={FACE_DOWN} title="Who takes it?" sub={`First to ${data.match.targetScore}`} />}
          </div>
        )}
        <div ref={board} className="reveal-board-rows">
          {(done ? ranked : rankedBefore).map((p, i) => (
            <StandingRow key={p.user.id} p={p} rank={i} target={data.match.targetScore} run={done} isMe={p.user.id === me.id} winner={p.user.id === data.match.winnerId} />
          ))}
        </div>
        <div className="reveal-actions">
          {data.match.status === 'active' && data.match.nextRoundId && amPlaying && (
            <button className={`btn big ${done ? 'pulse' : ''}`} onClick={() => nav(`/play/round/${data.match.nextRoundId}`)}>
              <Icon name="play" size={18} /> Play round {data.number + 1}
            </button>
          )}
          <Link className="btn ghost" to={`/groups/${data.groupId}`}>
            Back to the match
          </Link>
        </div>
      </section>

      {data.players.length > 1 && (
        <div className={`sheets n${Math.min(data.players.length - 1, 8)}`}>
          {data.players
            .filter((p) => p.user.id !== focus.user.id)
            .map((p, pi) => {
              const words = sortedWords(p);
              return (
                <div key={p.user.id} className={`sheet ${p.user.id === me.id ? 'me' : ''}`} style={{ animationDelay: `${pi * 110}ms`, borderTopColor: p.user.color }}>
                  <div className="sheet-head">
                    <Avatar user={p.user} size={24} />
                    <span className="sheet-name">{nameOf(p)}</span>
                    <span className={`sheet-score ${done ? 'on' : ''}`}>+{done ? p.score : 0}</span>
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
                        // Crossed once the focus sheet loses it, or once the others' shared words go.
                        const out = w.sharedWith.length > 0 && (outBy.has(w.word) || swept || done);
                        return (
                          <button
                            key={w.word}
                            className={['rchip', out ? 'crossed' : '', done && !w.sharedWith.length ? 'lit' : ''].join(' ')}
                            aria-expanded={picked?.player === p.user.id && picked.word === w.word}
                            onClick={() => setPicked((cur) => (cur?.word === w.word && cur.player === p.user.id ? null : { word: w.word, player: p.user.id }))}
                          >
                            {upper(w.word)}
                            {/* both labels always take their space, so nothing shifts when they show */}
                            {w.sharedWith.length > 0 && <sup className={out ? '' : 'later'}>×{w.sharedWith.length + 1}</sup>}
                            {!w.sharedWith.length && <small className={done ? '' : 'later'}>+{w.points}</small>}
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
      )}

      {done && (realShared.length > 0 || data.sharedTries.length > 0) && (
        <section className="card tried-together">
          <h3 className="card-title">Tried by more than one of you</h3>
          {realShared.length > 0 && (
            <>
              <div className="tt-label">Words, crossed off</div>
              {realShared.map(([word, by]) => (
                <div key={word} className="tt-row">
                  <span className="tt-word">{upper(word)}</span>
                  <span className="tt-who">{who(by)}</span>
                  <AvatarStack users={usersOf(by)} max={4} size={20} />
                </div>
              ))}
            </>
          )}
          {data.sharedTries.length > 0 && (
            <>
              <div className="tt-label">Not words</div>
              {data.sharedTries.map(({ word, by }) => (
                <div key={word} className="tt-row nope">
                  <span className="tt-word">{upper(word)}</span>
                  <span className="tt-who">tried by {who(by)}</span>
                  <AvatarStack users={usersOf(by)} max={4} size={20} />
                </div>
              ))}
            </>
          )}
        </section>
      )}

      {done && data.match.status === 'finished' && <Confetti key={idx} />}
    </div>
  );
}
