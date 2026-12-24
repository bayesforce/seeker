<script lang="ts">
  import type { QueryExecResult } from 'sql.js';
  import type { BlockType } from '../contracts';
  import ResultsTable from './ResultsTable.svelte';
  import { money, number } from '../presentation';
  let {
    result,
    type = 'line',
    x = '',
    values = [],
    currency = false,
    onDrill,
    note = ''
  }: {
    result: QueryExecResult;
    type?: BlockType;
    x?: string;
    values?: string[];
    currency?: boolean;
    onDrill?: (index: number) => void;
    note?: string;
  } = $props();
  const colors = ['#e52329', '#677d9b', '#a0aebe', '#637c70'];
  let hovered = $state<number | null>(null);
  let hidden = $state<string[]>([]);
  const numeric = $derived(
    result.columns.filter((_, index) => result.values.some((row) => typeof row[index] === 'number'))
  );
  const series = $derived(
    (values.length ? values : numeric).filter(
      (name) =>
        numeric.includes(name) &&
        (type === 'number' || name !== (x || result.columns[0])) &&
        name !== 'is_total' &&
        !hidden.includes(name)
    )
  );
  const xIndex = $derived(Math.max(0, result.columns.indexOf(x || result.columns[0])));
  const rows = $derived(result.values.slice(0, type === 'horizontal' ? 12 : 36));
  const val = (index: number, name: string) => {
    const value = rows[index]?.[result.columns.indexOf(name)];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  const label = (index: number) => String(rows[index]?.[xIndex] ?? 'Unknown');
  const domain = $derived({
    min: Math.min(0, ...rows.flatMap((_, index) => series.map((name) => val(index, name) ?? 0))),
    max:
      Math.max(1, ...rows.flatMap((_, index) => series.map((name) => val(index, name) ?? 0))) * 1.1
  });
  const y = (value: number) => 230 - ((value - domain.min) / (domain.max - domain.min)) * 230;
  const compact = (value: number) =>
    new Intl.NumberFormat('en-US', {
      notation: 'compact',
      maximumFractionDigits: 1,
      ...(currency ? { style: 'currency', currency: 'USD' } : {})
    }).format(value);
  const format = (value: number | null) =>
    value === null ? 'Not available' : currency ? money(value) : number(value);
  function axisLabel(index: number) {
    const raw = label(index);
    if (/^\d{4}-\d{2}/.test(raw))
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        ...(index === 0 ? { year: '2-digit' } : {}),
        timeZone: 'UTC'
      }).format(new Date(raw.length === 7 ? raw + '-01T00:00:00Z' : raw + 'T00:00:00Z'));
    return raw;
  }
  function path(name: string) {
    let open = false;
    return rows
      .map((_, i) => {
        const n = val(i, name);
        if (n === null) {
          open = false;
          return '';
        }
        const value = `${open ? 'L' : 'M'} ${rows.length === 1 ? 400 : (i / (rows.length - 1)) * 800} ${y(n)}`;
        open = true;
        return value;
      })
      .join(' ');
  }
  const color = (name: string) =>
    colors[
      Math.max(
        0,
        (values.length ? values : numeric.filter((c) => c !== (x || result.columns[0]))).indexOf(
          name
        )
      ) % colors.length
    ];
  const waterfallSteps = $derived.by(() => {
    let running = 0;
    return rows.map((_, index) => {
      const n = val(index, series[0]) ?? 0;
      const isTotal = Number(rows[index][result.columns.indexOf('is_total')]) === 1;
      const start = isTotal ? 0 : running;
      running = isTotal ? n : running + n;
      return { start, end: running, value: n, total: isTotal };
    });
  });
  const waterfallDomain = $derived({
    min: Math.min(0, ...waterfallSteps.flatMap((s) => [s.start, s.end])),
    max: Math.max(1, ...waterfallSteps.flatMap((s) => [s.start, s.end])) * 1.14
  });
  const waterfallY = (n: number) =>
    220 - ((n - waterfallDomain.min) / (waterfallDomain.max - waterfallDomain.min)) * 190;
  const first = $derived(numeric.length && rows.length ? val(0, numeric[0]) : null);
  const cohortColumns = $derived(
    result.columns.filter((name) => name !== (x || result.columns[0]) && name !== 'size')
  );
</script>

