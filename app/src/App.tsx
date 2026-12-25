import { useEffect } from 'react';
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router';
import type { GroupSummary } from '../../shared/api';
import { AuthProvider, useAuth } from './auth';
import { CardSheetProvider } from './cards/CardSheet';
import { Icon } from './components/icons';
import { Spinner, ToastProvider } from './components/ui';
import { useApi } from './hooks';
import { Achievements } from './pages/Achievements';
import { CardEditor } from './pages/CardEditor';
import { DailyPlay } from './pages/DailyPlay';
import { DailyResults } from './pages/DailyResults';
import { Friends } from './pages/Friends';
import { GroupDetailPage } from './pages/GroupDetail';
import { History } from './pages/History';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { Profile } from './pages/Profile';
import { RandomGamePage } from './pages/RandomGame';
import { RandomMode } from './pages/RandomMode';
import { RoundPlay } from './pages/RoundPlay';
import { RoundRevealPage } from './pages/RoundReveal';
import { catchUpBadges } from './badges';
import { sendOldBoards, sendRandomBoards } from './randomSync';

const TABS = [
  { to: '/', icon: 'today', label: 'Today', end: true },
  { to: '/friends', icon: 'groups', label: 'Friends', also: /^\/groups\// },
  { to: '/random', icon: 'dice', label: 'Play', center: true },
  { to: '/history', icon: 'history', label: 'History', also: /^\/random\/game\// },
  { to: '/me', icon: 'settings', label: 'Settings' },
];

/** How many private matches are waiting on you: a round to play or finish, or results to see. */
function useMatchesWaiting(): number {
  const loc = useLocation();
  const groups = useApi<{ groups: GroupSummary[] }>('/groups', 45_000);
  // Check again whenever you move between screens (you may just have played your round).
  const { reload } = groups;
  useEffect(() => {
    reload();
  }, [loc.pathname, reload]);
  return (groups.data?.groups ?? []).filter((g) => g.match && ['play', 'playing', 'reveal'].includes(g.match.myState)).length;
}

function TabBar() {
  const waiting = useMatchesWaiting();
  const path = useLocation().pathname;
  return (
    <nav className="tabbar">
      {TABS.map((t) =>
        t.center ? (
          // The die in the middle deals a random board.
          <NavLink key={t.to} to={t.to} className="tab-play" aria-label="Play a random board">
            <span className="tab-play-token">
              <Icon name="dice" size={24} />
            </span>
            <span>{t.label}</span>
          </NavLink>
        ) : (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => (isActive || t.also?.test(path) ? 'on' : '')}>
            <span className="tab-icon">
              <Icon name={t.icon} />
              {t.to === '/friends' && waiting > 0 && (
                <span className="tab-badge" aria-label={`${waiting} waiting on you`}>
                  {waiting > 9 ? '9+' : waiting}
                </span>
              )}
            </span>
            <span>{t.label}</span>
          </NavLink>
        ),
      )}
    </nav>
  );
}

function Shell() {
  const { user, ready } = useAuth();
  const loc = useLocation();
  // Random boards finished offline still count: send any that are waiting.
  const id = user?.id;
  useEffect(() => {
    if (!id) return;
    void sendRandomBoards().then(sendOldBoards).then(catchUpBadges);
    const retry = () => void sendRandomBoards();
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [id]);
  if (!ready) return <Spinner />;
  if (!user) {
    // Random boards work without an account (and without a server).
    if (loc.pathname === '/random') {
      return (
        <div className="shell immersive">
          <main className="page">
            <RandomMode standalone />
          </main>
        </div>
      );
    }
    return <Login />;
  }
  // Full-screen pages (playing, reveals, random boards) hide the tab bar.
  const immersive = /^\/(play|round)\//.test(loc.pathname) || loc.pathname === '/random';
  return (
    <div className={`shell ${immersive ? 'immersive' : ''}`}>
      {/* Keyed by path so each screen plays its entrance animation. */}
      <main className="page" key={loc.pathname}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/play/daily/:day" element={<DailyPlay />} />
          <Route path="/results/:day" element={<DailyResults />} />
          <Route path="/history" element={<History />} />
          <Route path="/random/game/:id" element={<RandomGamePage />} />
          <Route path="/friends" element={<Friends />} />
          <Route path="/groups" element={<Navigate to="/friends" replace />} />
          <Route path="/groups/:id" element={<GroupDetailPage />} />
          <Route path="/play/round/:id" element={<RoundPlay />} />
          <Route path="/round/:id" element={<RoundRevealPage />} />
          <Route path="/me" element={<Profile />} />
          <Route path="/card" element={<CardEditor />} />
          <Route path="/achievements" element={<Achievements />} />
          <Route path="/random" element={<RandomMode />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!immersive && <TabBar />}
    </div>
  );
}

export function App() {
  return (
    <HashRouter>
      <ToastProvider>
        <AuthProvider>
          <CardSheetProvider>
            <Shell />
          </CardSheetProvider>
        </AuthProvider>
      </ToastProvider>
    </HashRouter>
  );
}
