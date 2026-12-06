import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card, Stage } from '../../../lib/api';
import { renderRoutes } from '../../../test-utils';
import type { Board as BoardState } from './board';
import { Board } from './PipelineBoard';

const card = (id: number, extra: Partial<Card> = {}): Card => ({
  id,
  name: `Deal ${id}`,
  organization_name: null,
  value: 1000 * id,
  probability: 10,
  close_date: null,
  late: false,
  ...extra,
});

const startingBoard = (): BoardState => ({
  new: [card(1), card(2, { organization_name: 'Acme', close_date: '2026-12-20' })],
  qualified: [card(3, { probability: 25 })],
  proposal: [],
  negotiation: [],
  won: [card(4, { probability: 100, close_date: '2026-11-01', late: true })],
  lost: [],
});

function BoardOnPage({
  onCommit,
  onAdd,
}: {
  onCommit: (id: number, stage: Stage, index: number, rollback: BoardState) => void;
  onAdd: (stage: Stage) => void;
}) {
  const [board, setBoard] = useState(startingBoard);
  return <Board board={board} setBoard={setBoard} onCommit={onCommit} onAdd={onAdd} />;
}

function renderBoard() {
  const onCommit = vi.fn();
  const onAdd = vi.fn();
  const view = renderRoutes([
    { path: '/pipeline', element: <BoardOnPage onCommit={onCommit} onAdd={onAdd} /> },
    { path: '/deals/:id', element: <p>Deal page</p> },
  ]);
  return { ...view, onCommit, onAdd, user: userEvent.setup() };
}

