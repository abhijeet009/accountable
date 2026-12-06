import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Organization } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { OrganizationForm } from './OrganizationForm';

afterEach(() => vi.unstubAllGlobals());

const kestrel: Organization = {
  id: 5,
  name: 'Kestrel Air',
  website: 'kestrel.com',
  industry: 'Logistics',
  notes: null,
  created_at: '2026-01-01T00:00:00',
  contact_count: 2,
  open_deal_count: 1,
  open_value: 1000,
  won_value: 0,
};

function openForm(organization?: Organization) {
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  renderWithApp(
    <OrganizationForm
      open
      onOpenChange={onOpenChange}
      organization={organization}
      onSaved={onSaved}
    />,
  );
  return { onOpenChange, onSaved, user: userEvent.setup() };
}

const saveButton = () => screen.getByRole('button', { name: 'Save organization' });

describe('OrganizationForm', () => {
  it('FR-21 shows the error under the empty name and focuses it', async () => {
    const fetchMock = mockApi({});
    const { user } = openForm();
    expect(screen.getByRole('dialog', { name: 'New organization' })).toBeInTheDocument();

    await user.click(saveButton());

    expect(await screen.findByText('Enter a name for the organization.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Name/ })).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('FR-22 creates an organization, closes and confirms', async () => {
    const posted = vi.fn();
    mockApi({
      'POST /organizations': ({ body }: { body: unknown }) => {
        posted(body);
        return { ...kestrel, id: 9 };
      },
    });
    const { user, onOpenChange, onSaved } = openForm();

    await user.type(screen.getByRole('textbox', { name: /Name/ }), ' Alder ');
    await user.type(screen.getByRole('textbox', { name: /Website/ }), 'alder.com');
    await user.click(saveButton());

    expect(await screen.findByText('Organization saved')).toBeInTheDocument();
    expect(posted).toHaveBeenCalledWith({
      name: 'Alder',
      website: 'alder.com',
      industry: null,
      notes: null,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
  });

  it('FR-20 edits an organization with its current values filled in', async () => {
    const patched = vi.fn();
    mockApi({
      'PATCH /organizations/5': ({ body }: { body: unknown }) => {
        patched(body);
        return kestrel;
      },
    });
    const { user } = openForm(kestrel);
    expect(screen.getByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Website/ })).toHaveValue('kestrel.com');
    expect(screen.getByRole('textbox', { name: /Notes/ })).toHaveValue('');

    await user.type(screen.getByRole('textbox', { name: /Notes/ }), 'Met at expo');
    await user.click(saveButton());

    expect(await screen.findByText('Organization saved')).toBeInTheDocument();
    expect(patched).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Kestrel Air', notes: 'Met at expo' }),
    );
  });

  it('FR-21 shows the server’s field errors', async () => {
    mockApi({
      'PATCH /organizations/5': apiReply(422, { errors: { website: 'That site is taken.' } }),
    });
    const { user, onOpenChange } = openForm(kestrel);

    await user.click(saveButton());

    expect(await screen.findByText('That site is taken.')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('says when the save failed for another reason', async () => {
    mockApi({ 'PATCH /organizations/5': apiReply(500) });
    const { user } = openForm(kestrel);

    await user.click(saveButton());

    expect(
      await screen.findByText('The organization wasn’t saved. Try again.'),
    ).toBeInTheDocument();
  });

  it('FR-20 Cancel closes the dialog', async () => {
    mockApi({});
    const { user, onOpenChange } = openForm();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
