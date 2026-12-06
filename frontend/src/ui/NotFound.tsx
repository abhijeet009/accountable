// "Page not found" for an unknown URL or a deleted record (FR-3).
import { Link } from 'react-router-dom';
import { usePageTitle } from './PageHeader';

export function NotFound() {
  usePageTitle('Page not found');
  return (
    <main className="main">
      <div className="not-found panel">
        <h1>Page not found</h1>
        <p>This page doesn’t exist. The record may have been deleted.</p>
        <Link className="btn btn-primary" to="/">
          Go to the dashboard
        </Link>
      </div>
    </main>
  );
}
