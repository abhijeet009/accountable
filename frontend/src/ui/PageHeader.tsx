// The screen header: breadcrumbs, the one H1, a line of description and the actions (NFR-8).
// It also sets the page title, for example "Contacts · Accountable" (FR-4).
import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · Accountable`;
  }, [title]);
}

type Props = {
  title: string;
  pageTitle?: string;
  description?: ReactNode;
  crumbs?: { label: string; to: string }[];
  actions?: ReactNode;
  lead?: ReactNode;
};

export function PageHeader({ title, pageTitle, description, crumbs, actions, lead }: Props) {
  usePageTitle(pageTitle ?? title);
  return (
    <>
      {crumbs && (
        <nav className="crumbs" aria-label="Breadcrumb">
          <ol>
            {crumbs.map((c) => (
              <li key={c.to}>
                <Link to={c.to}>{c.label}</Link>
              </li>
            ))}
            <li aria-current="page">{title}</li>
          </ol>
        </nav>
      )}
      <header className="page-head">
        <div className="record-title">
          {lead}
          <div>
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </div>
        </div>
        {actions && <div className="actions">{actions}</div>}
      </header>
    </>
  );
}
