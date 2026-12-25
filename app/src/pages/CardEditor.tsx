// Make your player card: pick a title, an emblem and a background from what your achievements
// have unlocked. Each tap saves straight away. Holding any piece (or tapping a locked one) tries it
// on the card at the top, in full colour, and says how it's unlocked or how it was.
// Locked and unlocked ones are listed together, always in the same order.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { PlayerProfile, UserSummary, Wardrobe } from '../../../shared/api';
import { post } from '../api';
import { useAuth, useMe } from '../auth';
import { Background, Emblem, styleName } from '../cards/art';
import { HowUnlocked } from '../cards/HowUnlocked';
import { PLAIN, PlayerCard } from '../cards/PlayerCard';
import { Icon } from '../components/icons';
import { ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useHold } from '../hold';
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
  /** The piece being looked at: held, or locked and tapped. */
  const [look, setLook] = useState<Item | null>(null);
  useEffect(() => {
    if (res.data) setPicks((p) => p ?? res.data!.card);
  }, [res.data]);

  const pick = useCallback(
    async (item: Item) => {
      if (!item.unlocked) return setLook(item);
      setLook(null);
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
  const items: Item[] = !w ? [] : part === 'title' ? w.titles : part === 'emblem' ? w.emblems : w.styles;
  const holding = useHold((id) => setLook(items.find((i) => i.id === id) ?? null));
  if (!w || !picks) {
    return (
      <div>
        <PageHeader title="Player card" back="/me" />
        {res.error ? <ErrorBox message={res.error} onRetry={res.reload} /> : <Spinner />}
      </div>
    );
  }

  const worn = look ? { ...picks, [part]: look.id } : picks;
  const preview: UserSummary = {
    ...me,
    card: { title: w.titles.find((t) => t.id === worn.title)?.text ?? PLAIN.title, emblem: worn.emblem, style: worn.style },
  };

  const tile = (i: Item) => {
    const on = picks[part] === i.id;
    const cls = `${on ? 'on' : ''} ${i.unlocked ? '' : 'locked'} ${look?.id === i.id ? 'asked' : ''}`;
    const lock = !i.unlocked && (
      <span className="pick-lock">
        <Icon name="lock" size={13} />
      </span>
    );
    if (part === 'title') {
      return (
        <button key={i.id} data-id={i.id} className={`pick-title ${cls}`} aria-pressed={on} onClick={() => pick(i)}>
          <span>{'text' in i ? i.text : ''}</span>
          {on && <Icon name="check" size={16} />}
          {lock}
        </button>
      );
    }
    if (part === 'emblem') {
      return (
        <button key={i.id} data-id={i.id} className={`pick-emblem ${cls}`} aria-pressed={on} aria-label={i.by?.name ?? i.id} onClick={() => pick(i)}>
          <Emblem id={i.id} user={me} />
          {lock}
        </button>
      );
    }
    return (
      <button key={i.id} data-id={i.id} className={`pick-style ${cls}`} aria-pressed={on} onClick={() => pick(i)}>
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
        {/* What's said about a piece goes over the numbers, so nothing below moves. */}
        <div className="card-editor-show" onClick={() => setLook(null)}>
          <PlayerCard user={preview} stats={profile.data?.stats ?? null} />
          <div className="unlock-hint">Hold any of them to see how it's unlocked.</div>
          {look && <HowUnlocked {...look} />}
        </div>
        <div className="part-tabs" role="tablist" aria-label="Part of the card">
          {PARTS.map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={part === id}
              onClick={() => {
                setPart(id);
                setLook(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={`card picks picks-${part}`} key={part} {...holding}>
        {items.map(tile)}
      </div>
      <Link className="btn ghost wide" to="/achievements">
        <Icon name="trophy" size={18} /> See all achievements
      </Link>
    </div>
  );
}
