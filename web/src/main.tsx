import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { NightPage } from './NightPage';
import { ReviewsPage } from './ReviewsPage';
import { ResultsPage } from './ResultsPage';
import { LangContext, pickLang, TEXT, type Lang } from './i18n';
import './style.css';

const PAGES = ['rooms', 'reviews', 'results'] as const;
type Page = (typeof PAGES)[number];
const LANGS: [Lang, string][] = [['id', 'Indonesia'], ['en', 'English']];
// Storage can be blocked, for example in a private window.
const saved = () => { try { return localStorage.getItem('lobi-lang'); } catch { return null; } };
const current = (): Page => {
  const id = location.hash.slice(1);
  return PAGES.find((p) => p === id) ?? 'rooms';
};

function App() {
  const [page, setPage] = useState(current);
  const [lang, setLang] = useState(() => pickLang(location.search, saved()));
  const t = TEXT[lang];
  useEffect(() => { document.documentElement.lang = lang; document.title = t.title; }, [lang, t]);
  const choose = (next: Lang) => {
    setLang(next);
    try { localStorage.setItem('lobi-lang', next); } catch { /* the choice lasts for this visit */ }
    if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  };
  useEffect(() => {
    const change = () => { setPage(current()); scrollTo(0, 0); };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  return (
    <LangContext value={lang}>
      <header className="top">
        <a className="brand" href="#rooms">Lobi</a>
        <nav aria-label={t.mainNav}>
          {PAGES.map((id) => (
            <a key={id} href={`#${id}`} aria-current={id === page ? 'page' : undefined}>{t.pages[id]}</a>
          ))}
        </nav>
        <div className="aside">
          <a href="https://github.com/geffaa/lobi">{t.source}</a>
          <div className="langs" role="group" aria-label={t.language}>
            {LANGS.map(([id, name]) => (
              <button key={id} type="button" lang={id} aria-label={name} aria-pressed={id === lang} onClick={() => choose(id)}>{id.toUpperCase()}</button>
            ))}
          </div>
        </div>
      </header>
      <main>{page === 'rooms' ? <NightPage /> : page === 'reviews' ? <ReviewsPage /> : <ResultsPage />}</main>
      <footer>{t.credits}</footer>
    </LangContext>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
