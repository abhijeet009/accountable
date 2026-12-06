// The pipeline board (FR-50 to FR-57). dnd-kit handles mouse dragging; the keyboard path is
// Space to pick up, arrows to move, Space to drop and Esc to cancel, with each step announced.
import {
  closestCorners,
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Card, Stage } from '../../../lib/api';
import { money, shortDate } from '../../../lib/format';
import { useShortcutsEnabled } from '../../../ui/Shortcuts';
import { OPEN_STAGES, STAGES, STAGE_COLOR, STAGE_LABEL, USUAL_PROBABILITY } from '../stages';
import { columnTotals, findCard, moveCard, type Board as BoardState } from './board';
import { MoveToMenu } from './MoveToMenu';

const cardKey = (id: number) => `card-${id}`;
const colKey = (stage: Stage) => `col-${stage}`;
const idFromKey = (key: string | number) => Number(String(key).replace('card-', ''));

type CardProps = {
  card: Card;
  stage: Stage;
  picked: boolean;
  menuOpen: boolean;
  onMenuOpen: (open: boolean) => void;
  onKey: (e: KeyboardEvent<HTMLDivElement>, card: Card) => void;
  onBlur: (e: FocusEvent<HTMLDivElement>, card: Card) => void;
  onMoveTo: (card: Card, stage: Stage) => void;
  onOpen: (card: Card) => void;
};

function CardView({
  card,
  stage,
  dragging,
  overlay,
}: {
  card: Card;
  stage: Stage;
  dragging?: boolean;
  overlay?: boolean;
}) {
  const now = new Date();
  return (
    <>
      <span
        className="bar"
        aria-hidden="true"
        style={{ background: card.late ? 'var(--raspberry)' : STAGE_COLOR[stage] }}
      />
      <div className="body">
        <div className="top">
          <span className="nm">{card.name}</span>
          <span className="vl">{money(card.value)}</span>
        </div>
        <div className="bt">
          <span>{card.organization_name ?? '—'}</span>
          {card.close_date && (
            <span className="mono">
              {card.late ? 'LATE · ' : ''}
              {shortDate(card.close_date, now)}
            </span>
          )}
        </div>
      </div>
      {(dragging || overlay) && <span />}
    </>
  );
}

function SortableCard({
  card,
  stage,
  picked,
  menuOpen,
  onMenuOpen,
  onKey,
  onBlur,
  onMoveTo,
  onOpen,
}: CardProps) {
  const { setNodeRef, listeners, attributes, transform, transition, isDragging } = useSortable({
    id: cardKey(card.id),
    attributes: { roleDescription: 'deal card' },
  });
  const ref = useRef<HTMLDivElement | null>(null);
  if (isDragging) {
    return (
      <li
        ref={setNodeRef as never}
        className="drop-slot"
        aria-hidden="true"
        style={{ transform: CSS.Transform.toString(transform), transition }}
      />
    );
  }
  return (
    <li
      ref={setNodeRef as never}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div
        ref={ref}
        {...attributes}
        {...listeners}
        // Click and Enter open the deal, so the card is a link; unlike a button, a link may hold the card's menu button.
        role="link"
        tabIndex={0}
        data-card-id={card.id}
        aria-pressed={undefined}
        aria-describedby="board-help"
        className={`pcard${card.late ? ' late' : ''}${picked ? ' overlay' : ''}`}
        onClick={() => onOpen(card)}
        onKeyDown={(e) => onKey(e, card)}
        onBlur={(e) => onBlur(e, card)}
      >
        <CardView card={card} stage={stage} />
        <MoveToMenu
          name={card.name}
          stage={stage}
          open={menuOpen}
          onOpenChange={onMenuOpen}
          onMove={(s) => onMoveTo(card, s)}
          onClosed={() => ref.current?.focus()}
        />
      </div>
    </li>
  );
}

function Column({
  stage,
  cards,
  children,
  onAdd,
}: {
  stage: Stage;
  cards: Card[];
  children: React.ReactNode;
  onAdd: () => void;
}) {
  const { setNodeRef } = useDroppable({ id: colKey(stage) });
  const totals = columnTotals(cards);
  const closed = !OPEN_STAGES.includes(stage);
  return (
    <section
      className={closed ? 'col closed' : 'col'}
      aria-labelledby={`col-${stage}`}
      data-stage={stage}
    >
      <div className="col-head">
        <h2 id={`col-${stage}`}>
          <span>
            <span className="sq" aria-hidden="true" style={{ background: STAGE_COLOR[stage] }} />
            {STAGE_LABEL[stage]}
          </span>
          <span className="c" aria-label={`${totals.count} deals`}>
            {totals.count}
          </span>
        </h2>
        <div className="sums">
          <span>
            value<b data-testid={`value-${stage}`}>{money(totals.value)}</b>
          </span>
          <span>
            expected<b data-testid={`expected-${stage}`}>{money(totals.expected)}</b>
          </span>
        </div>
      </div>
      <SortableContext
        id={colKey(stage)}
        items={cards.map((c) => cardKey(c.id))}
        strategy={verticalListSortingStrategy}
      >
        <ul ref={setNodeRef as never} className="cards" aria-label={`${STAGE_LABEL[stage]} deals`}>
          {children}
        </ul>
      </SortableContext>
      <button type="button" className="addrow" onClick={onAdd}>
        + Add deal<span className="sr-only"> to {STAGE_LABEL[stage]}</span>
      </button>
    </section>
  );
}

