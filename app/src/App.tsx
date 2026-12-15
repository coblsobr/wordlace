import { HashRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router';
import { AuthProvider, useAuth } from './auth';
import { Icon } from './components/icons';
import { Spinner, ToastProvider } from './components/ui';
import { DailyPlay } from './pages/DailyPlay';
import { DailyResults } from './pages/DailyResults';
import { Friends } from './pages/Friends';
import { GroupDetailPage } from './pages/GroupDetail';
import { Groups } from './pages/Groups';
import { History } from './pages/History';
import { Home } from './pages/Home';
import { LeaderboardPage } from './pages/Leaderboard';
import { Login } from './pages/Login';
import { Profile } from './pages/Profile';
import { RandomMode } from './pages/RandomMode';
import { RoundPlay } from './pages/RoundPlay';
import { RoundRevealPage } from './pages/RoundReveal';

const TABS = [
  { to: '/', icon: 'today', label: 'Today', end: true },
  { to: '/groups', icon: 'groups', label: 'Groups' },
  { to: '/random', icon: 'dice', label: 'Play', center: true },
  { to: '/leaderboard', icon: 'trophy', label: 'Ranks' },
  { to: '/friends', icon: 'friends', label: 'Friends' },
];

function TabBar() {
  return (
    <nav className="tabbar">
      {TABS.map((t) =>
        t.center ? (
          // The big round die in the middle deals a random board.
          <NavLink key={t.to} to={t.to} className="tab-play" aria-label="Play a random board">
            <span className="tab-play-token">
              <Icon name="dice" size={30} />
            </span>
            <span>{t.label}</span>
          </NavLink>
        ) : (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => (isActive ? 'on' : '')}>
            <Icon name={t.icon} />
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
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/friends" element={<Friends />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/:id" element={<GroupDetailPage />} />
          <Route path="/play/round/:id" element={<RoundPlay />} />
          <Route path="/round/:id" element={<RoundRevealPage />} />
          <Route path="/me" element={<Profile />} />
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
          <Shell />
        </AuthProvider>
      </ToastProvider>
    </HashRouter>
  );
}
