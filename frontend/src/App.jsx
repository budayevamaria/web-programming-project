import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { AppLayout } from './components/Layout';
import { Loader } from './components/ui';
import Landing from './pages/Landing';
import { Login, Register, CreateFamily, JoinFamily, ForgotPassword, ResetPassword, StarterChores } from './pages/Auth';
import Shopping from './pages/Shopping';
import Dashboard from './pages/Dashboard';
import Tasks from './pages/Tasks';
import TaskForm from './pages/TaskForm';
import TaskDetails from './pages/TaskDetails';
import Calendar from './pages/Calendar';
import EventForm from './pages/EventForm';
import Family from './pages/Family';
import { InviteMember, InvitationSent } from './pages/Invite';
import MentalLoad from './pages/MentalLoad';
import ResponsibilityForm from './pages/ResponsibilityForm';
import Analytics from './pages/Analytics';
import Profile from './pages/Profile';
import { AiAssistant, TaskAnalysis, Workload, Recommendations } from './pages/Ai';
import Billing, { BillingResult } from './pages/Billing';
import { PremiumGate } from './components/Premium';

// Premium screens (presentation: advanced analytics and AI recommendations)
const GATES = {
  assistant: ['AI Assistant', 'Meet your household’s AI assistant.', 'Ask about chores, planning and sharing the load. The assistant knows your family’s real tasks and responsibilities, and suggests ways to share them more evenly. It’s part of HomeSync Premium.'],
  analysis: ['Task analysis', 'See the thinking behind every chore.', 'Task analysis puts each chore next to the planning, remembering and coordinating behind it, so invisible work is counted too. It’s part of HomeSync Premium’s advanced analytics.'],
  workload: ['Workload & fairness', 'See how the load is really shared.', 'Compare each person’s physical work and mental load, with an estimated share of the household’s effort. It’s part of HomeSync Premium’s advanced analytics.'],
  recommendations: ['AI recommendations', 'Get AI recommendations for a fairer week.', 'HomeSync looks at who carries what and suggests small, concrete changes your family can try, each with a one-click way to set it up. It’s part of HomeSync Premium.'],
};
const gated = (key, el) => {
  const [crumb, title, text] = GATES[key];
  return <PremiumGate crumb={crumb} title={title} text={text}>{el}</PremiumGate>;
};

function RequireAuth({ children, needsFamily = true }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (needsFamily && !user.family) return <Navigate to="/onboarding" replace />;
  return children;
}

/** Login/register: send signed-in people where they belong. */
function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (user) return <Navigate to={user.family ? '/app' : '/onboarding'} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
      {/* not PublicOnly: the link from the email must work even on a device that is signed in */}
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/welcome" element={<RequireAuth><StarterChores /></RequireAuth>} />
      <Route path="/onboarding" element={<RequireAuth needsFamily={false}><CreateFamily /></RequireAuth>} />
      <Route path="/join" element={<RequireAuth needsFamily={false}><JoinFamily /></RequireAuth>} />
      <Route path="/join/:code" element={<RequireAuth needsFamily={false}><JoinFamily /></RequireAuth>} />

      <Route path="/app" element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route index element={<Dashboard />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="tasks/new" element={<TaskForm />} />
        <Route path="tasks/:id" element={<TaskDetails />} />
        <Route path="tasks/:id/edit" element={<TaskForm />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="calendar/events/new" element={<EventForm />} />
        <Route path="calendar/events/:id/edit" element={<EventForm />} />
        <Route path="mental-load" element={<MentalLoad />} />
        <Route path="mental-load/new" element={<ResponsibilityForm />} />
        <Route path="mental-load/:id/edit" element={<ResponsibilityForm />} />
        {/* The Task analyzer page was removed: the task form detects the kind of work as you type */}
        <Route path="analyzer" element={<Navigate to="/app/tasks" replace />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="family" element={<Family />} />
        <Route path="family/invite" element={<InviteMember />} />
        <Route path="family/invited" element={<InvitationSent />} />
        <Route path="ai" element={gated('assistant', <AiAssistant />)} />
        <Route path="ai/analysis" element={gated('analysis', <TaskAnalysis />)} />
        <Route path="ai/workload" element={gated('workload', <Workload />)} />
        <Route path="ai/recommendations" element={gated('recommendations', <Recommendations />)} />
        <Route path="shopping" element={<Shopping />} />
        <Route path="profile" element={<Profile />} />
        <Route path="billing" element={<Billing />} />
        <Route path="billing/result" element={<BillingResult />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
