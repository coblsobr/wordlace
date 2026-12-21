// A player's card: their emblem, title and background, and (when given) their numbers.
import type { ReactNode } from 'react';
import type { PlayerCard as Card, PlayerProfile, UserSummary } from '../../../shared/api';
import { Background, Emblem } from './art';

/** What a player who hasn't made a card yet has (the same as the server's DEFAULT_CARD). */
export const PLAIN: Card = { title: 'Word Hunter', emblem: 'letter', style: 'felt' };

export function PlayerCard({
  user, stats, still, title, sub,
}: {
  user: UserSummary;
  stats?: PlayerProfile['stats'] | null;
  still?: boolean;
  /** Shown instead of their title and name (while the winner's still a secret). */
  title?: string;
  sub?: ReactNode;
}) {
  const card = user.card ?? PLAIN;
  const words = title ?? card.title ?? PLAIN.title!;
  return (
    <div className="pcard">
      <Background id={card.style} still={still} />
      <div className="pcard-main">
        <span className="pcard-emblem">
          <Emblem id={card.emblem} user={user} />
        </span>
        <div className="pcard-text">
          <div className={`pcard-title ${words.length > 18 ? 'long' : ''}`}>{words}</div>
          <div className="pcard-name">
            {sub ?? (
              <>
                {user.username} <small>#{user.id}</small>
              </>
            )}
          </div>
        </div>
      </div>
      {stats !== undefined && (
        <div className="pcard-stats">
          <span>
            <b>{stats?.best ?? '–'}</b> Best score
          </span>
          <span>
            <b>{stats?.streak ?? '–'}</b> Best streak
          </span>
          <span>
            <b>{stats?.wins ?? '–'}</b> Match wins
          </span>
          <span>
            <b>{stats ? `${stats.earned}/${stats.of}` : '–'}</b> Achieved
          </span>
        </div>
      )}
    </div>
  );
}

/** A player's title, for under their name in lists; nothing until they've made a card. */
export function TitleLine({ user }: { user: UserSummary }) {
  return user.card?.title ? <span className="title-line">{user.card.title}</span> : null;
}
