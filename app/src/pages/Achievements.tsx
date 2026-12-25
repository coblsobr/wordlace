// Every achievement, by kind: how to earn it, how often you have, and what it adds to your card.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useMe } from '../auth';
import { type BadgeList, markSeen, Medal, ThemeChip } from '../badges';
import type { Badge } from '../../../shared/api';
import { Background, Emblem } from '../cards/art';
import { HowUnlocked } from '../cards/HowUnlocked';
import { PLAIN, PlayerCard } from '../cards/PlayerCard';
import { Icon } from '../components/icons';
import { ErrorBox, PageHeader, Segmented, Spinner } from '../components/ui';
import { useHold } from '../hold';
import { useApi } from '../hooks';

type Show = 'all' | 'earned' | 'locked';

/** Your card wearing everything one achievement unlocks, and how it's earned or when it was. */
function Look({ badge, onClose }: { badge: Badge; onClose: () => void }) {
  const me = useMe();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const { title, emblem, style, theme } = badge.unlocks;
  const mine = me.card ?? PLAIN;
  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="card-sheet" role="dialog" aria-label={badge.name} onClick={(e) => e.stopPropagation()}>
        <PlayerCard user={{ ...me, card: { title, emblem: emblem ?? mine.emblem, style: style ?? mine.style } }} />
        <div className="look-how">
          <HowUnlocked unlocked={badge.count > 0} by={badge} progress={badge.progress} at={badge.earnedAt} />
          <p className="look-gets">
            {badge.count > 0 ? 'You got' : 'You get'} {[theme && 'a theme', 'the title', emblem && 'the emblem', style && 'the background'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')}.
            {theme && <ThemeChip id={theme} />}
          </p>
        </div>
        <div className="card-sheet-actions">
          <button className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function Achievements() {
  const me = useMe();
  const res = useApi<BadgeList>('/me/badges');
  const [show, setShow] = useState<Show>('all');
  // Ones you haven't seen yet get a "New" tag this once.
  const [fresh, setFresh] = useState<Map<string, boolean>>(new Map());
  const [look, setLook] = useState<string | null>(null);
  const holding = useHold(setLook);
  const close = useCallback(() => setLook(null), []);
  useEffect(() => {
    if (res.data) setFresh((f) => new Map([...f, ...markSeen(res.data!)]));
  }, [res.data]);

  if (!res.data) {
    return (
      <div>
        <PageHeader title="Achievements" back="/me" />
        {res.error ? <ErrorBox message={res.error} onRetry={res.reload} /> : <Spinner />}
      </div>
    );
  }
  const { badges, sections = [] } = res.data;
  const earned = badges.filter((b) => b.count > 0).length;
  const looked = badges.find((b) => b.id === look);

  return (
    <div className="achievements">
      <PageHeader title="Achievements" sub="Tap one to see what it unlocks" back="/me" />
      <section className="card ach-total">
        <div className="ach-total-top">
          <span>
            <b>{earned}</b> of {badges.length} earned
          </span>
          <Link className="btn small" to="/card">
            Profile
          </Link>
        </div>
        <span className="ach-bar">
          <i style={{ width: `${(earned / Math.max(1, badges.length)) * 100}%` }} />
        </span>
      </section>
      <Segmented
        label="Which achievements"
        value={show}
        onChange={setShow}
        options={[
          { value: 'all', label: 'All' },
          { value: 'earned', label: 'Earned' },
          { value: 'locked', label: 'Still to get' },
        ]}
      />
      {sections.map((s) => {
        const all = badges.filter((b) => b.section === s.id);
        const list = all.filter((b) => show === 'all' || (show === 'earned') === b.count > 0);
        if (!list.length) return null;
        return (
          <section key={s.id}>
            <h3 className="section-title">
              {s.name} <span className="muted">({all.filter((b) => b.count).length} of {all.length})</span>
            </h3>
            <div className="list" {...holding}>
              {list.map((b) => (
                <button key={b.id} data-id={b.id} className={`ach-row ${b.count ? 'earned' : 'locked'}`} onClick={() => setLook(b.id)}>
                  <Medal badge={b} />
                  <div className="grow">
                    <div className="ach-name">
                      {b.name}
                      {fresh.has(b.id) && <span className="medal-new">{fresh.get(b.id) ? 'New' : '+1'}</span>}
                    </div>
                    <div className="ach-desc">{b.description}</div>
                    {b.progress && (
                      <div className="ach-progress">
                        <span className="ach-bar">
                          <i style={{ width: `${(b.progress.have / b.progress.need) * 100}%` }} />
                        </span>
                        {b.progress.have}/{b.progress.need}
                      </div>
                    )}
                    <div className="ach-unlocks">
                      {!b.count && <Icon name="lock" size={12} />}
                      {b.unlocks.theme && <ThemeChip id={b.unlocks.theme} />}
                      <span className="ach-title">{b.unlocks.title}</span>
                      {b.unlocks.emblem && (
                        <span className="ach-emblem">
                          <Emblem id={b.unlocks.emblem} user={me} />
                        </span>
                      )}
                      {b.unlocks.style && (
                        <span className="ach-style">
                          <Background id={b.unlocks.style} still />
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {show === 'earned' && !earned && <p className="muted center">None yet. Play a board and see what you get.</p>}
      {looked && <Look badge={looked} onClose={close} />}
    </div>
  );
}