type Props = {
  board: BoardState;
  setBoard: (board: BoardState) => void;
  onCommit: (id: number, stage: Stage, index: number, rollback: BoardState) => void;
  onAdd: (stage: Stage) => void;
};

type CardPlace = { stage: Stage; index: number };
type PickedCard = { id: number; snapshot: BoardState; from: CardPlace };

/** Where an arrow key takes a picked-up card, or null when the key doesn't move it. */
function boardAfterArrow(board: BoardState, id: number, at: CardPlace, key: string) {
  const col = STAGES.indexOf(at.stage);
  const toStage = (stage: Stage) => moveCard(board, id, stage, at.index, USUAL_PROBABILITY[stage]);
  if (key === 'ArrowLeft' && col > 0) return toStage(STAGES[col - 1]!);
  if (key === 'ArrowRight' && col < STAGES.length - 1) return toStage(STAGES[col + 1]!);
  if (key === 'ArrowUp' && at.index > 0) return moveCard(board, id, at.stage, at.index - 1);
  if (key === 'ArrowDown' && at.index < board[at.stage].length - 1)
    return moveCard(board, id, at.stage, at.index + 1);
  return null;
}

export function Board({ board, setBoard, onCommit, onAdd }: Props) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [active, setActive] = useState<{
    card: Card;
    snapshot: BoardState;
    from: CardPlace;
  } | null>(null);
  const [picked, setPicked] = useState<PickedCard | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const { enabled: shortcutsOn } = useShortcutsEnabled();
  const navigate = useNavigate();
  const lastDragEnd = useRef(-1000);
  // A click that ends a drag shouldn't open the deal.
  const open = (card: Card) => {
    if (performance.now() - lastDragEnd.current > 250) navigate(`/deals/${card.id}`);
  };

  // Keep focus on a picked-up card as it moves between columns.
  useEffect(() => {
    if (!picked) return;
    document.querySelector<HTMLElement>(`[data-card-id="${picked.id}"]`)?.focus();
  }, [board, picked]);

  const place = (id: number) => {
    const at = findCard(board, id)!;
    return {
      ...at,
      text: `${STAGE_LABEL[at.stage]}, position ${at.index + 1} of ${board[at.stage].length}`,
    };
  };

  // Puts a picked-up card back where it started.
  const cancelPicked = () => {
    if (!picked) return;
    const name = findCard(picked.snapshot, picked.id);
    const cardName = name ? picked.snapshot[name.stage][name.index]!.name : 'The card';
    setBoard(picked.snapshot);
    setPicked(null);
    setAnnouncement(`Move cancelled. ${cardName} is back in ${STAGE_LABEL[picked.from.stage]}.`);
  };

  // Focus moving to something else (Tab, a click) cancels a keyboard move. When the card itself is
  // re-rendered in another column, focus has no new target, so that doesn't count.
  const onCardBlur = (e: FocusEvent<HTMLDivElement>, card: Card) => {
    if (!picked || picked.id !== card.id) return;
    const next = e.relatedTarget;
    if (next instanceof HTMLElement && next.dataset.cardId !== String(card.id)) cancelPicked();
  };

  const pickUp = (card: Card, at: CardPlace) => {
    setPicked({ id: card.id, snapshot: board, from: at });
    setAnnouncement(
      `Picked up ${card.name}. ${place(card.id).text}. Use the arrow keys to move it, Space to drop it, or Escape to cancel.`,
    );
  };

  const drop = (card: Card, at: CardPlace, held: PickedCard) => {
    setPicked(null);
    setAnnouncement(`Dropped ${card.name} in ${place(card.id).text}.`);
    if (held.from.stage !== at.stage || held.from.index !== at.index)
      onCommit(card.id, at.stage, at.index, held.snapshot);
  };

  const stepPicked = (e: KeyboardEvent<HTMLDivElement>, card: Card, at: CardPlace) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelPicked();
      return;
    }
    if (e.key.startsWith('Arrow')) e.preventDefault();
    const next = boardAfterArrow(board, card.id, at, e.key);
    if (!next) return;
    setBoard(next);
    const after = findCard(next, card.id)!;
    setAnnouncement(
      `${card.name}: ${STAGE_LABEL[after.stage]}, position ${after.index + 1} of ${next[after.stage].length}.`,
    );
  };

  // Focus is on another card while one is picked up: Space or Esc cancels, so the wrong card is never dropped.
  const onKeyWhileOtherPicked = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== ' ' && e.key !== 'Escape') return;
    e.preventDefault();
    cancelPicked();
  };

  const onKeyWhileNothingPicked = (e: KeyboardEvent<HTMLDivElement>, card: Card) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.click();
    } else if ((e.key === 'm' || e.key === 'M') && shortcutsOn) {
      e.preventDefault();
      setMenuFor(card.id);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>, card: Card) => {
    if (e.target !== e.currentTarget) return;
    const at = findCard(board, card.id)!;
    if (picked && picked.id !== card.id) return onKeyWhileOtherPicked(e);
    if (e.key === ' ') {
      e.preventDefault();
      if (picked) drop(card, at, picked);
      else pickUp(card, at);
      return;
    }
    if (picked) stepPicked(e, card, at);
    else onKeyWhileNothingPicked(e, card);
  };

  const moveTo = (card: Card, stage: Stage) => {
    const snapshot = board;
    setBoard(moveCard(board, card.id, stage, 0, USUAL_PROBABILITY[stage]));
    setAnnouncement(`Moved ${card.name} to ${STAGE_LABEL[stage]}.`);
    onCommit(card.id, stage, 0, snapshot);
  };

  const containerOf = (key: string | number): Stage | null => {
    const k = String(key);
    if (k.startsWith('col-')) return k.slice(4) as Stage;
    return findCard(board, idFromKey(k))?.stage ?? null;
  };

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const id = idFromKey(a.id);
    const at = findCard(board, id)!;
    setActive({
      card: board[at.stage][at.index]!,
      snapshot: board,
      from: { stage: at.stage, index: at.index },
    });
  };

  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (!over) return;
    const fromStage = containerOf(a.id);
    const toStage = containerOf(over.id);
    if (!fromStage || !toStage || fromStage === toStage) return;
    const overIndex = String(over.id).startsWith('col-')
      ? board[toStage].length
      : board[toStage].findIndex((c) => c.id === idFromKey(over.id));
    setBoard(
      moveCard(
        board,
        idFromKey(a.id),
        toStage,
        overIndex < 0 ? board[toStage].length : overIndex,
        USUAL_PROBABILITY[toStage],
      ),
    );
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    lastDragEnd.current = performance.now();
    const started = active;
    setActive(null);
    if (!started) return;
    const id = idFromKey(a.id);
    let next = board;
    const at = findCard(board, id)!;
    if (over && !String(over.id).startsWith('col-')) {
      const overAt = findCard(board, idFromKey(over.id));
      if (overAt && overAt.stage === at.stage && overAt.index !== at.index) {
        next = moveCard(board, id, at.stage, overAt.index);
        setBoard(next);
      }
    }
    const final = findCard(next, id)!;
    if (final.stage !== started.from.stage || final.index !== started.from.index) {
      setAnnouncement(
        `Dropped ${started.card.name} in ${STAGE_LABEL[final.stage]}, position ${final.index + 1}.`,
      );
      onCommit(id, final.stage, final.index, started.snapshot);
    }
  };

  return (
    <>
      <p id="board-help" className="sr-only">
        Press Space to pick up the card, the arrow keys to move it and Space to drop it. Press M for
        the Move to menu, or Enter to open the deal.
      </p>
      <div className="sr-only" aria-live="assertive" role="status">
        {announcement}
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          if (active) setBoard(active.snapshot);
          setActive(null);
        }}
        accessibility={{
          announcements: {
            onDragStart: () => (active ? `Picked up ${active.card.name}.` : 'Picked up a card.'),
            onDragOver: ({ over }) =>
              over ? `Over ${STAGE_LABEL[containerOf(over.id) ?? 'new']}.` : '',
            onDragEnd: ({ over }) =>
              over ? `Dropped in ${STAGE_LABEL[containerOf(over.id) ?? 'new']}.` : 'Dropped.',
            onDragCancel: () => 'Move cancelled.',
          },
        }}
      >
        <div className="board">
          {STAGES.map((stage) => (
            <Column key={stage} stage={stage} cards={board[stage]} onAdd={() => onAdd(stage)}>
              {board[stage].map((card) => (
                <SortableCard
                  key={card.id}
                  card={card}
                  stage={stage}
                  picked={picked?.id === card.id}
                  menuOpen={menuFor === card.id}
                  onMenuOpen={(o) => setMenuFor(o ? card.id : null)}
                  onKey={onKey}
                  onBlur={onCardBlur}
                  onMoveTo={moveTo}
                  onOpen={open}
                />
              ))}
            </Column>
          ))}
        </div>
        <DragOverlay>
          {active && (
            <div className={`pcard overlay${active.card.late ? ' late' : ''}`}>
              <CardView
                card={active.card}
                stage={findCard(board, active.card.id)?.stage ?? active.from.stage}
                overlay
              />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </>
  );
}
