// Every route (FR-2), the page shell with the sidebar, and the not-found page (FR-3).
import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router-dom';
import { ContactPage } from './features/contacts/ContactPage';
import { ContactsPage } from './features/contacts/ContactsPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { DealPage } from './features/deals/DealPage';
import { DealsPage } from './features/deals/DealsPage';
import { PipelinePage } from './features/deals/pipeline/PipelinePage';
import { OrganizationPage } from './features/organizations/OrganizationPage';
import { OrganizationsPage } from './features/organizations/OrganizationsPage';
import { NotFound } from './ui/NotFound';
import { Sidebar } from './ui/Sidebar';

function Shell() {
  return (
    <div className="app">
      <Sidebar />
      <Outlet />
      <ScrollRestoration />
    </div>
  );
}

export const routes = [
  {
    element: <Shell />,
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/organizations', element: <OrganizationsPage /> },
      { path: '/organizations/:id', element: <OrganizationPage /> },
      { path: '/contacts', element: <ContactsPage /> },
      { path: '/contacts/:id', element: <ContactPage /> },
      { path: '/deals', element: <DealsPage /> },
      { path: '/deals/:id', element: <DealPage /> },
      { path: '/pipeline', element: <PipelinePage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
