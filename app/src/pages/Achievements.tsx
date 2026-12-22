// Every achievement, by kind: how to earn it, how often you have, and what it adds to your card.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { UserSummary } from '../../../shared/api';
import { ApiError, post } from '../api';
import { useAuth, useMe } from '../auth';
import { type BadgeList, forgetSeen, markSeen, Medal, ThemeChip } from '../badges';
import { Background, Emblem } from '../cards/art';
import { Icon } from '../components/icons';
import { ErrorBox, PageHeader, Segmented, Spinner, useToast } from '../components/ui';
import { useApi } from '../hooks';
import { resetThemes } from '../theme';

type Show = 'all' | 'earned' | 'locked';

export function Achievements() {
  const me = useMe();
  const { keepUser } = useAuth();
  const toast = useToast();
  const res = useApi<BadgeList>('/me/badges');
  const [show, setShow] = useState<Show>('all');
  // Ones you haven't seen yet get a "New" tag this once.
  const [fresh, setFresh] = useState<Map<string, boolean>>(new Map());
  useEffect(() => {
    if (res.data) setFresh((f) => new Map([...f, ...markSeen(res.data!)]));
  }, [res.data]);

  const reset = async () => {
    if (!confirm('Reset your achievements? Every theme, title, emblem and background locks again, and only games from now on count. Your stats and history stay.')) return;
    try {
      const { user } = await post<{ user: UserSummary }>('/me/badges/reset', {});
      forgetSeen();
      resetThemes();
      keepUser(user);
      setFresh(new Map());
      setShow('all');
      window.scrollTo(0, 0);
      res.reload();
      toast('Achievements reset');
    } catch (e) {
      toast(e instanceof ApiError && e.status === 404 ? 'The server needs to update first. Try again in a few minutes.' : "Couldn't reset them. Try again.");
    }
  };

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

  return (
    <div className="achievements">
      <PageHeader title="Achievements" sub="They unlock themes and parts of your card" back="/me" />
      <section className="card ach-total">
        <div className="ach-total-top">
          <span>
            <b>{earned}</b> of {badges.length} earned
          </span>
          <Link className="btn small" to="/card">
            My card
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
            <div className="list">
              {list.map((b) => (
                <div key={b.id} className={`ach-row ${b.count ? 'earned' : 'locked'}`}>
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
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {show === 'earned' && !earned && <p className="muted center">None yet. Play a board and see what you get.</p>}
      <button type="button" className="link-btn danger center-block" onClick={reset}>
        Reset achievements
      </button>
    </div>
  );
}
