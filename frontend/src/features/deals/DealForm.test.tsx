import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Deal } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { DealForm, type DealPreset } from './DealForm';

beforeAll(() => {
  // cmdk and Radix Popover use browser APIs that jsdom leaves out.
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

type FakeRequest = { url: URL; body: unknown };

const savedDeal: Deal = {
  id: 9,
  name: 'Harbor renewal',
  organization_id: 3,
  organization_name: 'Harbor Freight Co',
  contact_id: 5,
  contact_name: 'Dana Lee',
  stage: 'proposal',
  value: 12500,
  probability: 60,
  expected_revenue: 7500,
  close_date: '2026-12-20',
  position: 0,
  late: false,
  created_at: '2026-11-01T10:00:00',
};

function openForm(props: { deal?: Deal; preset?: DealPreset } = {}) {
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  renderWithApp(<DealForm open onOpenChange={onOpenChange} onSaved={onSaved} {...props} />);
  return { onOpenChange, onSaved, dialog: screen.getByRole('dialog') };
}

const field = (label: RegExp) => screen.getByLabelText(label);
const saveButton = () => screen.getByRole('button', { name: 'Save deal' });

describe('DealForm', () => {
  it('FR-22 creates a deal from the filled-in fields and confirms it', async () => {
    let sent: unknown;
    mockApi({
      'POST /deals': ({ body }: FakeRequest) => {
        sent = body;
        return { ...savedDeal, id: 10 };
      },
    });
    const { onOpenChange, onSaved } = openForm();
    expect(screen.getByRole('heading', { name: 'New deal' })).toBeInTheDocument();

    await userEvent.type(field(/Deal name/), '  Atlas expansion ');
    await userEvent.type(field(/Value/), '12,500');
    await userEvent.type(field(/Expected close date/), '2026-12-31');
    await userEvent.click(saveButton());

    expect(await screen.findByText('Deal saved')).toBeInTheDocument();
    expect(sent).toEqual({
      name: 'Atlas expansion',
      organization_id: null,
      contact_id: null,
      stage: 'new',
      value: 12500,
      probability: 10,
      close_date: '2026-12-31',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 10 }));
  });

  it('FR-21 shows each error under its field and does not save', async () => {
    const fetchMock = mockApi({});
    openForm();

    await userEvent.clear(field(/Probability/));
    await userEvent.type(field(/Probability/), '150');
    await userEvent.click(saveButton());

    expect(await screen.findByText('Enter a name for the deal.')).toBeInTheDocument();
    expect(screen.getByText('Enter a value in US dollars.')).toBeInTheDocument();
    expect(screen.getByText('Enter a number from 0 to 100.')).toBeInTheDocument();
    expect(field(/Deal name/)).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('FR-24 choosing a stage fills in its usual probability, which can then be changed', async () => {
    mockApi({});
    openForm();

    await userEvent.selectOptions(field(/Stage/), 'negotiation');
    expect(field(/Probability/)).toHaveValue('75');

    await userEvent.clear(field(/Probability/));
    await userEvent.type(field(/Probability/), '80');
    expect(field(/Probability/)).toHaveValue('80');
  });

  it('FR-21 a stage change clears a probability error it fixes', async () => {
    mockApi({});
    openForm();

    await userEvent.clear(field(/Probability/));
    await userEvent.type(field(/Probability/), 'lots');
    await userEvent.click(saveButton());
    expect(await screen.findByText('Enter a number from 0 to 100.')).toBeInTheDocument();

    await userEvent.selectOptions(field(/Stage/), 'won');
    expect(field(/Probability/)).toHaveValue('100');
    expect(screen.queryByText('Enter a number from 0 to 100.')).not.toBeInTheDocument();
  });

  it('FR-31 a preset fills in the stage, organization and contact', () => {
    mockApi({});
    openForm({
      preset: {
        stage: 'qualified',
        organization: { id: 3, name: 'Harbor Freight Co' },
        contact: { id: 5, name: 'Dana Lee' },
      },
    });

    expect(field(/Stage/)).toHaveValue('qualified');
    expect(field(/Probability/)).toHaveValue('25');
    expect(field(/Organization/)).toHaveTextContent('Harbor Freight Co');
    expect(field(/Main contact/)).toHaveTextContent('Dana Lee');
    expect(screen.getByText('Contacts at Harbor Freight Co are listed first.')).toBeInTheDocument();
  });

  it('FR-20 editing fills in the deal and saves changes to it', async () => {
    let sent: unknown;
    mockApi({
      'PATCH /deals/9': ({ body }: FakeRequest) => {
        sent = body;
        return savedDeal;
      },
    });
    openForm({ deal: savedDeal });

    expect(screen.getByRole('heading', { name: 'Edit deal' })).toBeInTheDocument();
    expect(field(/Deal name/)).toHaveValue('Harbor renewal');
    expect(field(/Value/)).toHaveValue('12500');
    expect(field(/Probability/)).toHaveValue('60');
    expect(field(/Expected close date/)).toHaveValue('2026-12-20');

    await userEvent.clear(field(/Probability/));
    await userEvent.click(saveButton());

    expect(await screen.findByText('Deal saved')).toBeInTheDocument();
    expect(sent).toEqual(
      expect.objectContaining({ organization_id: 3, contact_id: 5, probability: null }),
    );
  });

  it('FR-20 editing a deal with no organization, contact or close date leaves them empty', () => {
    mockApi({});
    openForm({
      deal: {
        ...savedDeal,
        organization_id: null,
        organization_name: null,
        contact_id: null,
        contact_name: null,
        close_date: null,
      },
    });

    expect(field(/Organization/)).toHaveTextContent('None');
    expect(field(/Main contact/)).toHaveTextContent('None');
    expect(field(/Expected close date/)).toHaveValue('');
  });

  it('FR-23 lists the chosen organization’s contacts and can pick one', async () => {
    const contactSearches: URL[] = [];
    mockApi({
      'GET /organizations': {
        items: [{ id: 3, name: 'Harbor Freight Co' }],
        total: 1,
        page: 1,
        page_size: 20,
      },
      'GET /contact-options': ({ url }: FakeRequest) => {
        contactSearches.push(url);
        return [{ id: 5, name: 'Dana Lee', organization_name: 'Harbor Freight Co' }];
      },
    });
    openForm();

    await userEvent.click(field(/Organization/));
    await userEvent.click(await screen.findByRole('option', { name: 'Harbor Freight Co' }));
    expect(field(/Organization/)).toHaveTextContent('Harbor Freight Co');

    await userEvent.click(field(/Main contact/));
    const option = await screen.findByRole('option', { name: /Dana Lee/ });
    expect(within(option).getByText('Harbor Freight Co')).toBeInTheDocument();
    await userEvent.click(option);

    expect(field(/Main contact/)).toHaveTextContent('Dana Lee');
    expect(contactSearches[0]?.searchParams.get('organization_id')).toBe('3');
  });

  it('FR-21 shows the server’s field errors under their fields', async () => {
    mockApi({
      'POST /deals': apiReply(422, { errors: { organization_id: 'That organization is gone.' } }),
    });
    openForm();

    await userEvent.type(field(/Deal name/), 'Atlas expansion');
    await userEvent.type(field(/Value/), '500');
    await userEvent.click(saveButton());

    expect(await screen.findByText('That organization is gone.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('says the deal wasn’t saved when the server fails', async () => {
    mockApi({ 'POST /deals': apiReply(500) });
    const { onOpenChange } = openForm();

    await userEvent.type(field(/Deal name/), 'Atlas expansion');
    await userEvent.type(field(/Value/), '500');
    await userEvent.click(saveButton());

    expect(await screen.findByText('The deal wasn’t saved. Try again.')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('FR-20 Cancel closes the dialog', async () => {
    mockApi({});
    const { onOpenChange } = openForm();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
