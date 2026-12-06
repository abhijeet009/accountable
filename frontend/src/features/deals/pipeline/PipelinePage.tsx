// The pipeline page (FR-50 to FR-57).
import { useRef, useState } from 'react';
import type { Pipeline, Stage } from '../../../lib/api';
import { money } from '../../../lib/format';
import { Icon } from '../../../ui/Icon';
import { usePageTitle } from '../../../ui/PageHeader';
import { useShortcut } from '../../../ui/Shortcuts';
import { useToast } from '../../../ui/Toast';
import { DealForm } from '../DealForm';
import { OPEN_STAGES, STAGE_COLOR, STAGE_LABEL } from '../stages';
import { useMoveDeal, usePipeline } from './api';
import { Board } from './PipelineBoard';
import { columnTotals, fromPipeline, openTotals, type Board as BoardState } from './board';

/**
 * The board on screen. Moves update it first; the server's board replaces it whenever the server's
 * data or the number of saves changes and no save is still pending (FR-54).
 */
function useBoardFollowingServer(data: Pipeline | undefined, saving: number) {
  const [board, setBoard] = useState<BoardState | null>(null);
  const [synced, setSynced] = useState<{ data?: Pipeline; saving: number }>({ saving: 0 });
  if (data !== synced.data || saving !== synced.saving) {
    setSynced({ data, saving });
    if (data && saving === 0) setBoard(fromPipeline(data));
  }
  return [board, setBoard] as const;
}

export function PipelinePage() {
  usePageTitle('Pipeline');
  const { data, isError } = usePipeline();
  const move = useMoveDeal();
  const toast = useToast();
  const [adding, setAdding] = useState<Stage | null>(null);
  useShortcut('n', () => setAdding('new'));

  // The number of moves still being saved. Several can overlap when cards are moved quickly.
  const inFlight = useRef(0);
  const [saving, setSaving] = useState(0);
  const [board, setBoard] = useBoardFollowingServer(data, saving);

  const commit = (id: number, stage: Stage, index: number, rollback: BoardState) => {
    inFlight.current += 1;
    setSaving(inFlight.current);
    // mutateAsync settles for every call, so each failed move is reported, not only the latest one.
    move
      .mutateAsync({ id, stage, index })
      .catch(() => {
        // Alone, the card goes straight back. With other moves still saving, the rollback snapshot would
        // undo them too, so the board waits and then shows the server's state, which leaves this card where it was.
        if (inFlight.current === 1) setBoard(rollback);
        toast('The move wasn’t saved, so the card went back. Try again.', 'error');
      })
      .finally(() => {
        inFlight.current -= 1;
        setSaving(inFlight.current);
      });
  };

  const totals = board ? openTotals(board) : null;
  return (
    <main className="main board-page">
      <header className="dash-head">
        <h1>Pipeline</h1>
        {totals && (
          <span className="date" data-testid="board-totals">
            OPEN <b style={{ color: 'var(--midnight)' }}>{money(totals.value)}</b> · EXPECTED{' '}
            <b style={{ color: 'var(--midnight)' }}>{money(totals.expected)}</b> · {totals.count}{' '}
            DEALS
          </span>
        )}
        <span className="spacer" />
        <span className="keyhints" aria-hidden="true">
          <kbd>Space</kbd> pick up · <kbd>←</kbd>
          <kbd>→</kbd> stage · <kbd>↑</kbd>
          <kbd>↓</kbd> place · <kbd>M</kbd> move to…
        </span>
        <button type="button" className="btn btn-primary" onClick={() => setAdding('new')}>
          <Icon name="plus" />
          New deal <kbd>N</kbd>
        </button>
      </header>
      {board && totals && (
        <div
          className="bar-strip"
          role="img"
          aria-label={`Share of open value by stage: ${OPEN_STAGES.map((s) => `${STAGE_LABEL[s]} ${money(columnTotals(board[s]).value)}`).join(', ')}`}
        >
          {OPEN_STAGES.map((s) => (
            <div
              key={s}
              style={{ flex: columnTotals(board[s]).value, background: STAGE_COLOR[s] }}
            />
          ))}
        </div>
      )}
      {isError && (
        <p role="alert">
          Couldn’t load the pipeline. Check that the app is running, then reload the page.
        </p>
      )}
      {board && <Board board={board} setBoard={setBoard} onCommit={commit} onAdd={setAdding} />}
      <DealForm
        open={adding !== null}
        onOpenChange={(o) => {
          if (!o) setAdding(null);
        }}
        preset={{ stage: adding ?? 'new' }}
      />
    </main>
  );
}