const column = (label: string) => screen.getByRole('list', { name: `${label} deals` });
const cardNamed = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}\\$`) });
const namesIn = (label: string) =>
  within(column(label))
    .queryAllByRole('link')
    .map((el) => el.querySelector('.nm')!.textContent);
const announced = () =>
  screen
    .getAllByRole('status')
    .map((region) => region.textContent)
    .join(' ');

const focusCard = (name: string) => act(() => cardNamed(name).focus());

const COLUMN_WIDTH = 200;
const CARD_HEIGHT = 60;
const STAGE_ORDER: Stage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

type Point = { x: number; y: number };

function rect(left: number, top: number, width: number, height: number): DOMRect {
  const box = {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
  return { ...box, toJSON: () => box };
}

// The floating copy of a dragged card starts where the card was picked up.
let draggedCardRect = rect(0, 0, 0, 0);

/** A simple grid layout, since jsdom lays nothing out: one column per stage, cards stacked. */
function layoutRect(element: Element): DOMRect {
  const section = element.closest('section[data-stage]');
  if (!section) return element.matches('.pcard') ? draggedCardRect : rect(0, 0, 0, 0);
  const left = STAGE_ORDER.indexOf(section.getAttribute('data-stage') as Stage) * COLUMN_WIDTH;
  if (element.matches('ul')) return rect(left, 0, COLUMN_WIDTH - 20, 1000);
  const item = element.closest('li');
  if (!item) return rect(0, 0, 0, 0);
  const row = Array.from(item.parentElement!.children).indexOf(item);
  return rect(left, row * CARD_HEIGHT, COLUMN_WIDTH - 20, CARD_HEIGHT - 10);
}

const centreOf = (box: DOMRect): Point => ({
  x: box.left + box.width / 2,
  y: box.top + box.height / 2,
});
const centreOfColumn = (stage: Stage): Point => ({
  x: STAGE_ORDER.indexOf(stage) * COLUMN_WIDTH + 90,
  y: 900,
});
const centreOfCard = (stage: Stage, row: number): Point => ({
  x: STAGE_ORDER.indexOf(stage) * COLUMN_WIDTH + 90,
  y: row * CARD_HEIGHT + 25,
});

const pointer = (point: Point) => ({
  clientX: point.x,
  clientY: point.y,
  isPrimary: true,
  button: 0,
});

async function startDrag(handle: HTMLElement) {
  draggedCardRect = layoutRect(handle);
  const start = centreOf(draggedCardRect);
  await act(async () => {
    fireEvent.pointerDown(handle, pointer(start));
    fireEvent.pointerMove(document, pointer({ x: start.x + 10, y: start.y + 10 }));
  });
}

async function moveDrag(to: Point) {
  await act(async () => {
    fireEvent.pointerMove(document, pointer(to));
  });
  await act(async () => {
    fireEvent.pointerMove(document, pointer({ x: to.x + 1, y: to.y + 1 }));
  });
}

async function dragCard(name: string, to: Point) {
  const handle = cardNamed(name);
  await startDrag(handle);
  await moveDrag(to);
  await act(async () => {
    fireEvent.pointerUp(document, pointer(to));
  });
}

describe('Board', () => {
  it('FR-50 shows six columns with their counts, value and expected revenue', () => {
    renderBoard();
    for (const label of ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']) {
      expect(screen.getByRole('heading', { name: new RegExp(label) })).toBeInTheDocument();
    }
    expect(screen.getByTestId('value-new')).toHaveTextContent('$3,000');
    expect(screen.getByTestId('expected-new')).toHaveTextContent('$300');
    expect(screen.getByLabelText('2 deals')).toBeInTheDocument();
  });

  it('FR-50 names each card by what it shows: name, value, organization and date', () => {
    renderBoard();
    expect(cardNamed('Deal 1')).toHaveAccessibleName(/^Deal 1\$1,000/);
    expect(cardNamed('Deal 2')).toHaveAccessibleName(/^Deal 2\$2,000 Acme/);
    expect(within(cardNamed('Deal 4')).getByText(/LATE ·/)).toBeInTheDocument();
  });

  it('FR-56 each column has an Add deal button for its stage', async () => {
    const { user, onAdd } = renderBoard();
    await user.click(screen.getByRole('button', { name: /Add deal\s*to Proposal/ }));
    expect(onAdd).toHaveBeenCalledWith('proposal');
  });

  it('opens the deal when a card is clicked', async () => {
    const { user, router } = renderBoard();
    await user.click(cardNamed('Deal 1'));
    expect(await screen.findByText('Deal page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/deals/1');
  });

  it('opens the deal when Enter is pressed on a card', async () => {
    const { user, router } = renderBoard();
    focusCard('Deal 3');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/deals/3'));
  });

  it('FR-55 Space picks a card up, arrows move it and Space drops it', async () => {
    const { user, onCommit } = renderBoard();
    focusCard('Deal 1');
    await user.keyboard(' ');
    expect(announced()).toContain('Picked up Deal 1. New, position 1 of 2.');

    await user.keyboard('{ArrowRight}');
    expect(namesIn('Qualified')).toEqual(['Deal 1', 'Deal 3']);
    expect(announced()).toContain('Deal 1: Qualified, position 1 of 2.');

    await user.keyboard('{ArrowDown}');
    expect(namesIn('Qualified')).toEqual(['Deal 3', 'Deal 1']);
    await user.keyboard('{ArrowUp}{ArrowDown}');
    expect(namesIn('Qualified')).toEqual(['Deal 3', 'Deal 1']);

    await user.keyboard(' ');
    expect(announced()).toContain('Dropped Deal 1 in Qualified, position 2 of 2.');
    expect(onCommit).toHaveBeenCalledWith(
      1,
      'qualified',
      1,
      expect.objectContaining({ new: expect.any(Array) }),
    );
  });

  it('FR-55 arrows that would leave the board or the column do nothing', async () => {
    const { user, onCommit } = renderBoard();
    focusCard('Deal 1');
    await user.keyboard(' {ArrowLeft}{ArrowUp}');
    expect(namesIn('New')).toEqual(['Deal 1', 'Deal 2']);
    await user.keyboard('{ArrowDown}{ArrowDown}x');
    expect(namesIn('New')).toEqual(['Deal 2', 'Deal 1']);
    await user.keyboard('{ArrowUp} ');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('FR-55 the last column has no column to its right', async () => {
    const { user } = renderBoard();
    focusCard('Deal 4');
    await user.keyboard(' {ArrowRight}');
    expect(namesIn('Lost')).toEqual(['Deal 4']);
    await user.keyboard('{ArrowRight}');
    expect(namesIn('Lost')).toEqual(['Deal 4']);
  });

  it('FR-55 Escape puts a picked-up card back', async () => {
    const { user, onCommit } = renderBoard();
    focusCard('Deal 1');
    await user.keyboard(' {ArrowRight}{ArrowRight}{Escape}');
    expect(namesIn('New')).toEqual(['Deal 1', 'Deal 2']);
    expect(announced()).toContain('Move cancelled. Deal 1 is back in New.');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('FR-55 moving focus to something else cancels the move', async () => {
    const { user } = renderBoard();
    focusCard('Deal 1');
    await user.keyboard(' {ArrowRight}');
    expect(namesIn('Qualified')).toContain('Deal 1');
    await user.tab();
    expect(namesIn('New')).toEqual(['Deal 1', 'Deal 2']);
    expect(announced()).toContain('Move cancelled.');
  });

  it('FR-55 losing focus to nothing keeps the card picked up', async () => {
    const { user } = renderBoard();
    focusCard('Deal 1');
    await user.keyboard(' ');
    fireEvent.blur(cardNamed('Deal 1'));
    expect(announced()).toContain('Picked up Deal 1.');
    fireEvent.blur(cardNamed('Deal 2'), { relatedTarget: document.body });
    expect(announced()).toContain('Picked up Deal 1.');
  });

  it('FR-55 Space or Escape on another card cancels instead of dropping the wrong card', () => {
    renderBoard();
    fireEvent.keyDown(cardNamed('Deal 1'), { key: ' ' });
    fireEvent.keyDown(cardNamed('Deal 3'), { key: 'a' });
    expect(announced()).toContain('Picked up Deal 1.');
    fireEvent.keyDown(cardNamed('Deal 3'), { key: ' ' });
    expect(announced()).toContain('Move cancelled. Deal 1 is back in New.');
  });

  it('FR-55 M opens the Move to menu, which lists the other stages', async () => {
    const { user, onCommit } = renderBoard();
    focusCard('Deal 1');
    await user.keyboard('m');
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']);
    await user.click(within(menu).getByRole('menuitem', { name: 'Won' }));
    expect(namesIn('Won')).toEqual(['Deal 1', 'Deal 4']);
    expect(announced()).toContain('Moved Deal 1 to Won.');
    expect(onCommit).toHaveBeenCalledWith(1, 'won', 0, expect.any(Object));
  });

  it('FR-55 the menu button opens the menu and Escape returns focus to the card', async () => {
    const { user } = renderBoard();
    await user.click(screen.getByRole('button', { name: 'Move Deal 3 to another stage' }));
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(cardNamed('Deal 3')).toHaveFocus();
  });

  it('ignores keys pressed on the menu button inside a card', () => {
    renderBoard();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Move Deal 1 to another stage' }), {
      key: ' ',
    });
    expect(announced()).not.toContain('Picked up');
  });

  describe('with shortcuts turned off', () => {
    beforeEach(() => localStorage.setItem('accountable.shortcuts', 'off'));
    afterEach(() => localStorage.clear());

    it('FR-5 M does not open the menu', async () => {
      const { user } = renderBoard();
      focusCard('Deal 1');
      await user.keyboard('M');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
  });

  describe('dragging with a mouse', () => {
    beforeEach(() => {
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        return layoutRect(this);
      });
    });
    afterEach(() => vi.restoreAllMocks());

    it('FR-53 dropping a card in another column moves it there', async () => {
      const { onCommit } = renderBoard();
      await dragCard('Deal 1', centreOfColumn('proposal'));
      expect(namesIn('Proposal')).toEqual(['Deal 1']);
      expect(announced()).toContain('Dropped Deal 1 in Proposal, position 1.');
      expect(onCommit).toHaveBeenCalledWith(1, 'proposal', 0, expect.any(Object));
    });

    it('FR-53 dropping a card on another card in its column changes its place', async () => {
      const { onCommit } = renderBoard();
      await dragCard('Deal 1', centreOfCard('new', 1));
      expect(namesIn('New')).toEqual(['Deal 2', 'Deal 1']);
      expect(onCommit).toHaveBeenCalledWith(1, 'new', 1, expect.any(Object));
    });

    it('FR-53 dropping a card on a card in another column puts it in that place', async () => {
      const { onCommit } = renderBoard();
      await dragCard('Deal 3', centreOfCard('new', 0));
      expect(namesIn('New')).toContain('Deal 3');
      expect(onCommit).toHaveBeenCalledWith(3, 'new', expect.any(Number), expect.any(Object));
    });

    it('FR-53 dropping a card where it started saves nothing', async () => {
      const { onCommit } = renderBoard();
      await dragCard('Deal 3', centreOfColumn('qualified'));
      expect(namesIn('Qualified')).toEqual(['Deal 3']);
      expect(onCommit).not.toHaveBeenCalled();
    });

    it('FR-53 Escape during a drag puts the card back', async () => {
      const { onCommit } = renderBoard();
      const handle = cardNamed('Deal 1');
      await startDrag(handle);
      await moveDrag(centreOfColumn('won'));
      await act(async () => {
        fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
      });
      expect(namesIn('New')).toEqual(['Deal 1', 'Deal 2']);
      expect(onCommit).not.toHaveBeenCalled();
    });

    it('a click that ends a drag does not open the deal', async () => {
      const { router } = renderBoard();
      await dragCard('Deal 3', centreOfColumn('qualified'));
      fireEvent.click(cardNamed('Deal 3'));
      expect(router.state.location.pathname).toBe('/pipeline');
    });
  });
});
