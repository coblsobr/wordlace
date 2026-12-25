import { useEffect, useState, type FormEvent } from 'react';
import type { FriendsList, GroupSummary, UserSummary } from '../../../shared/api';
import { localDay } from '../../../shared/game';
import { del, get, post } from '../api';
import { Icon } from '../components/icons';
import { MatchesSection } from '../components/MatchesSection';
import { Avatar, Empty, ErrorBox, PageHeader, Spinner, useToast } from '../components/ui';
import { useShowCard } from '../cards/CardSheet';
import { TitleLine } from '../cards/PlayerCard';
import { useApi } from '../hooks';

/** A player's #tag (their id): names can repeat, tags can't. */
function Tag({ id }: { id: number }) {
  return <span className="name-tag">#{id}</span>;
}

/** The Friends tab: requests waiting for you, your private matches, then your friends. */
export function Friends() {
  const matches = useApi<{ groups: GroupSummary[] }>('/groups', 30_000);
  const res = useApi<FriendsList>(`/friends?day=${localDay()}`, 60_000);
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [suggest, setSuggest] = useState<UserSummary[]>([]);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  const showCard = useShowCard();

  useEffect(() => {
    setHint('');
    const q = query.trim();
    if (q.length < 2) {
      setSuggest([]);
      return;
    }
    const t = setTimeout(() => {
      get<{ users: UserSummary[] }>(`/users/search?q=${encodeURIComponent(q)}`)
        .then((r) => setSuggest(r.users))
        .catch(() => setSuggest([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
      await res.reload();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Names aren't unique, so tapping a search result sends the request to that exact player.
  // Typing works too ("amy", or "amy#42" when several players share the name).
  const add = (target: UserSummary | string) =>
    act(async () => {
      const r = await post<{ status: string; user: UserSummary }>(
        '/friends/request',
        typeof target === 'string' ? { username: target } : { userId: target.id },
      );
      const name = r.user.username;
      toast(r.status === 'accepted' ? `You and ${name} are now friends` : `Request sent to ${name}`);
      setQuery('');
      setSuggest([]);
    });

  // "name#tag" goes straight to that player. A bare name goes straight there only when one
  // player has it; otherwise everyone it could be is listed with their tags to pick from.
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;
    if (/#\d+$/.test(raw)) return add(raw);
    let users: UserSummary[];
    try {
      users = (await get<{ users: UserSummary[] }>(`/users/search?q=${encodeURIComponent(raw)}`)).users;
    } catch (err) {
      toast((err as Error).message);
      return;
    }
    const exact = users.filter((u) => u.username.toLowerCase() === raw.toLowerCase());
    if (exact.length === 1) return add(exact[0]);
    setSuggest(users);
    setHint(
      exact.length > 1
        ? `${exact.length} players are called ${exact[0].username}. Tap the one you mean.`
        : users.length
          ? `No one is called exactly "${raw}". Is it one of these?`
          : `No players found called "${raw}".`,
    );
  };

  const data = res.data;
  const known = new Set([...(data?.friends ?? []), ...(data?.incoming ?? []), ...(data?.outgoing ?? [])].map((u) => u.id));

  const addFriend = (
    <form className="card add-friend" onSubmit={submit}>
      <label className="field">
        <span>Add a friend by username</span>
        <div className="input-row">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="their username, or name#tag"
            autoCapitalize="none"
            autoCorrect="off"
          />
          <button className="btn" disabled={busy || !query.trim()}>
            Add
          </button>
        </div>
      </label>
      {hint && <p className="muted small suggest-hint">{hint}</p>}
      {suggest.length > 0 && (
        <div className="suggest">
          {suggest.map((u) => (
            <button type="button" key={u.id} className="list-row" onClick={() => add(u)} disabled={known.has(u.id)}>
              <Avatar user={u} size={28} />
              <span className="grow row-title">
                {u.username} <Tag id={u.id} />
              </span>
              <span className="muted small">{known.has(u.id) ? 'Added' : 'Tap to add'}</span>
            </button>
          ))}
        </div>
      )}
    </form>
  );

  // Both lists together, so one arriving late doesn't push the other down.
  if ((!data && !res.error) || (!matches.data && !matches.error)) {
    return (
      <div>
        <PageHeader title="Friends" />
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Friends" />

      {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}

      {data && data.incoming.length > 0 && (
        <section>
          <h3 className="section-title">Requests</h3>
          <div className="list">
            {data.incoming.map((u) => (
              <div key={u.id} className="list-row request">
                <Avatar user={u} size={34} />
                <span className="grow row-title">
                  {u.username} <Tag id={u.id} />
                </span>
                <span className="request-actions">
                  <button className="btn small" disabled={busy} onClick={() => act(() => post(`/friends/${u.id}/accept`), `Added ${u.username}`)}>
                    Accept
                  </button>
                  <button className="icon-btn" aria-label="Decline" disabled={busy} onClick={() => act(() => del(`/friends/${u.id}`))}>
                    <Icon name="close" size={18} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <MatchesSection res={matches} />

      {data && (
        <section>
          <h3 className="section-title">Your friends</h3>
          {addFriend}
          {data.friends.length === 0 ? (
            <Empty icon="friends" title="No friends yet">
              Add friends by username to compare daily scores and start private matches.
            </Empty>
          ) : (
            <div className="list">
              {data.friends.map((f) => (
                <div key={f.id} className="list-row">
                  <button className="who" onClick={() => showCard(f)} aria-label={`See ${f.username}'s card`}>
                    <Avatar user={f} size={38} />
                    <div className="grow">
                      <div className="row-title">{f.username}</div>
                      <TitleLine user={f} />
                      <div className="row-sub">{f.today ? `Today: ${f.today.score} pts · ${f.today.wordCount} words` : "Hasn't played today"}</div>
                    </div>
                  </button>
                  <button
                    className="btn small ghost"
                    aria-label={`Remove ${f.username}`}
                    disabled={busy}
                    onClick={() =>
                      confirm(`Remove ${f.username} from your friends? You'll stop seeing each other's daily scores. Private matches you're both in carry on.`) &&
                      act(() => del(`/friends/${f.id}`), `Removed ${f.username}`)
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {data && data.outgoing.length > 0 && (
        <section>
          <h3 className="section-title">Waiting for them to accept</h3>
          <div className="list">
            {data.outgoing.map((u) => (
              <div key={u.id} className="list-row">
                <Avatar user={u} size={30} />
                <span className="grow row-title">
                  {u.username} <Tag id={u.id} />
                </span>
                <button className="btn small ghost" disabled={busy} onClick={() => act(() => del(`/friends/${u.id}`))}>
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
