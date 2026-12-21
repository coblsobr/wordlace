// Make your player card: pick a title, an emblem and a background from what your achievements
// have unlocked. Each tap saves straight away. Tapping a locked piece says how to get it.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { PlayerProfile, UserSummary, Wardrobe } from '../../../shared/api';
import { post } from '../api';
import { useAuth, useMe } from '../auth';
import { Background, Emblem, styleName } from '../cards/art';
import { PLAIN, PlayerCard } from '../cards/PlayerCard';
import { Icon } from '../components/icons';
import { ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useApi } from '../hooks';

type Part = 'title' | 'emblem' | 'style';
const PARTS: [Part, string][] = [['title', 'Title'], ['emblem', 'Emblem'], ['style', 'Background']];
type Item = Wardrobe['titles'][number] | Wardrobe['emblems'][number];

export function CardEditor() {
  const me = useMe();
  const { keepUser } = useAuth();
  const toast = useToast();
  const res = useApi<Wardrobe>('/me/card');
  const profile = useApi<PlayerProfile>(`/users/${me.id}/card`);
  const [part, setPart] = useState<Part>('title');
  const [picks, setPicks] = useState<Wardrobe['card'] | null>(null);
  const [locked, setLocked] = useState<Item | null>(null);
  useEffect(() => {
    if (res.data) setPicks((p) => p ?? res.data!.card);
  }, [res.data]);

  const pick = useCallback(
    async (item: Item) => {
      if (!item.unlocked) return setLocked(item);
      setLocked(null);
      if (!picks || picks[part] === item.id) return;
      const before = picks;
      setPicks({ ...picks, [part]: item.id });
      try {
        keepUser((await post<{ user: UserSummary }>('/me/card', { [part]: item.id })).user);
      } catch (e) {
        setPicks(before);
        toast((e as Error).message);
      }
    },
    [picks, part, keepUser, toast],
  );

  const w = res.data;
  if (!w || !picks) {
    return (
      <div>
        <PageHeader title="Player card" back="/me" />
        {res.error ? <ErrorBox message={res.error} onRetry={res.reload} /> : <Spinner />}
      </div>
    );
  }

  const items: Item[] = part === 'title' ? w.titles : part === 'emblem' ? w.emblems : w.styles;
  const have = items.filter((i) => i.unlocked);
  const rest = items.filter((i) => !i.unlocked);
  const preview: UserSummary = {
    ...me,
    card: { title: w.titles.find((t) => t.id === picks.title)?.text ?? PLAIN.title, emblem: picks.emblem, style: picks.style },
  };

  const tile = (i: Item) => {
    const on = picks[part] === i.id;
    const cls = `${on ? 'on' : ''} ${i.unlocked ? '' : 'locked'} ${locked?.id === i.id ? 'asked' : ''}`;
    const lock = !i.unlocked && (
      <span className="pick-lock">
        <Icon name="lock" size={13} />
      </span>
    );
    if (part === 'title') {
      return (
        <button key={i.id} className={`pick-title ${cls}`} aria-pressed={on} onClick={() => pick(i)}>
          <span>{'text' in i ? i.text : ''}</span>
          {on && <Icon name="check" size={16} />}
          {lock}
        </button>
      );
    }
    if (part === 'emblem') {
      return (
        <button key={i.id} className={`pick-emblem ${cls}`} aria-pressed={on} aria-label={i.by?.name ?? i.id} onClick={() => pick(i)}>
          <Emblem id={i.id} user={me} />
          {lock}
        </button>
      );
    }
    return (
      <button key={i.id} className={`pick-style ${cls}`} aria-pressed={on} onClick={() => pick(i)}>
        <span className="pick-swatch">
          <Background id={i.id} still />
          {lock}
        </span>
        <span>{styleName(i.id)}</span>
      </button>
    );
  };

  return (
    <div className="card-editor">
      <PageHeader title="Player card" back="/me" />
      {/* The card and the line under it stay put while the choices scroll. */}
      <div className="card-editor-top">
        <PlayerCard user={preview} stats={profile.data?.stats ?? null} />
        <div className="unlock-hint" aria-live="polite">
          {locked?.by ? (
            <>
              <Icon name="lock" size={14} />
              <span>
                <b>{locked.by.name}:</b> {locked.by.description}
              </span>
            </>
          ) : (
            <span>Tap a locked one to see how to get it.</span>
          )}
        </div>
        <div className="part-tabs" role="tablist" aria-label="Part of the card">
          {PARTS.map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={part === id}
              onClick={() => {
                setPart(id);
                setLocked(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={`card picks picks-${part}`} key={part}>
        {have.map(tile)}
      </div>
      <h3 className="section-title">
        Locked <span className="muted">({rest.length})</span>
      </h3>
      <div className={`card picks picks-${part}`} key={`${part}-locked`}>
        {rest.map(tile)}
      </div>
      <Link className="btn ghost wide" to="/achievements">
        <Icon name="trophy" size={18} /> See all achievements
      </Link>
    </div>
  );
}
