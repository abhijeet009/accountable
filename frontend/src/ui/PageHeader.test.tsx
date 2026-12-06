import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test-utils';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('NFR-8 FR-4 shows the one heading, crumbs, description and actions, and sets the title', () => {
    renderWithApp(
      <PageHeader
        title="Ada Lovelace"
        pageTitle="Ada Lovelace · Contacts"
        description="Engineer at Acme"
        crumbs={[{ label: 'Contacts', to: '/contacts' }]}
        actions={<button type="button">Edit</button>}
        lead={<span>AL</span>}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument();
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(crumbs).toHaveTextContent('ContactsAda Lovelace');
    expect(screen.getByRole('link', { name: 'Contacts' })).toHaveAttribute('href', '/contacts');
    expect(screen.getByText('Engineer at Acme')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByText('AL')).toBeInTheDocument();
    expect(document.title).toBe('Ada Lovelace · Contacts · Accountable');
  });

  it('FR-4 uses the heading as the page title when no other is given', () => {
    renderWithApp(<PageHeader title="Contacts" />);
    expect(document.title).toBe('Contacts · Accountable');
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
  });
});
