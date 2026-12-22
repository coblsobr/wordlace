// Your stats over all your timed games, the last 10, or just the last one: the best and the average
// of each, or for the last game, how it went next to your all-time average. The rows are the same
// for all three, so nothing moves when you switch.
import { useState } from 'react';
import { Link } from 'react-router';
import type { GameRef, StatLine, StatRecords } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { randomGame } from '../randomHistory';
import { formatDay, upper } from '../util';
import { Icon } from './icons';
import { Segmented } from './ui';

type Range = 'all' | 'last10' | 'last';

/** "48m", "3h 12m", or "26h" once it's a lot. */
export function timePlayed(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  return h < 10 ? `${h}h ${minutes % 60}m` : `${h}h`;
}

/** The page that shows a game. Random boards only have one on the phone they were played on. */
function linkTo(g: GameRef): string | null {
  if (g.kind === 'daily') return `/results/${g.id}`;
  if (g.kind === 'match') return `/round/${g.id}`;
  return randomGame(g.id) ? `/random/game/${g.id}` : null;
}

const KIND = { daily: 'Daily board', match: 'Private match', random: 'Random board' };
const describe = (g: GameRef) => `${KIND[g.kind]} · ${formatDay(g.kind === 'daily' ? g.id : localDay(new Date(g.at)), { month: 'short', day: 'numeric' })}`;

export function StatsTable({ records }: { records: StatRecords }) {
  const [range, setRange] = useState<Range>('all');
  const now = records[range];
  const all = records.all;
  if (!now || !all) return null;
  const last = range === 'last';
  const pct = (n: number) => `${Math.round(n)}%`;
  const plain = (n: number) => String(n);

  const rows: { label: string; line: StatLine | null; usual: StatLine | null; show: (n: number) => string }[] = [
    { label: 'Score', line: now.score, usual: all.score, show: plain },
    { label: 'Words', line: now.words, usual: all.words, show: plain },
    { label: '% of board', line: now.share, usual: all.share, show: pct },
    { label: 'Words a minute', line: now.wpm, usual: all.wpm, show: plain },
    { label: 'Most in a minute', line: now.minute, usual: all.minute, show: plain },
  ];
  const lastLink = last ? linkTo(now.last) : null;
  const row = (label: string, first: string, second: string, to: string | null) => {
    const cells = (
      <>
        <span className="st-label">{label}</span>
        <b className="st-best">{first}</b>
        <span className="st-avg">{second}</span>
        <span className="st-go">{to && <Icon name="chevron" size={14} />}</span>
      </>
    );
    return to ? (
      <Link key={label} to={to} className="st-row">
        {cells}
      </Link>
    ) : (
      <div key={label} className="st-row">
        {cells}
      </div>
    );
  };

  return (
    <>
      <Segmented
        label="Which games"
        value={range}
        onChange={setRange}
        options={[
          { value: 'all', label: 'All time' },
          { value: 'last10', label: 'Last 10' },
          { value: 'last', label: 'Last game' },
        ]}
      />
      <section className="card stats-table">
        <div className="st-row st-head">
          <span className="st-label">{last ? describe(now.last) : range === 'all' ? 'Every timed game' : now.games < 10 ? `Your ${now.games} so far` : 'Your last 10 games'}</span>
          <span className="st-best">{last ? 'Game' : 'Best'}</span>
          <span className="st-avg">{last ? 'Usual' : 'Average'}</span>
          <span className="st-go" />
        </div>
        {rows.map((r) => row(r.label, r.line ? r.show(r.line.best) : '–', (last ? r.usual : r.line) ? r.show((last ? r.usual : r.line)!.average) : '–', last ? lastLink : r.line && linkTo(r.line.game)))}
        {row('Accuracy', last && now.accuracy !== null ? pct(now.accuracy) : last ? '–' : '', (last ? all : now).accuracy !== null ? pct((last ? all : now).accuracy!) : '–', null)}
        {now.word &&
          (() => {
            const to = linkTo(now.word.game);
            const cells = (
              <>
                <span className="st-label">Best word</span>
                <span className="st-word">
                  <b>{upper(now.word.word)}</b> {now.word.points} {now.word.points === 1 ? 'pt' : 'pts'}
                </span>
                <span className="st-go">{to && <Icon name="chevron" size={14} />}</span>
              </>
            );
            return to ? (
              <Link to={to} className="st-row">
                {cells}
              </Link>
            ) : (
              <div className="st-row">{cells}</div>
            );
          })()}
      </section>
    </>
  );
}
