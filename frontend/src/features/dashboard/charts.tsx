// Revenue line, deals-won bars and the funnel (FR-61 to FR-63, FR-66). Each chart has a text
// alternative, and the Recharts charts show their tooltips on hover and on keyboard focus.
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Schemas } from '../../lib/api';
import { money, moneyShort, plural } from '../../lib/format';
import { STAGE_COLOR, STAGE_LABEL, STAGE_TEXT_COLOR } from '../deals/stages';

type Month = Schemas['MonthFigure'];
type Funnel = Schemas['ColumnTotals'][];

// Colors are tokens (styles/tokens.css), so the charts follow the mode.
const LINE = 'var(--chart-line)';
const MARIGOLD = 'var(--marigold)';
const MARIGOLD_BAND = 'var(--chart-band)';
const MARIGOLD_TEXT = 'var(--marigold-text)';
const BAR = 'var(--chart-bar)';
const MUTED = 'var(--ink-muted)';
const INK = 'var(--ink)';
const tick = { fontFamily: 'var(--font-mono)', fontSize: 10.5, fill: MUTED };

function Tip({
  active,
  payload,
  label,
  kind,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
  kind: 'money' | 'count';
}) {
  if (!active || !payload?.length) return null;
  const v = payload[0]!.value;
  return (
    <div className="chart-tip">
      {label} · {kind === 'money' ? money(v) : plural(v, 'deal')}
    </div>
  );
}

/** A visually hidden data table for screen readers. */
function DataTable({ caption, rows }: { caption: string; rows: [string, string][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th scope="row">{k}</th>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function RevenueChart({ months }: { months: Month[] }) {
  const data = months.map((m) => ({ ...m, label: m.label.toUpperCase() }));
  const current = data.find((m) => m.current)?.label;
  const summary = `Revenue won by month: ${months.map((m) => `${m.label} ${money(m.revenue)}`).join(', ')}`;
  return (
    <>
      <div className="chart-box" data-testid="revenue-chart">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 22, right: 28, bottom: 0, left: 0 }}
            accessibilityLayer
            title={summary}
          >
            <CartesianGrid vertical={false} stroke="var(--rule)" />
            {current && (
              <ReferenceLine x={current} stroke={MARIGOLD_BAND} strokeWidth={64} zIndex={-90} />
            )}
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              padding={{ left: 24, right: 24 }}
              tick={({ x, y, payload }) => (
                <text
                  x={x}
                  y={Number(y) + 12}
                  textAnchor="middle"
                  style={{
                    ...tick,
                    fill: payload.value === current ? MARIGOLD_TEXT : MUTED,
                    fontWeight: payload.value === current ? 700 : 400,
                  }}
                >
                  {payload.value}
                </text>
              )}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={44}
              tick={tick}
              tickFormatter={(v: number) => moneyShort(v)}
            />
            <Tooltip content={<Tip kind="money" />} cursor={{ stroke: 'var(--chart-cursor)' }} />
            <Line
              type="linear"
              dataKey="revenue"
              stroke={LINE}
              strokeWidth={2.5}
              isAnimationActive={false}
              dot={(p: {
                cx?: number;
                cy?: number;
                payload?: Month & { label: string };
                index?: number;
              }) =>
                p.payload?.current ? (
                  <circle
                    key={p.index}
                    cx={p.cx}
                    cy={p.cy}
                    r={6}
                    fill={MARIGOLD}
                    stroke={LINE}
                    strokeWidth={2.5}
                  />
                ) : (
                  <circle key={p.index} cx={p.cx} cy={p.cy} r={3.5} fill={LINE} />
                )
              }
              activeDot={{ r: 5, fill: LINE }}
            >
              <LabelList
                dataKey="revenue"
                position="top"
                offset={10}
                formatter={(v: unknown) => money(Number(v))}
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10.5,
                  fill: INK,
                  fontWeight: 600,
                }}
              />
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Revenue won by month"
        rows={months.map((m) => [m.label, money(m.revenue)])}
      />
    </>
  );
}

export function DealsWonChart({ months }: { months: Month[] }) {
  const data = months.map((m) => ({ ...m, label: m.label.toUpperCase() }));
  const summary = `Deals won by month: ${months.map((m) => `${m.label} ${m.deals}`).join(', ')}`;
  return (
    <>
      <div className="chart-box" data-testid="deals-won-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 28, bottom: 4, left: 0 }}
            accessibilityLayer
            title={summary}
          >
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis
              type="category"
              dataKey="label"
              tickLine={false}
              axisLine={false}
              width={40}
              tick={({ x, y, payload }) => {
                const isCurrent = data.find((m) => m.label === payload.value)?.current;
                return (
                  <text
                    x={Number(x) - 4}
                    y={Number(y) + 4}
                    textAnchor="end"
                    style={{
                      ...tick,
                      fill: isCurrent ? MARIGOLD_TEXT : MUTED,
                      fontWeight: isCurrent ? 700 : 400,
                    }}
                  >
                    {payload.value}
                  </text>
                );
              }}
            />
            <Tooltip content={<Tip kind="count" />} cursor={{ fill: 'var(--chart-cursor-fill)' }} />
            <Bar dataKey="deals" radius={4} barSize={20} isAnimationActive={false}>
              {data.map((m) => (
                <Cell key={m.label} fill={m.current ? MARIGOLD : BAR} />
              ))}
              <LabelList
                dataKey="deals"
                position="right"
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10.5,
                  fill: INK,
                  fontWeight: 600,
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Deals won by month"
        rows={months.map((m) => [m.label, String(m.deals)])}
      />
    </>
  );
}

/** Funnel of open value by stage, New at the top. */
export function FunnelChart({ funnel }: { funnel: Funnel }) {
  const summary = `Sales funnel: ${funnel.map((f) => `${STAGE_LABEL[f.stage]} ${money(f.value)} (${plural(f.count, 'deal')})`).join(', ')}`;
  const bands = [
    [10, 330, 304, 36],
    [38, 302, 280, 60],
    [62, 278, 258, 82],
    [84, 256, 240, 100],
  ];
  return (
    <Link to="/pipeline" className="funnel" style={{ display: 'block', borderRadius: 8 }}>
      {/* Text, not aria-label, so the link's name includes what the chart shows (axe label-content-name-mismatch). */}
      <span className="sr-only">{summary}. Open the pipeline.</span>
      <svg viewBox="0 0 340 222" aria-hidden="true">
        {funnel.map((f, i) => {
          const [l, r, br, bl] = bands[i]!;
          const top = 4 + i * 54;
          const halo =
            i === 1
              ? { stroke: 'var(--stage-halo)', strokeWidth: 3, paintOrder: 'stroke' as const }
              : {};
          return (
            <g key={f.stage}>
              <path
                d={`M${l} ${top} H${r} L${br} ${top + 50} H${bl} Z`}
                fill={STAGE_COLOR[f.stage]}
              />
              <text
                x={170}
                y={top + 23}
                textAnchor="middle"
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 700,
                  fontSize: 11,
                  fill: STAGE_TEXT_COLOR[f.stage],
                  ...halo,
                }}
              >
                {STAGE_LABEL[f.stage].toUpperCase()} · {money(f.value)}
              </text>
              <text
                x={170}
                y={top + 39}
                textAnchor="middle"
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 500,
                  fontSize: 11,
                  fill: STAGE_TEXT_COLOR[f.stage],
                  ...halo,
                }}
              >
                {plural(f.count, 'deal')}
              </text>
            </g>
          );
        })}
      </svg>
    </Link>
  );
}
