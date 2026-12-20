// An old random board, opened from Settings > History: its board, your words and the ones you missed.
import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { playedAt } from '../components/HistorySection';
import { Empty, PageHeader } from '../components/ui';
import { randomGame } from '../randomHistory';
import { Results, type Played } from './RandomMode';

export function RandomGamePage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const g = useMemo(() => randomGame(id), [id]);
  if (!g) {
    return (
      <div>
        <PageHeader title="Random board" back="/groups?show=history" />
        <Empty icon="dice" title="Not on this phone">
          Random boards are only kept on the phone they were played on.
        </Empty>
      </div>
    );
  }
  const played: Played = { seed: g.id, tiles: g.tiles, size: g.size, all: g.all, found: g.found, score: g.score, maxScore: g.maxScore, newBest: false };
  return (
    <div>
      <PageHeader title={`Random ${g.size}×${g.size}`} sub={playedAt(g.at)} back="/groups?show=history" />
      <Results played={played} replay onNext={() => nav('/random')} onSettings={() => nav('/random')} />
    </div>
  );
}
