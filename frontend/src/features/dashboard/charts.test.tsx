import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Schemas } from '../../lib/api';
import { renderWithApp } from '../../test-utils';
import { DealsWonChart, FunnelChart, RevenueChart } from './charts';

type Month = Schemas['MonthFigure'];
type Stage = Schemas['ColumnTotals']['stage'];

const LABELS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const REVENUE = [12000, 0, 30500, 8000, 15000, 42000];
const DEALS = [2, 0, 3, 1, 2, 4];

const months: Month[] = LABELS.map((label, i) => ({
  month: `2026-${String(i + 7).padStart(2, '0')}-01`,
  label,
  revenue: REVENUE[i]!,
  deals: DEALS[i]!,
  current: i === LABELS.length - 1,
}));

function band(stage: Stage, count: number, value: number) {
  return { stage, count, value, expected_revenue: value / 2 };
}

const funnel = [
  band('new', 3, 30000),
  band('qualified', 2, 25000),
  band('proposal', 1, 18000),
  band('negotiation', 4, 52000),
];

/** Recharts only draws once its container reports a size, which jsdom never does. */
class FixedSizeResizeObserver {
  constructor(private readonly onResize: ResizeObserverCallback) {}
  observe(target: Element) {
    const contentRect = { width: 480, height: 240 } as DOMRectReadOnly;
    this.onResize([{ target, contentRect } as ResizeObserverEntry], this as never);
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => vi.stubGlobal('ResizeObserver', FixedSizeResizeObserver));
afterEach(() => vi.unstubAllGlobals());

function focusChart(testId: string) {
  fireEvent.focus(screen.getByTestId(testId).querySelector('[tabindex="0"]')!);
}

describe('RevenueChart', () => {
  it('FR-61 labels each month with its revenue in full dollars', () => {
    renderWithApp(<RevenueChart months={months} />);
    const chart = screen.getByTestId('revenue-chart');
    expect(within(chart).getByText('$42,000')).toBeInTheDocument();
    expect(within(chart).getByText('DEC')).toBeInTheDocument();
  });

  it('FR-66 has a hidden data table as its text alternative', () => {
    renderWithApp(<RevenueChart months={months} />);
    const table = screen.getByRole('table', { name: 'Revenue won by month' });
    expect(within(table).getByRole('rowheader', { name: 'Sep' })).toBeInTheDocument();
    expect(within(table).getByText('$30,500')).toBeInTheDocument();
  });

  it('FR-66 shows a tooltip when the chart gets keyboard focus', async () => {
    renderWithApp(<RevenueChart months={months} />);
    focusChart('revenue-chart');
    expect(await screen.findByText('JUL · $12,000')).toBeInTheDocument();
  });

  it('draws without a highlighted month when none is current', () => {
    const past = months.map((m) => ({ ...m, current: false }));
    renderWithApp(<RevenueChart months={past} />);
    expect(within(screen.getByTestId('revenue-chart')).getByText('DEC')).toBeInTheDocument();
  });
});

describe('DealsWonChart', () => {
  it('FR-62 labels each month with its number of deals won', () => {
    renderWithApp(<DealsWonChart months={months} />);
    const chart = screen.getByTestId('deals-won-chart');
    expect(within(chart).getByText('NOV')).toBeInTheDocument();
    expect(within(chart).getByText('4')).toBeInTheDocument();
  });

  it('FR-66 has a hidden data table as its text alternative', () => {
    renderWithApp(<DealsWonChart months={months} />);
    const table = screen.getByRole('table', { name: 'Deals won by month' });
    expect(within(table).getByRole('row', { name: 'Dec 4' })).toBeInTheDocument();
  });

  it('FR-66 shows a tooltip counting deals on keyboard focus', async () => {
    renderWithApp(<DealsWonChart months={months} />);
    focusChart('deals-won-chart');
    expect(await screen.findByText('JUL · 2 deals')).toBeInTheDocument();
  });
});

describe('FunnelChart', () => {
  it('FR-63 shows each open stage with its value and deal count', () => {
    renderWithApp(<FunnelChart funnel={funnel} />);
    expect(screen.getByText('NEW · $30,000')).toBeInTheDocument();
    expect(screen.getByText('NEGOTIATION · $52,000')).toBeInTheDocument();
    expect(screen.getByText('1 deal')).toBeInTheDocument();
    expect(screen.getByText('4 deals')).toBeInTheDocument();
  });

  it('FR-63 links to the pipeline with a summary for screen readers', () => {
    renderWithApp(<FunnelChart funnel={funnel} />);
    const link = screen.getByRole('link', { name: /Sales funnel: New \$30,000 \(3 deals\)/ });
    expect(link).toHaveAttribute('href', '/pipeline');
  });
});
