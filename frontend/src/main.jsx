import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './styles.css';
// New design (web-programming-project frontend). Order matters: compat first, then the page styles.
import './styles/compat.css';
import './styles/landing.css';
import './styles/auth.css';
import './styles/sidebar.css';
import './styles/dashboard.css';
import './styles/tasks.css';
import './styles/calendar.css';
import './styles/event.css';
import './styles/mental.css';
import './styles/family.css';
import './styles/analytics.css';
import './styles/datepicker.css';
import './styles/profile.css';
import './styles/select.css';
import './styles/controls.css';
import './styles/theme.css';
import './styles/social.css';
import './styles/inputs.css';
import './styles/buttons.css';
import './styles/lang.css';
// Dark theme: twins of every colour rule (generated, `npm run theme:dark`), then hand-made fixes
import './styles/dark.generated.css';
import './styles/dark.css';
import { AuthProvider } from './lib/auth';
import { applyTheme, storedTheme, watchSystemTheme } from './lib/theme';
import { applyLang, storedLang, useLang } from './lib/i18n';
import App from './App';

applyTheme(storedTheme());
applyLang(storedLang());
watchSystemTheme();

/** Re-mounts the pages when the language changes, so every text is drawn again in it. */
function LangRoot() {
  const lang = useLang();
  return <App key={lang} />;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <LangRoot />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
