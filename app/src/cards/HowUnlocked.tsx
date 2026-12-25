// How something is unlocked, or how and when it was.
import { Icon } from '../components/icons';
import { fullDate, leadIn } from '../util';

export function HowUnlocked({
  unlocked, by, progress, at,
}: {
  unlocked: boolean;
  /** The achievement that unlocks it; null if everyone has it. */
  by: { name: string; description: string } | null;
  progress?: { have: number; need: number };
  at?: number | null;
}) {
  return (
    <div className="how" role="status">
      <div className="how-kicker">
        <Icon name={unlocked ? 'check' : 'lock'} size={14} />
        <span>{!by ? 'Yours from the start' : !unlocked ? 'How to unlock it' : at ? `Unlocked ${fullDate(at)}` : 'Unlocked'}</span>
        {!unlocked && progress && (
          <span className="how-progress">
            <span className="ach-bar">
              <i style={{ width: `${(progress.have / progress.need) * 100}%` }} />
            </span>
            {progress.have.toLocaleString()}/{progress.need.toLocaleString()}
          </span>
        )}
      </div>
      <p>
        {by ? (
          <>
            <b>{leadIn(by.name)}</b> {by.description}
          </>
        ) : (
          'Everyone starts with this one.'
        )}
      </p>
    </div>
  );
}