{#if type === 'record'}<dl class="single-record">
    {#each result.columns as column, index}<dt>{column.replaceAll('_', ' ')}</dt>
      <dd>{result.values[0]?.[index] ?? 'Not available'}</dd>{/each}
  </dl>
  {#if result.values.length > 1}<p class="record-note">
      First of {result.values.length} returned records.
    </p>{/if}
{:else if type === 'table'}<ResultsTable {result} pageSize={10} />
{:else if type === 'number'}<div class="kpi-value">
    <strong>{format(first)}</strong>{#if note}<span>{note}</span>{/if}
  </div>
{:else if !rows.length || !numeric.length}<div class="chart-empty">
    No result values to display.
  </div>
{:else if type === 'horizontal' || type === 'funnel'}
  <div class="rank-chart" class:funnel={type === 'funnel'}>
    {#each rows as row, index}<button
        class="rank-row"
        onclick={() => onDrill?.(index)}
        aria-label={`View ${label(index)} records`}
      >
        <span class="rank-label">{label(index)}</span><span class="rank-track">
          <i
            style:width={`${Math.max(1, (Math.abs(val(index, series[0]) ?? 0) / Math.max(...rows.map((_, i) => Math.abs(val(i, series[0]) ?? 0)), 1)) * 100)}%`}
            style:background={colors[index === 0 ? 0 : 1]}
          ></i>
        </span><strong>
          {format(val(index, series[0]))}{#if type === 'funnel'}<small>
              {(((val(index, series[0]) ?? 0) / Math.max(val(0, series[0]) ?? 1, 1)) * 100).toFixed(
                1
              )}%
            </small>{/if}
        </strong>
      </button>{/each}{#if note}<p>{note}</p>{/if}
  </div>
{:else if type === 'cohort'}
  <div class="cohort">
    <table>
      <caption class="sr-only">
        Retention by cohort. Unavailable windows are immature.
      </caption><thead>
        <tr>
          <th>Cohort</th><th>Size</th>{#each cohortColumns as col}<th>{col}</th>{/each}
        </tr>
      </thead><tbody>
        {#each rows as row, index}<tr>
            <th>{label(index)}</th><td>
              {row[result.columns.indexOf('size')] ?? '—'}
            </td>{#each cohortColumns as col}{@const v = val(index, col)}<td
                class:immature={v === null}
                style:background={v === null
                  ? '#f7f8fa'
                  : `rgb(229 35 41 / ${0.04 + (v / 100) * 0.28})`}
              >
                {v === null ? '—' : `${v}%`}
              </td>{/each}
          </tr>{/each}
      </tbody>
    </table>
    <p>— Observation window not yet mature. Each cohort uses its original eligible population.</p>
  </div>
{:else if type === 'waterfall'}
  <div class="waterfall">
    <svg viewBox="0 0 800 270" role="img" aria-label="Cumulative waterfall">
      <line
        x1="0"
        x2="800"
        y1={waterfallY(0)}
        y2={waterfallY(0)}
        stroke="#dfe5ed"
      />{#each waterfallSteps as step, index}{@const cx =
          ((index + 0.5) * 800) / rows.length}{@const width = Math.min(
          90,
          (800 / rows.length) * 0.6
        )}<g>
          <title>{label(index)}: {format(step.value)}; running value {format(step.end)}</title><rect
            x={cx - width / 2}
            y={Math.min(waterfallY(step.start), waterfallY(step.end))}
            {width}
            height={Math.max(1, Math.abs(waterfallY(step.start) - waterfallY(step.end)))}
            rx="2"
            fill={step.total ? '#637791' : step.value < 0 ? '#e52329' : '#3e8062'}
          /><text
            x={cx}
            y={Math.min(waterfallY(step.start), waterfallY(step.end)) - 9}
            text-anchor="middle"
          >
            {format(step.value)}
          </text><text x={cx} y="255" text-anchor="middle">
            {label(index)}
          </text>{#if index < waterfallSteps.length - 1}<line
              x1={cx + width / 2}
              x2={((index + 1.5) * 800) / rows.length - width / 2}
              y1={waterfallY(step.end)}
              y2={waterfallY(step.end)}
              stroke="#b6c1ce"
              stroke-dasharray="3 4"
            />{/if}
        </g>{/each}
    </svg>
    <p>
      Closing value <strong>{format(waterfallSteps.at(-1)?.end ?? 0)}</strong>{#if note}
        · {note}{/if}
    </p>
  </div>
{:else}
  <div class="chart">
    <div class="legend">
      {#each values.length ? values : numeric as name, index}<button
          aria-pressed={!hidden.includes(name)}
          class:hidden-series={hidden.includes(name)}
          onclick={() =>
            (hidden = hidden.includes(name)
              ? hidden.filter((entry) => entry !== name)
              : [...hidden, name])}
        >
          <i style:background={color(name)}></i>{name}
        </button>{/each}
    </div>
    <div class="cartesian">
      <div class="y-axis" aria-hidden="true">
        {#each [4, 3, 2, 1, 0] as tick}<span>
            {compact(domain.min + ((domain.max - domain.min) * tick) / 4)}
          </span>{/each}
      </div>
      <div
        class="plot"
        role="group"
        aria-label="Chart data points"
        onpointerleave={() => (hovered = null)}
      >
        <svg
          viewBox="0 0 800 230"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${series.join(', ')} by ${x || result.columns[0]}`}
        >
          {#each [0, 1, 2, 3, 4] as tick}<line
              x1="0"
              x2="800"
              y1={tick * 57.5}
              y2={tick * 57.5}
              stroke="#edf0f4"
              vector-effect="non-scaling-stroke"
            />{/each}{#if type === 'bar'}{#each rows as row, index}{#each series as name, si}{@const n =
                  val(index, name)}{#if n !== null}<rect
                    x={(index * 800) / rows.length +
                      (800 / rows.length) * 0.16 +
                      si * (((800 / rows.length) * 0.68) / Math.max(series.length, 1))}
                    y={Math.min(y(0), y(n))}
                    width={Math.max(
                      1,
                      ((800 / rows.length) * 0.68) / Math.max(series.length, 1) - 1
                    )}
                    height={Math.abs(y(0) - y(n))}
                    rx="2"
                    fill={color(name)}
                  />{/if}{/each}{/each}{:else}{#each series as name, index}<path
                d={path(name)}
                fill="none"
                stroke={color(name)}
                stroke-width="2.2"
                stroke-linejoin="round"
                stroke-linecap="round"
                vector-effect="non-scaling-stroke"
              />{/each}{/if}{#if hovered !== null}<line
              x1={(hovered / Math.max(rows.length - 1, 1)) * 800}
              x2={(hovered / Math.max(rows.length - 1, 1)) * 800}
              y1="0"
              y2="230"
              stroke="#b4bdca"
              stroke-dasharray="3 5"
              vector-effect="non-scaling-stroke"
            />{/if}
        </svg>
        <div class="plot-targets">
          {#each rows as row, index}<button
              onpointerenter={() => (hovered = index)}
              onfocus={() => (hovered = index)}
              onblur={() => (hovered = null)}
              onclick={() => onDrill?.(index)}
              aria-label={`View ${label(index)} records: ${series.map((name) => `${name} ${format(val(index, name))}`).join(', ')}`}
            ></button>{/each}
        </div>
        {#if hovered !== null}<div
            class="plot-tooltip"
            style:left={`${Math.max(15, Math.min(78, ((hovered + 0.5) / rows.length) * 100))}%`}
          >
            <strong>{label(hovered)}</strong>{#each series as name, index}<span>
                <i style:background={color(name)}></i>{name}<b>{format(val(hovered, name))}</b>
              </span>{/each}
          </div>{/if}
      </div>
      <div
        class="x-axis"
        aria-hidden="true"
        style:grid-template-columns={`repeat(${rows.length},1fr)`}
      >
        {#each rows as row, index}<span>
            {index % Math.max(1, Math.ceil(rows.length / 5)) === 0 || index === rows.length - 1
              ? axisLabel(index)
              : ''}
          </span>{/each}
      </div>
    </div>
    {#if result.values.length > rows.length}<p class="chart-limit">
        Showing {rows.length} of {result.values.length} categories. Open the data table for all returned
        rows.
      </p>{/if}
  </div>
{/if}

<style>
  .single-record {
    display: grid;
    grid-template-columns: 150px 1fr;
    gap: 12px;
    padding: 20px;
    margin: 0;
    font-size: 13px;
  }
  .single-record dt {
    color: var(--muted);
    text-transform: capitalize;
  }
  .single-record dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .record-note {
    font-size: 12px;
    color: var(--muted);
    padding: 0 20px 15px;
  }
  .waterfall svg {
    width: 100%;
    height: 240px;
    overflow: visible;
  }
  .waterfall svg text {
    fill: #586677;
    font-size: 12px;
    font-family: inherit;
  }
  .chart-limit {
    font-size: 12px;
    color: var(--muted);
    margin: 10px 0 0 50px;
  }

  .chart {
    height: 100%;
    min-height: 200px;
    display: flex;
    flex-direction: column;
    padding: 15px 18px 10px;
  }
  .legend {
    display: flex;
    gap: 18px;
    flex-wrap: wrap;
    margin-bottom: 24px;
  }
  .legend button {
    display: flex;
    gap: 6px;
    align-items: center;
    padding: 0;
    color: var(--muted);
    font-size: 12px;
  }
  .legend .hidden-series {
    text-decoration: line-through;
  }
  .legend i,
  .plot-tooltip i {
    width: 7px;
    height: 7px;
    border-radius: 2px;
    display: block;
    flex: none;
  }
  .cartesian {
    display: grid;
    grid-template-columns: 55px 1fr;
    grid-template-rows: minmax(100px, 1fr) 29px;
    flex: 1;
    min-height: 0;
  }
  .y-axis {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding-right: 12px;
    text-align: right;
    color: var(--muted);
    font-size: 12px;
    line-height: 1;
  }
  .y-axis span {
    transform: translateY(-5px);
  }
  .plot {
    position: relative;
    min-height: 0;
  }
  .plot > svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .plot-targets {
    display: flex;
    position: absolute;
    inset: 0;
  }
  .plot-targets button {
    flex: 1;
    min-width: 0;
    padding: 0;
  }
  .plot-targets button:hover {
    background: #20212402;
  }
  .plot-targets button:focus-visible {
    outline: 1px dashed var(--bf-signal-red);
    outline-offset: -1px;
  }
  .x-axis {
    grid-column: 2;
    display: grid;
    align-items: end;
    color: var(--muted);
    font-size: 12px;
  }
  .x-axis span {
    text-align: center;
    white-space: nowrap;
    overflow: visible;
  }
  .plot-tooltip {
    position: absolute;
    top: 5px;
    z-index: 4;
    transform: translateX(-50%);
    min-width: 185px;
    max-width: 270px;
    border: 1px solid #dde3eb;
    background: white;
    border-radius: 7px;
    box-shadow: 0 5px 18px #25304a12;
    padding: 11px 13px;
    pointer-events: none;
    font-size: 12px;
  }
  .plot-tooltip > strong {
    display: block;
    font-size: 12px;
    font-weight: 550;
    margin-bottom: 7px;
  }
  .plot-tooltip > span {
    display: flex;
    gap: 7px;
    align-items: center;
    white-space: nowrap;
    margin: 5px 0;
    color: var(--muted);
  }
  .plot-tooltip b {
    margin-left: auto;
    padding-left: 10px;
    font-weight: 500;
    color: var(--text);
  }
  .kpi-value {
    display: flex;
    height: 100%;
    min-height: 90px;
    flex-direction: column;
    justify-content: center;
    gap: 7px;
    padding: 14px 18px;
  }
  .kpi-value strong {
    font-size: 30px;
    font-weight: 550;
    letter-spacing: -1px;
    line-height: 1.25;
    font-variant-numeric: tabular-nums;
  }
  .kpi-value > span {
    font-size: 12px;
    color: var(--muted);
  }
  .chart-empty {
    display: grid;
    place-content: center;
    height: 100%;
    min-height: 140px;
    font-size: 13px;
    color: var(--muted);
  }
  .rank-chart {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 19px;
    height: 100%;
    padding: 20px;
  }
  .rank-row {
    display: grid;
    grid-template-columns: minmax(70px, 27%) minmax(30px, 1fr) auto;
    gap: 12px;
    align-items: center;
    text-align: left;
    font-size: 12px;
    padding: 3px 0;
  }
  .rank-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rank-track {
    height: 17px;
    border-radius: 3px;
    background: #f4f6f8;
    overflow: hidden;
  }
  .rank-track i {
    height: 100%;
    display: block;
    border-radius: 3px;
  }
  .rank-row strong {
    font-size: 12px;
    font-weight: 500;
    min-width: 60px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .rank-row small {
    display: block;
    font-size: 12px;
    color: var(--muted);
  }
  .rank-chart > p,
  .cohort > p,
  .waterfall > p {
    font-size: 12px;
    color: var(--muted);
    margin-top: 10px;
  }
  .cohort {
    padding: 17px;
    overflow: auto;
  }
  .cohort table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 3px;
    font-size: 12px;
    text-align: center;
  }
  .cohort th {
    font-weight: 500;
    padding: 8px;
    color: var(--muted);
  }
  .cohort td {
    padding: 12px 8px;
    border-radius: 3px;
  }
  .cohort .immature {
    color: #626f82;
  }
  .waterfall {
    padding: 20px;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  @media (max-width: 600px) {
    .chart {
      padding: 15px 12px 10px;
    }
    .legend {
      gap: 12px;
    }
    .cartesian {
      grid-template-columns: 46px 1fr;
    }
    .x-axis {
      font-size: 12px;
    }
    .rank-chart {
      padding: 17px;
    }
    .rank-row {
      gap: 8px;
    }
    .plot-tooltip {
      min-width: 160px;
    }
    .kpi-value strong {
      font-size: 26px;
    }
  }
</style>
