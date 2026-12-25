import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { PlaySession, RoundReveal } from '../../../shared/api';
import { get, post } from '../api';
import { ErrorBox, PageHeader, Spinner } from '../components/ui';
import { GameScreen, setupFromSession, type Times } from '../game/GameScreen';

export function RoundPlay() {
  const { id } = useParams();
  const nav = useNavigate();
  const [session, setSession] = useState<PlaySession | null>(null);
  const [info, setInfo] = useState<RoundReveal | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await get<RoundReveal>(`/rounds/${id}`);
        if (cancelled) return;
        setInfo(r);
        const s = await post<PlaySession>(`/rounds/${id}/start`);
        if (!cancelled) setSession(s);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const onSave = useCallback((words: string[], tries: string[], times: Times) => post(`/rounds/${id}/words`, { words, tries, times }), [id]);
  const onFinish = useCallback((words: string[], tries: string[], times: Times) => post(`/rounds/${id}/finish`, { words, tries, times }), [id]);
  const onDone = useCallback(async () => {
    // If we were the last one to play, the round is scored right away: go watch it.
    try {
      const r = await get<RoundReveal>(`/rounds/${id}`);
      nav(r.status === 'resolved' ? `/round/${id}` : `/groups/${r.groupId}`, { replace: true });
    } catch {
      nav(info ? `/groups/${info.groupId}` : '/friends', { replace: true });
    }
  }, [id, nav, info]);

  const game = useMemo(() => (session ? setupFromSession(session) : null), [session]);

  if (error) {
    return (
      <>
        <PageHeader title="Round" back={info ? `/groups/${info.groupId}` : '/friends'} />
        <ErrorBox message={error} />
      </>
    );
  }
  if (!game || !info) return <Spinner label="Shuffling letters…" />;

  return (
    <GameScreen
      game={game}
      storageKey={`wl.round.${id}`}
      title={`${info.groupName} · Round ${info.number}`}
      onSave={onSave}
      onFinish={onFinish}
      onDone={onDone}
    />
  );
}
