// Draws a player card's pieces: the emblem and the background.
import { memo } from 'react';
import type { UserSummary } from '../../../shared/api';
import { EMBLEMS, emblemSvg } from './emblems';
import { STYLES } from './styles';

const svgs = new Map<string, string>();
function svg(id: string): string {
  let s = svgs.get(id);
  if (!s) svgs.set(id, (s = emblemSvg(id) ?? ''));
  return s;
}

/** An emblem by id. "letter" (and any this version doesn't know) is the player's initial on their colour. */
export const Emblem = memo(function Emblem({ id, user }: { id: string; user: Pick<UserSummary, 'username' | 'color'> }) {
  if (!(id in EMBLEMS)) {
    return (
      <span className="pcard-letter" style={{ ['--c' as string]: user.color }}>
        {user.username.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return <span className="pcard-art" dangerouslySetInnerHTML={{ __html: svg(id) }} />;
});

/** A card background; `still` keeps the moving ones from moving (in long lists). */
export const Background = memo(function Background({ id, still }: { id: string; still?: boolean }) {
  const s = STYLES[id] ?? STYLES.felt;
  return <i className={`pcard-bg ${still ? 'still' : ''}`} data-move={s.move} data-style={id} style={{ background: s.bg }} />;
});

export const styleName = (id: string) => STYLES[id]?.name ?? 'Background';

/** Emblems that can stand in for the initial on a player's round counter. */
export const hasEmblem = (user: UserSummary) => !!user.card && user.card.emblem in EMBLEMS;
