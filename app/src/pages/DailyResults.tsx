import { Fragment, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { DailyResults as Results, FriendScore, WordStat } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { useMe } from '../auth';
import { Icon } from '../components/icons';
import { MiniBoard } from '../components/MiniBoard';
import { ChipFlow, WordDetail } from '../components/WordDetail';
import { WordGroups } from '../components/WordGroups';
import { Avatar, ErrorBox, PageHeader, Segmented, Spinner, useToast } from '../components/ui';
import { useApi, useCountUp } from '../hooks';
import { formatDay, formatPct, plural, rarityClass, shareText, upper } from '../util';

type Sort = 'rare' | 'long';
/** The tapped word, and which list it was tapped in (its panel opens there). */
type Picked = { word: string; where: string } | null;

function sortWords(words: WordStat[], sort: Sort): WordStat[] {
  return [...words].sort((a, b) =>
    sort === 'rare' ? a.pct - b.pct || b.word.length - a.word.length : b.word.length - a.word.length || a.pct - b.pct,
  );
}

/** Players' percentages only mean something once someone besides you has finished the board. */
function hasStats(data: Results): boolean {
  return data.players - (data.me.finished ? 1 : 0) > 0;
}

type RowProps = { w: WordStat; selected: boolean; onSelect: () => void; players: number; stats: boolean };

function WordRow({ w, selected, onSelect, players, stats }: RowProps) {
  const onlyYou = w.mine && w.count === 1 && players > 1;
  if (!stats) {
    return (
      <button className={`word-row no-stats ${selected ? 'selected' : ''}`} aria-expanded={selected} onClick={onSelect}>
        <span className="word-text">{upper(w.word)}</span>
        <span className="word-pts">+{w.points}</span>
      </button>
    );
  }
  return (
    <button className={`word-row ${selected ? 'selected' : ''} ${rarityClass(w.pct)}`} aria-expanded={selected} onClick={onSelect}>
      <span className="word-text">{upper(w.word)}</span>
      <span className="word-pts">+{w.points}</span>
      <span className="word-bar" aria-hidden>
        <span style={{ width: `${Math.max(2, w.pct)}%` }} />
      </span>
      <span className="word-pct">{onlyYou ? 'Only you!' : formatPct(w.pct)}</span>
    </button>
  );
}

export function DailyResults() {
  const { day = localDay() } = useParams();
  const me = useMe();
  const toast = useToast();
  const res = useApi<Results>(`/daily/${day}/results`, 120_000);
  const [picked, setPicked] = useState<Picked>(null);
  const selected = picked?.word ?? null;
  // Tap a word to open it; tap it again to close.
  const pick = (word: string, where: string) =>
    setPicked((p) => (p?.word === word && p.where === where ? null : { word, where }));
  const pickedIn = (where: string) => (picked?.where === where ? picked.word : null);
  const [sort, setSort] = useState<Sort>('rare');
  const [showMissed, setShowMissed] = useState(false);
  const [openFriend, setOpenFriend] = useState<number | null>(null);

  const data = res.data;
  const stats = !!data && hasStats(data);
  const shownScore = useCountUp(0, data?.me.score ?? 0, !!data?.me.finished, 1000);
  // with no one else to compare against, "rarest" means nothing: longest first, and missed words A-Z
  const mine = useMemo(
    () => (data ? sortWords(data.words.filter((w) => w.mine), stats ? sort : 'long') : []),
    [data, sort, stats],
  );
  const missed = useMemo(
    () =>
      data
        ? [...data.words.filter((w) => !w.mine)].sort((a, b) =>
            stats ? b.pct - a.pct || b.word.length - a.word.length : a.word.localeCompare(b.word),
          )
        : [],
    [data, stats],
  );

  if (res.error) {
    return (
      <>
        <PageHeader title="Results" back="/" />
        <ErrorBox message={res.error} onRetry={res.reload} />
        {res.error.includes('Play') && (
          <Link className="btn big" to={`/play/daily/${day}`}>
            Play this board
          </Link>
        )}
      </>
    );
  }
  if (!data) return <Spinner />;

  const rarest = mine.length ? [...mine].sort((a, b) => a.pct - b.pct)[0] : null;
  const share = async () => {
    const lines = [
      `Wordhoard · ${formatDay(day, { month: 'short', day: 'numeric' })} 🐉`,
      `${data.me.score} pts · ${plural(data.me.words.length, 'word')} of ${data.totalWords}`,
      rarest && stats ? `Rarest find: ${upper(rarest.word)} (${formatPct(rarest.pct)} of players)` : '',
    ].filter(Boolean);
    const r = await shareText(lines.join('\n'));
    if (r === 'copied') toast('Copied to clipboard');
  };

  const myWords = new Set(data.me.words);

  return (
    <div className="results">
      <PageHeader
        title="Daily board"
        sub={formatDay(day, { weekday: 'long', month: 'long', day: 'numeric' })}
        back="/"
        right={
          data.me.finished && (
            <button className="icon-btn" onClick={share} aria-label="Share">
              <Icon name="share" />
            </button>
          )
        }
      />

      <section className="results-hero">
        <div className="results-board">
          <MiniBoard tiles={data.board.tiles} size={data.board.size} word={selected} />
          <div className="muted small center">{selected ? upper(selected) : 'Tap a word to trace it'}</div>
        </div>
        <div className="results-summary">
          {data.me.finished ? (
            <>
              <div className="big-score">{shownScore}</div>
              <div className="muted">points</div>
              <div className="summary-lines">
                <span>
                  <b>{data.me.words.length}</b> of {data.totalWords} words
                </span>
                <span>
                  <b>{Math.round((data.me.score / Math.max(1, data.maxScore)) * 100)}%</b> of max ({data.maxScore})
                </span>
                {data.me.rank && (
                  <span>
                    Rank <b>#{data.me.rank}</b>
                  </span>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="big-score muted">—</div>
              <div className="muted">You didn't play this one</div>
              <div className="summary-lines">
                <span>{data.totalWords} possible words</span>
              </div>
            </>
          )}
        </div>
      </section>

      {data.friends.length > 0 && (
        <section>
          <h3 className="section-title">Friends</h3>
          <div className="list">
            {data.friends.map((f: FriendScore, i) => (
              <div key={f.user.id} className="friend-result">
                <button
                  className={`list-row ${f.user.id === me.id ? 'me' : ''}`}
                  onClick={() => setOpenFriend(openFriend === f.user.id ? null : f.user.id)}
                >
                  <span className="rank">{i + 1}</span>
                  <Avatar user={f.user} size={30} />
                  <div className="grow">
                    <div className="row-title">{f.user.id === me.id ? 'You' : f.user.username}</div>
                    <div className="row-sub">{plural(f.wordCount, 'word')}</div>
                  </div>
                  <strong>{f.score}</strong>
                  <Icon name="chevron" size={16} className={openFriend === f.user.id ? 'turned' : ''} />
                </button>
                {openFriend === f.user.id && (() => {
                  const where = `friend:${f.user.id}`;
                  const words = [...f.words].sort((a, b) => b.length - a.length);
                  const open = pickedIn(where);
                  return (
                    <ChipFlow
                      selectedIndex={open ? words.indexOf(open) : -1}
                      detail={open && <WordDetail word={open} tiles={data.board.tiles} size={data.board.size} />}
                    >
                      {words.map((w) => (
                        <button
                          key={w}
                          className={`chip ${f.user.id !== me.id && myWords.has(w) ? 'shared' : ''} ${open === w ? 'traced' : ''}`}
                          aria-expanded={open === w}
                          onClick={() => pick(w, where)}
                        >
                          {upper(w)}
                        </button>
                      ))}
                    </ChipFlow>
                  );
                })()}
              </div>
            ))}
          </div>
        </section>
      )}

      {mine.length > 0 && (
        <section>
          <div className="section-head">
            <h3 className="section-title">Your words</h3>
            {stats && (
              <Segmented
                value={sort}
                onChange={setSort}
                options={[
                  { value: 'rare', label: 'Rarest' },
                  { value: 'long', label: 'Longest' },
                ]}
              />
            )}
          </div>
          <div className="word-list">
            {mine.map((w) => (
              <Fragment key={w.word}>
                <WordRow w={w} players={data.players} stats={stats} selected={pickedIn('mine') === w.word} onSelect={() => pick(w.word, 'mine')} />
                {pickedIn('mine') === w.word && <WordDetail word={w.word} tiles={data.board.tiles} size={data.board.size} />}
              </Fragment>
            ))}
          </div>
          {stats && <p className="muted small">% = share of players who found that word.</p>}
        </section>
      )}

      <section>
        <button className="section-toggle" onClick={() => setShowMissed((s) => !s)}>
          <span>
            {data.me.finished ? 'Words you missed' : 'All words'} <span className="muted">({missed.length})</span>
          </span>
          <Icon name="chevron" size={18} className={showMissed ? 'turned' : ''} />
        </button>
        {showMissed && (
          <>
            <WordGroups
              words={missed.map((w) => (stats ? { word: w.word, pct: w.pct } : { word: w.word }))}
              selected={pickedIn('missed')}
              onSelect={(w) => pick(w, 'missed')}
              board={data.board}
            />
            {stats && <p className="muted small">Most-found first. % = share of players who found it.</p>}
          </>
        )}
      </section>

      <Link to="/history" className="btn ghost wide">
        <Icon name="history" size={18} /> Past boards
      </Link>
    </div>
  );
}
