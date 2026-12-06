import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Contact } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { ContactForm } from './ContactForm';

/** jsdom lacks the layout APIs the Radix popover and cmdk list call. */
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => vi.unstubAllGlobals());

const priya: Contact = {
  id: 7,
  name: 'Priya Shah',
  email: 'priya@kestrel.com',
  phone: '555-0101',
  job_title: 'Buyer',
  organization_id: 1,
  organization_name: 'Kestrel Air',
  status: 'qualified',
  created_at: '2026-01-01T00:00:00',
};

const organizations = {
  items: [
    {
      id: 2,
      name: 'Alder Labs',
      website: null,
      industry: 'Biotech',
      notes: null,
      created_at: '2026-01-01T00:00:00',
      contact_count: 0,
      open_deal_count: 0,
      open_value: 0,
    },
  ],
  total: 1,
  page: 1,
  page_size: 20,
};

type FormProps = Partial<Parameters<typeof ContactForm>[0]>;

function openForm(props: FormProps = {}) {
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  renderWithApp(<ContactForm open onOpenChange={onOpenChange} onSaved={onSaved} {...props} />);
  return { onOpenChange, onSaved, user: userEvent.setup() };
}

const nameBox = () => screen.getByRole('textbox', { name: /Name/ });
const saveButton = () => screen.getByRole('button', { name: 'Save contact' });

describe('ContactForm', () => {
  it('FR-21 checks the fields on Save and again as an error is fixed', async () => {
    const fetchMock = mockApi({});
    const { user } = openForm();
    expect(screen.getByRole('dialog', { name: 'New contact' })).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'priya@');
    await user.click(saveButton());

    expect(await screen.findByText('Enter a name for the contact.')).toBeInTheDocument();
    expect(screen.getByText('Enter an email address like name@company.com.')).toBeInTheDocument();
    expect(nameBox()).toHaveFocus();
    await user.type(nameBox(), 'P');
    expect(screen.queryByText('Enter a name for the contact.')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('FR-22 creates a contact with the organization chosen in the picker', async () => {
    const posted = vi.fn();
    mockApi({
      'GET /organizations': organizations,
      'POST /contacts': ({ body }: { body: unknown }) => {
        posted(body);
        return { ...priya, id: 30 };
      },
    });
    const { user, onOpenChange, onSaved } = openForm();

    await user.type(nameBox(), 'Sam Lee');
    await user.selectOptions(screen.getByRole('combobox', { name: /Status/ }), 'customer');
    await user.click(screen.getByRole('button', { name: /Organization/ }));
    await user.click(await screen.findByRole('option', { name: /Alder Labs/ }));
    expect(screen.getByRole('button', { name: /Organization/ })).toHaveTextContent('Alder Labs');
    await user.click(saveButton());

    expect(await screen.findByText('Contact saved')).toBeInTheDocument();
    expect(posted).toHaveBeenCalledWith({
      name: 'Sam Lee',
      email: null,
      phone: null,
      job_title: null,
      organization_id: 2,
      status: 'customer',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 30 }));
  });

  it('FR-30 starts linked to the given organization', () => {
    mockApi({});
    openForm({ organization: { id: 1, name: 'Kestrel Air' } });

    expect(screen.getByRole('button', { name: /Organization/ })).toHaveTextContent('Kestrel Air');
  });

  it('FR-20 edits a contact with its current values filled in', async () => {
    const patched = vi.fn();
    mockApi({
      'PATCH /contacts/7': ({ body }: { body: unknown }) => {
        patched(body);
        return priya;
      },
    });
    const { user } = openForm({ contact: priya });
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' });
    expect(within(dialog).getByRole('textbox', { name: /Email/ })).toHaveValue('priya@kestrel.com');
    expect(within(dialog).getByRole('combobox', { name: /Status/ })).toHaveValue('qualified');
    expect(within(dialog).getByRole('button', { name: /Organization/ })).toHaveTextContent(
      'Kestrel Air',
    );

    await user.click(saveButton());

    expect(await screen.findByText('Contact saved')).toBeInTheDocument();
    expect(patched).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Priya Shah', organization_id: 1, status: 'qualified' }),
    );
  });

  it('fills empty fields for a contact with no details or organization', () => {
    mockApi({});
    openForm({
      contact: {
        ...priya,
        email: null,
        phone: null,
        job_title: null,
        organization_id: null,
        organization_name: null,
      },
    });

    expect(screen.getByRole('textbox', { name: /Job title/ })).toHaveValue('');
    expect(screen.getByRole('button', { name: /Organization/ })).toHaveTextContent('None');
  });

  it('FR-21 shows the server’s error for the organization under its field', async () => {
    mockApi({
      'PATCH /contacts/7': apiReply(422, {
        errors: { organization_id: 'Choose an organization that exists.' },
      }),
    });
    const { user, onOpenChange } = openForm({ contact: priya });

    await user.click(saveButton());

    expect(await screen.findByText('Choose an organization that exists.')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('says when the save failed for another reason', async () => {
    mockApi({ 'PATCH /contacts/7': apiReply(500) });
    const { user } = openForm({ contact: priya });

    await user.click(saveButton());

    expect(await screen.findByText('The contact wasn’t saved. Try again.')).toBeInTheDocument();
  });

  it('FR-20 Cancel closes the dialog', async () => {
    mockApi({});
    const { user, onOpenChange } = openForm();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
