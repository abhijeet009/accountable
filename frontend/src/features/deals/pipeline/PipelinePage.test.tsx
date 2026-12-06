import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Card, MoveResult, Pipeline, Stage } from '../../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../../test-utils';
import { PipelinePage } from './PipelinePage';

const card = (id: number, value: number, probability: number): Card => ({
  id,
  name: `Deal ${id}`,
  organization_name: null,
  value,
  probability,
  close_date: null,
  late: false,
});

const column = (stage: Stage, cards: Card[]): Pipeline['columns'][number] => ({
  stage,
  count: cards.length,
  value: cards.reduce((sum, c) => sum + c.value, 0),
  expected_revenue: 0,
  cards,
});

const pipeline: Pipeline = {
  columns: [
    column('new', [card(1, 1000, 10), card(2, 2000, 10)]),
    column('qualified', []),
    column('proposal', [card(3, 4000, 50)]),
    column('negotiation', []),
    column('won', [card(4, 9000, 100)]),
    column('lost', []),
  ],
  totals: { open_value: 7000, open_expected_revenue: 2300, open_count: 3 },
};

const afterMovingDeal1ToQualified: Pipeline = {
  ...pipeline,
  columns: [
    column('new', [card(2, 2000, 10)]),
    column('qualified', [card(1, 1000, 25)]),
    ...pipeline.columns.slice(2),
  ],
};

// The page only checks that a move succeeded, so the reply's contents don't matter here.
const moved = {} as MoveResult;

const cardNamed = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}\\$`) });
const namesIn = (label: string) =>
  within(screen.getByRole('list', { name: `${label} deals` }))
    .queryAllByRole('link')
    .map((el) => el.querySelector('.nm')!.textContent);

async function moveWithKeyboard(user: ReturnType<typeof userEvent.setup>, name: string) {
  act(() => cardNamed(name).focus());
  await user.keyboard(' {ArrowRight} ');
}

function renderPage() {
  return { ...renderWithApp(<PipelinePage />, '/pipeline'), user: userEvent.setup() };
}

describe('PipelinePage', () => {
  it('FR-51 shows the open totals in the header and the board', async () => {
    mockApi({ 'GET /pipeline': pipeline });
    renderPage();
    const totals = await screen.findByTestId('board-totals');
    expect(totals).toHaveTextContent('OPEN $7,000 · EXPECTED $2,300 · 3 DEALS');
    expect(
      screen.getByRole('img', { name: /^Share of open value by stage: New \$3,000/ }),
    ).toBeInTheDocument();
    expect(namesIn('New')).toEqual(['Deal 1', 'Deal 2']);
  });

  it('says when the pipeline could not be loaded', async () => {
    mockApi({ 'GET /pipeline': apiReply(500, { detail: 'Boom' }) });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load the pipeline.');
  });

  it('FR-54 saves a move in the background and keeps the card where it was dropped', async () => {
    const requests: unknown[] = [];
    let saved = pipeline;
    mockApi({
      'GET /pipeline': () => saved,
      'POST /deals/1/move': ({ body }: { body: unknown }) => {
        requests.push(body);
        saved = afterMovingDeal1ToQualified;
        return moved;
      },
    });
    const { user } = renderPage();
    await screen.findByTestId('board-totals');
    await moveWithKeyboard(user, 'Deal 1');
    await waitFor(() => expect(requests).toEqual([{ stage: 'qualified', index: 0 }]));
    expect(namesIn('Qualified')).toEqual(['Deal 1']);
    expect(screen.getByTestId('board-totals')).toHaveTextContent('EXPECTED $2,450');
  });

  it('FR-54 puts the card back and says so when a save fails', async () => {
    mockApi({
      'GET /pipeline': pipeline,
      'POST /deals/1/move': apiReply(500, { detail: 'Boom' }),
    });
    const { user } = renderPage();
    await screen.findByTestId('board-totals');
    await moveWithKeyboard(user, 'Deal 1');
    expect(
      await screen.findByText('The move wasn’t saved, so the card went back. Try again.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(namesIn('New')).toEqual(['Deal 1', 'Deal 2']));
  });

  it('FR-54 reports a failed move while another is still saving', async () => {
    let finishFirstSave: (response: Response) => void = () => {};
    const fetchMock = mockApi({
      'GET /pipeline': pipeline,
      'POST /deals/3/move': apiReply(500, { detail: 'Boom' }),
    });
    const passThrough = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((input, init) =>
      String(input).includes('/deals/1/move')
        ? new Promise<Response>((resolve) => {
            finishFirstSave = resolve;
          })
        : passThrough(input, init),
    );
    const { user } = renderPage();
    await screen.findByTestId('board-totals');
    await moveWithKeyboard(user, 'Deal 1');
    await moveWithKeyboard(user, 'Deal 3');
    expect(
      await screen.findByText('The move wasn’t saved, so the card went back. Try again.'),
    ).toBeInTheDocument();
    expect(namesIn('Negotiation')).toEqual(['Deal 3']);
    await act(async () => finishFirstSave(Response.json(moved)));
    await waitFor(() => expect(namesIn('Proposal')).toEqual(['Deal 3']));
  });

  it('FR-56 the New deal button opens the deal form at New', async () => {
    mockApi({ 'GET /pipeline': pipeline });
    const { user } = renderPage();
    await user.click(screen.getByRole('button', { name: /New deal/ }));
    const dialog = await screen.findByRole('dialog', { name: 'New deal' });
    expect(within(dialog).getByLabelText(/Stage/)).toHaveValue('new');
  });

  it('FR-56 a column’s Add deal button opens the form with that stage chosen', async () => {
    mockApi({ 'GET /pipeline': pipeline });
    const { user } = renderPage();
    await screen.findByTestId('board-totals');
    await user.click(screen.getByRole('button', { name: /Add deal\s*to Won/ }));
    const dialog = await screen.findByRole('dialog', { name: 'New deal' });
    expect(within(dialog).getByLabelText(/Stage/)).toHaveValue('won');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('FR-5 N opens the new deal form', async () => {
    mockApi({ 'GET /pipeline': pipeline });
    const { user } = renderPage();
    await screen.findByTestId('board-totals');
    await user.keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'New deal' })).toBeInTheDocument();
  });
});
