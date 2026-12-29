import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { NightPage } from './NightPage';
import { ReviewsPage } from './ReviewsPage';
import { ResultsPage } from './ResultsPage';
import './style.css';

const PAGES = { rooms: 'Rooms to sell', reviews: 'Guest reviews', results: 'How well it works' } as const;
type Page = keyof typeof PAGES;
const current = (): Page => {
  const id = location.hash.slice(1);
  return id in PAGES ? (id as Page) : 'rooms';
};

function App() {
  const [page, setPage] = useState(current);
  useEffect(() => {
    const change = () => { setPage(current()); scrollTo(0, 0); };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  return (
    <>
      <header className="top">
        <a className="brand" href="#rooms">Lobi</a>
        <nav aria-label="Main">
          {Object.entries(PAGES).map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={id === page ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        <a className="source" href="https://github.com/geffaa/lobi">Source code</a>
      </header>
      <main>{page === 'rooms' ? <NightPage /> : page === 'reviews' ? <ReviewsPage /> : <ResultsPage />}</main>
      <footer>
        Bookings: Antonio, de Almeida and Nunes (2019), two real hotels in Portugal, 2017 arrivals. Reviews: HoASA, Azhar et al. (2019), real Indonesian hotel reviews.
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
