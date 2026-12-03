
import { useEffect, useState } from 'react';
import { api } from './api.js';
import {
  Link,
  NavLink,
  Route,
  Routes,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import Checkout from './pages/Checkout.jsx';
import Result from './pages/Result.jsx';
import AIAssistant from './pages/AIAssistant.jsx';
import TaskAnalysis from './pages/TaskAnalysis.jsx';
import WorkloadFairness from './pages/WorkloadFairness.jsx';
import AIRecommendations from './pages/AIRecommendations.jsx';

const aiPages = [
  { path: '/ai', label: 'AI Assistant', end: true },
  { path: '/ai/task-analysis', label: 'Task Analysis' },
  { path: '/ai/workload', label: 'Workload & Fairness' },
  { path: '/ai/recommendations', label: 'AI Recommendations' },
];

const navigation = [
  { label: 'Dashboard', icon: '⌂' },
  { label: 'Tasks', icon: '☷' },
  { label: 'Calendar', icon: '▦' },
  { label: 'Mental load', icon: '◷' },
  { label: 'Analytics', icon: '▥' },
  { label: 'Family', icon: '♧' },
];

function Sidebar() {
  return (
    <aside className="hs-sidebar">
      <Link to="/ai" className="hs-brand">⌂ HomeSync</Link>

      <div className="hs-family">
        <strong>The Miller family</strong>
        <small>Shared space · 3 members</small>
      </div>

      <nav className="hs-main-nav" aria-label="Main navigation">
        {navigation.map((item) => (
          <div className="hs-nav-item" key={item.label}>
            <span>{item.icon}</span>{item.label}
          </div>
        ))}
        <NavLink
          to="/ai"
          end
          className={({ isActive }) =>
            isActive ? 'hs-ai-link active' : 'hs-ai-link'
          }
        >
          <span>✧</span>AI Assistant
        </NavLink>
      </nav>

      <div className="hs-sidebar-bottom">
        <strong>Less on your mind.<br />More on your side.</strong>
        <small>One home. One team.</small>
      </div>

      <div className="hs-profile">
        <div className="hs-profile-avatar">N</div>
        <div><strong>Nika Miller</strong><small>Family admin</small></div>
      </div>
    </aside>
  );
}

function AIHeader() {
  return (
    <header className="hs-header">
      <div className="hs-search">
        <span>⌕</span>
        <input
          type="search"
          placeholder="Search your home"
          aria-label="Search your home"
        />
      </div>
      <button type="button" className="hs-notification" aria-label="Notifications">
        ♧
      </button>
      <div className="hs-user-avatar">N</div>
    </header>
  );
}

function PageHeading({ page }) {
  const navigate = useNavigate();

  const isAssistant = page.path === '/ai';
  const description = isAssistant
    ? 'A little less to carry. Let’s work through it together.'
    : page.path === '/ai/task-analysis'
      ? 'See the doing, planning and remembering behind everyday life.'
      : page.path === '/ai/workload'
        ? 'Understand how household work is shared across your family.'
        : 'Find practical ways to make everyday responsibilities feel fairer.';

  return (
    <div className="hs-page-heading">
      <div>
        <h1>{page.label}</h1>
        <p>{description}</p>
      </div>
      <button
        type="button"
        className="hs-page-action"
        onClick={() => navigate('/ai')}
      >
        {isAssistant ? '+ New conversation' : 'Ask HomeSync AI'}
      </button>
    </div>
  );
}

function AIWorkspace() {
  const location = useLocation();

  const [specialistResults, setSpecialistResults] = useState({
    taskAnalysis: '',
    workloadCalculation: '',
    fairnessAnalysis: '',
    recommendations: '',
  });

  useEffect(() => {
    const analysisId = localStorage.getItem('homesyncAnalysisId');
    if (!analysisId) return;

    api(`/ai/${encodeURIComponent(analysisId)}`)
      .then((data) => {
        if (data.specialistResults) setSpecialistResults(data.specialistResults);
      })
      .catch((error) => {
        if (error.status === 404) localStorage.removeItem('homesyncAnalysisId');
        console.error('Could not restore saved HomeSync analysis:', error);
      });
  }, []);

  function clearSavedAnalysis() {
    localStorage.removeItem('homesyncAnalysisId');
    setSpecialistResults({
      taskAnalysis: '',
      workloadCalculation: '',
      fairnessAnalysis: '',
      recommendations: '',
    });
  }

  const currentPage = aiPages.find(
    (page) => location.pathname === page.path
  ) || aiPages[0];

  return (
    <div className="hs-layout">
      <Sidebar />

      <main className="hs-main">
        <AIHeader />

        <div className="hs-content">
          <div className="hs-breadcrumb">
            MILLER FAMILY / {currentPage.label.toUpperCase()}
          </div>

          <PageHeading page={currentPage} />

          <nav className="hs-ai-tabs" aria-label="AI sections">
            {aiPages.map((page) => (
              <NavLink
                key={page.path}
                to={page.path}
                end
                className={({ isActive }) =>
                  isActive ? 'hs-tab active' : 'hs-tab'
                }
              >
                {page.label}
              </NavLink>
            ))}
          </nav>

          <Routes>
            <Route
              index
              element={
                <AIAssistant
                  onSpecialistResults={(results) => {
                    setSpecialistResults((previous) => ({
                      ...previous,
                      ...Object.fromEntries(
                        Object.entries(results).filter(([, value]) => Boolean(value))
                      ),
                    }));
                  }}
                  onNewConversation={clearSavedAnalysis}
                />
              }
            />

            <Route
              path="task-analysis"
              element={
                <TaskAnalysis
                  result={specialistResults.taskAnalysis}
                />
              }
            />

            <Route
              path="workload"
              element={
                <WorkloadFairness
                  calculation={specialistResults.workloadCalculation}
                  fairness={specialistResults.fairnessAnalysis}
                />
              }
            />

            <Route
              path="recommendations"
              element={
                <AIRecommendations
                  result={specialistResults.recommendations}
                />
              }
            />

            <Route path="*" element={<Navigate to="/ai" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Checkout />} />
      <Route path="/result" element={<Result />} />
      <Route path="/ai/*" element={<AIWorkspace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
