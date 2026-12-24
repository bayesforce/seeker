<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { onDestroy } from 'svelte';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { planQuestion, type AnswerPlan } from '../questions';
  import { runQuery } from '../queries';
  import { type QueryResult, type BlockType } from '../contracts';
  import { csv, date, href, number, money } from '../presentation';
  import { pointSql } from '../sql';
  import ArtifactTable from '../ui/ArtifactTable.svelte';
  import ResultChart from '../ui/ResultChart.svelte';
  import ShareDialog from '../ui/ShareDialog.svelte';
  import Status from '../ui/Status.svelte';
  const app = useApp();
  let prompt = $state(''),
    filter = $state(''),
    question = $state(''),
    plan = $state<AnswerPlan | null>(null),
    result = $state<QueryResult | null>(null),
    busy = $state(false),
    error = $state(''),
    tab = $state('Answer'),
    sharing = $state(false),
    correction = $state(false),
    correctionText = $state(''),
    chart = $state<BlockType>('line'),
    previousQuestions = $state<string[]>([]),
    loaded = $state(''),
    recordSearch = $state('');
  let controller: AbortController;
  const selected = $derived(app.find(page.url.searchParams.get('id')));
  const questions = $derived(
    app.list('question').filter((q) => q.title.toLowerCase().includes(filter.toLowerCase()))
  );
  const summary = $derived.by(() => {
    if (!result?.values.length) return 'No records matched the query.';
    const indexes = result.columns
      .map((_, i) => i)
      .filter((i) => result!.values.some((row) => typeof row[i] === 'number'));
    if (result.values.length === 1)
      return indexes
        .map(
          (i) =>
            `${result!.columns[i]}: ${plan?.currency ? money(Number(result!.values[0][i])) : number(Number(result!.values[0][i]))}`
        )
        .join(' · ');
    const category = result.columns.findIndex((_, i) =>
      result!.values.some((row) => typeof row[i] === 'string')
    );
    if (category >= 0 && indexes.length) {
      const totals = indexes
        .map((i) => ({
          name: result!.columns[i],
          total: result!.values.reduce((sum, row) => sum + Number(row[i] ?? 0), 0)
        }))
        .sort((a, b) => b.total - a.total);
      const total = totals.reduce((sum, s) => sum + s.total, 0);
      if (totals.length > 1 && total > 0)
        return `${totals[0].name} contributed ${((totals[0].total / total) * 100).toFixed(1)}% of the returned total (${plan?.currency ? money(totals[0].total) : number(totals[0].total)}). The result covers ${result.values.length} ${result.columns[category].replaceAll('_', ' ')} values.`;
      const top = [...result.values].sort(
        (a, b) => Number(b[indexes[0]] ?? 0) - Number(a[indexes[0]] ?? 0)
      )[0];
      return `${String(top[category])} has the highest ${result.columns[indexes[0]].replaceAll('_', ' ')} at ${plan?.currency ? money(Number(top[indexes[0]])) : number(Number(top[indexes[0]]))}. ${result.values.length} groups returned.`;
    }
    return `${result.values.length.toLocaleString()} result rows returned.`;
  });
  $effect(() => {
    const item = selected;
    if (item?.kind === 'question' && loaded !== item.id) {
      loaded = item.id;
      previousQuestions = [];
      question = item.title;
      prompt = '';
      plan = {
        sql: item.sql,
        chart: (item.properties.chart ?? 'line') as BlockType,
        x: String(item.properties.x ?? ''),
        values: [],
        currency: Boolean(
          item.properties.currency ??
          (item.unit === 'USD' || /THEN total|SUM\(total|total_spending/i.test(item.sql))
        ),
        citations: item.dependencies,
        method: 'Saved SQL question · version ' + item.version,
        caveat:
          'Read-only snapshot. Review the query grain and time window before comparing results.'
      };
      chart = plan.chart;
      void execute(plan);
    }
  });
  $effect(() => {
    if (!page.url.searchParams.get('id') && loaded) {
      loaded = '';
      question = '';
      result = null;
      plan = null;
      error = '';
      previousQuestions = [];
      controller?.abort();
    }
  });
  onDestroy(() => controller?.abort());
  async function execute(next: AnswerPlan) {
    controller?.abort();
    controller = new AbortController();
    busy = true;
    error = '';
    result = null;
    tab = 'Answer';
    try {
      const data = await runQuery(
        {
          sql: next.sql,
          workspaceId: app.workspaceId,
          signal: controller.signal,
          timeoutMs: (app.state?.settings[app.workspaceId].queryTimeout ?? 15) * 1000
        },
        app.state?.settings[app.workspaceId].rowLimit ?? 1000
      );
      result = data;
      await app.recordRun({
        id: crypto.randomUUID(),
        artifactId: selected?.id ?? 'question-draft',
        workspaceId: app.workspaceId,
        createdAt: new Date().toISOString(),
        status: 'Passed',
        rows: data.values.length,
        duration: data.durationMs,
        note: next.method,
        sql: next.sql
      });
    } catch (cause) {
      if (!controller.signal.aborted)
        error = cause instanceof Error ? cause.message : 'Question failed.';
      else error = 'Query cancelled.';
    } finally {
      busy = false;
    }
  }
  async function ask(text = prompt) {
    if (!text.trim() || busy) return;
    const submitted = text.trim();
    prompt = '';
    if (question) previousQuestions = [...previousQuestions, question];
    question = submitted;
    controller?.abort();
    controller = new AbortController();
    busy = true;
    error = '';
    try {
      const next = await planQuestion({
        question: submitted,
        workspaceId: app.workspaceId,
        previousSql: plan?.sql,
        signal: controller.signal
      });
      plan = next;
      chart = next.chart;
      await execute(next);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'The question could not be planned.';
      busy = false;
    }
  }
  function save() {
    if (!plan) return;
    const draft = selected ? structuredClone($state.snapshot(selected)) : app.blank('question');
    draft.title = question.slice(0, 120);
    draft.sql = plan.sql;
    draft.status = 'Draft';
    draft.dependencies = plan.citations;
    draft.properties = {
      ...draft.properties,
      chart,
      x: plan.x,
      currency: plan.currency,
      method: plan.method,
      followups: previousQuestions
    };
    app.editor = { kind: 'question', draft };
  }
  async function remember() {
    if (!correctionText.trim()) return;
    try {
      const draft = app.blank('memory');
      draft.title = 'Correction: ' + question.slice(0, 90);
      draft.body = correctionText.trim();
      draft.status = 'In review';
      draft.scope = 'Workspace';
      draft.dependencies = selected ? [selected.id] : [];
      draft.properties = {
        source: 'Question feedback',
        question,
        sql: plan?.sql ?? '',
        reason: 'Requires review before reuse'
      };
      await app.save(draft, 'Correction proposed');
      correction = false;
      correctionText = '';
      app.notify('Correction sent to the knowledge review queue');
    } catch (cause) {
      app.notify(cause instanceof Error ? cause.message : 'Could not save correction.');
    }
  }
  async function feedback(value: string) {
    if (!selected) {
      app.notify('Save the question before recording a rating.');
      return;
    }
    try {
      await app.save(
        { ...$state.snapshot(selected), properties: { ...selected.properties, feedback: value } },
        'Answer rated ' + value
      );
      app.notify('Feedback recorded');
    } catch (cause) {
      app.notify(cause instanceof Error ? cause.message : 'Could not save feedback.');
    }
  }
  async function addReport(id: string) {
    const report = app.find(id);
    if (!report || !plan) return;
    try {
      await app.save(
        {
          ...$state.snapshot(report),
          status: 'Draft',
          blocks: [
            ...report.blocks,
            {
              id: crypto.randomUUID(),
              title: question,
              type: chart,
              metricId: '',
              sql: plan.sql,
              width: 'full',
              body: '',
              x: plan.x,
              values: plan.values,
              currency: plan.currency,
              note: plan.caveat
            }
          ]
        },
        'Question added to report'
      );
      app.notify('Question added to report draft');
    } catch (cause) {
      app.notify(cause instanceof Error ? cause.message : 'Could not add to report.');
    }
  }
</script>

<div class="questions-workspace">
  <aside class="question-list" aria-label="Saved questions">
    <header>
      <h2>Saved questions<span>{questions.length}</span></h2>
      <a class="icon-button" href="/questions?new=true" aria-label="New question">
        <Icon name="Add" size={16} />
      </a>
    </header>
    <label class="search-field">
      <Icon name="Search" size={14} /><input
        aria-label="Search saved questions"
        bind:value={filter}
        placeholder="Search questions…"
      />
    </label>
    <div class="saved-question-scroll">
      {#each questions as item}<a href={href(item)} class:active={selected?.id === item.id}>
          <Icon name="Chat" size={16} />
          <div>
            <strong>{item.title}</strong><span>
              {date(item.updatedAt)} · {app.member(item.ownerId)?.name.split(' ')[0]}
            </span>
          </div>
          {#if item.favorite}<Icon name="Star" size={12} />{/if}
        </a>{/each}
    </div>
    <footer><Icon name="Database" size={14} />Analytics warehouse<span>Read-only</span></footer>
  </aside>
  <div class="question-main">
    <header class="question-heading">
      <div>
        <Icon name="Chat" size={18} />
        <h1>{selected?.title ?? 'New question'}</h1>
        {#if selected}<Status value={selected.status} compact />{/if}
      </div>
      <div class="page-actions">
        {#if selected}<button
            class="icon-button"
            aria-label="Question history"
            onclick={() => (app.selectedId = selected.id)}
          >
            <Icon name="Clock" size={16} />
          </button><button class="btn" onclick={() => (sharing = true)}>
            <Icon name="Share" size={14} />Share
          </button>{/if}<button
          class="btn primary"
          disabled={!plan || !app.canEdit || busy}
          onclick={save}
        >
          <Icon name="Bookmark" size={14} />Save question
        </button>
      </div>
    </header>
    <div class="question-content">
      {#if previousQuestions.length}<details class="previous-turns">
          <summary>
            {previousQuestions.length} previous {previousQuestions.length === 1
              ? 'question'
              : 'questions'}
          </summary>{#each previousQuestions as prior}<p>{prior}</p>{/each}
        </details>{/if}
      {#if question}<div class="user-question">
          <span class="user-bubble">{question}</span><span class="user-initial">SK</span>
        </div>{/if}{#if busy}<div class="answer-loading" role="status">
          <span class="processing-icon"><Icon name="Refresh" size={16} /></span>
          <p>Running read-only query…</p>
          <button class="btn" onclick={() => controller?.abort()}>Cancel</button>
          <div class="answer-skeleton"></div>
        </div>{:else if error}<div class="inline-error" role="alert">{error}</div>
        <button
          class="btn error-sql"
          onclick={() => {
            app.sql = plan?.sql ?? app.sql;
            void goto('/studio');
          }}
        >
          Open SQL editor<Icon name="ArrowUpRight" size={13} />
        </button>{:else if result && plan}<article class="answer">
          <div class="answer-method">
            <span class="assistant-mark"><Icon name="Search" size={13} /></span>{plan.method}<span>
              {result.durationMs} ms
            </span>
          </div>
          <p class="answer-summary">{summary}</p>
          <div class="answer-card">
            <header>
              <h2>{question}</h2>
              <div>
                <select class="chart-select" aria-label="Answer visualization" bind:value={chart}>
                  <option value="line">Line</option><option value="bar">Bar</option><option
                    value="horizontal"
                  >
                    Ranking
                  </option><option value="number">Metric</option>
                </select><button
                  class="icon-button"
                  aria-label="Export answer CSV"
                  onclick={() => {
                    if (result) csv(result.columns, result.values, question.slice(0, 70) + '.csv');
                  }}
                >
                  <Icon name="Download" size={15} />
                </button>
              </div>
            </header>
            <div class="tabs answer-tabs">
              {#each ['Answer', 'Data', 'SQL', 'Context'] as name}<button
                  class:active={tab === name}
                  onclick={() => (tab = name)}
                >
                  {name}
                </button>{/each}
            </div>
            {#if tab === 'Answer'}<div class="answer-chart">
                <ResultChart
                  {result}
                  type={chart}
                  x={plan.x}
                  values={plan.values}
                  currency={plan.currency}
                  onDrill={(index) => {
                    if (result && plan)
                      app.records = {
                        title: question,
                        sql: pointSql(
                          plan.sql,
                          plan.x || result.columns[0],
                          result.values[index]?.[Math.max(0, result.columns.indexOf(plan.x))]
                        ),
                        source: 'Question result'
                      };
                  }}
                />
              </div>{:else if tab === 'Data'}<div class="answer-data">
                <ResultChart {result} type="table" />
              </div>{:else if tab === 'SQL'}<div class="answer-sql">
                <div>
                  <span>Executed SQL · SQLite</span><button
                    class="btn"
                    onclick={() => {
                      if (plan) {
                        app.sql = plan.sql;
                        app.queryName = question;
                        void goto('/studio');
                      }
                    }}
                  >
                    <Icon name="Terminal" size={13} />Open in editor
                  </button>
                </div>
                <pre>{plan.sql}</pre>
              </div>{:else}<div class="answer-context">
                <dl>
                  <dt>Workspace</dt>
                  <dd>{app.workspace?.name}</dd>
                  <dt>Source</dt>
                  <dd>Analytics warehouse</dd>
                  <dt>Snapshot</dt>
                  <dd>{date(result.snapshotAt, true)}</dd>
                  <dt>Scope</dt>
                  <dd>Current workspace · read-only</dd>
                  <dt>Method</dt>
                  <dd>{plan.method}</dd>
                </dl>
                <h3>Referenced definitions</h3>
                {#each plan.citations as citation}{@const linked =
                    app.find(citation)}{#if linked}<button
                      onclick={() => (app.selectedId = citation)}
                    >
                      <Icon name="BookOpen" size={14} />{linked.title}<span>
                        v{linked.version}
                      </span><Status value={linked.status} compact />
                    </button>{/if}{:else}<p>
                    No approved definition linked. Review the SQL before reuse.
                  </p>{/each}
              </div>{/if}
            <footer>
              <span>
                <Icon name="Database" size={13} />{result.values.length} rows · {result.truncated
                  ? 'Row limit reached'
                  : 'Complete result'}
              </span><select
                class="select-compact"
                aria-label="Add answer to report"
                value=""
                disabled={!app.canEdit}
                onchange={(e) => {
                  void addReport(e.currentTarget.value);
                  e.currentTarget.value = '';
                }}
              >
                <option value="">Add to report…</option>{#each app.list('report') as report}<option
                    value={report.id}
                  >
                    {report.title}
                  </option>{/each}
              </select>
            </footer>
          </div>
          <p class="answer-caveat"><Icon name="InfoCircle" size={14} />{plan.caveat}</p>
          <div class="answer-feedback">
            <button
              class="icon-button"
              aria-label="Answer was helpful"
              disabled={!app.canEdit || !selected}
              onclick={() => feedback('Helpful')}
            >
              <Icon name="ThumbsUp" size={15} />
            </button><button
              class="icon-button"
              aria-label="Answer was not helpful"
              disabled={!app.canEdit || !selected}
              onclick={() => feedback('Needs correction')}
            >
              <Icon name="ThumbsDown" size={15} />
            </button><span></span><button
              class="btn subtle"
              disabled={!app.canEdit}
              onclick={() => (correction = !correction)}
            >
              <Icon name="Edit" size={13} />Propose correction
            </button>
          </div>
          {#if correction}<form
              class="correction-form"
              onsubmit={(e) => {
                e.preventDefault();
                void remember();
              }}
            >
              <label>
                <span class="field-label">Correction and supporting source</span><textarea
                  class="field"
                  rows="3"
                  bind:value={correctionText}
                  required></textarea>
              </label>
              <div>
                <span>Workspace memory · review required before reuse</span><button
                  class="btn primary"
                  disabled={!correctionText.trim()}
                >
                  Send for review
                </button>
              </div>
            </form>{/if}
        </article>
      {:else}<section class="question-start">
          <div class="section-title">
            <h2>Recent questions</h2>
            <a href="/library?kind=question">View library<Icon name="ArrowRight" size={13} /></a>
          </div>
          {#each questions.slice(0, 4) as item}<a href={href(item)}>
              <span class="recent-question-icon"><Icon name="Chat" size={17} /></span>
              <div>
                <strong>{item.title}</strong><span>
                  {app.member(item.ownerId)?.name} · {date(item.updatedAt)}
                </span>
              </div>
              <Icon name="ArrowUpRight" size={15} />
            </a>{/each}
          <div class="question-start-context">
            <Icon name="BookOpen" size={16} /><span>
              {app.list('metric').filter((m) => m.status === 'Approved').length} approved metrics
              <i>·</i>{app.list('playbook').length} investigation playbooks
            </span><a href="/knowledge">Manage context<Icon name="ChevronRight" size={12} /></a>
          </div>
        </section>{/if}
    </div>
    <div class="question-composer-wrap">
      <form
        class="question-composer"
        onsubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <label class="sr-only" for="question-prompt">Question or follow-up</label><textarea
          id="question-prompt"
          bind:value={prompt}
          rows="2"
          placeholder={result
            ? 'Ask a follow-up about this result…'
            : 'Ask about revenue, customers, active accounts, or website traffic…'}
          onkeydown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void ask();
            }
          }}></textarea>
        <footer>
          <button
            type="button"
            class="source-pill"
            onclick={() => (app.selectedId = app.list('source')[0]?.id ?? null)}
          >
            <Icon name="Database" size={13} />Analytics warehouse<Icon
              name="ChevronDown"
              size={12}
            />
          </button><span>
            {app.local ? 'Local query templates' : 'Workspace question service'}
          </span><button
            class="send-question"
            aria-label={busy ? 'Cancel question' : 'Run question'}
            type={busy ? 'button' : 'submit'}
            disabled={!busy && !prompt.trim()}
            onclick={() => {
              if (busy) controller?.abort();
            }}
          >
            <Icon name={busy ? 'Close' : 'ArrowUp'} size={18} />
          </button>
        </footer>
      </form>
      <div class="composer-note">
        {app.local
          ? 'Template matching is available locally. Connect the question service for open-ended analysis.'
          : 'Answers cite the query, source revision, and approved context.'}
      </div>
    </div>
  </div>
</div>
{#if sharing && selected}<ShareDialog item={selected} close={() => (sharing = false)} />{/if}

<style>
  .questions-workspace {
    display: grid;
    grid-template-columns: 245px minmax(0, 1fr);
    height: 100%;
    min-height: 650px;
    background: white;
  }
  .question-list {
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--line);
    background: #fdfdfe;
    min-height: 0;
  }
  .question-list > header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 17px 15px 13px;
  }
  .question-list h2 {
    font-size: 13px;
    font-weight: 550;
    display: flex;
    gap: 7px;
    align-items: center;
  }
  .question-list h2 > span {
    font-size: 12px;
    font-weight: 400;
    color: var(--muted);
  }
  .question-list > .search-field {
    width: auto;
    min-width: 0;
    margin: 0 12px 16px;
    height: 33px;
  }
  .saved-question-scroll {
    overflow: auto;
    flex: 1;
    padding: 0 8px;
  }
  .saved-question-scroll > a {
    display: flex;
    gap: 9px;
    padding: 12px 10px;
    border-radius: 6px;
    align-items: flex-start;
    margin-bottom: 4px;
    color: #637083;
  }
  .saved-question-scroll > a:hover {
    background: #f2f5f9;
  }
  .saved-question-scroll > a.active {
    background: #eef2f7;
    color: #33465f;
  }
  .saved-question-scroll > a > div {
    flex: 1;
    min-width: 0;
  }
  .saved-question-scroll strong {
    font-weight: 500;
    font-size: 12px;
    line-height: 1.6;
    display: block;
  }
  .saved-question-scroll a > div > span {
    font-size: 12px;
    color: var(--muted);
    display: block;
    margin-top: 5px;
  }
  .saved-question-scroll > a > :global(svg) {
    margin-top: 2px;
    flex: none;
  }
  .question-list > footer {
    border-top: 1px solid var(--line);
    padding: 14px 12px;
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 12px;
    color: var(--muted);
    flex-wrap: wrap;
  }
  .question-list > footer > span {
    margin-left: 20px;
    font-size: 12px;
  }
  .question-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }
  .question-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid var(--line);
    min-height: 68px;
    padding: 14px 22px;
    gap: 10px;
  }
  .question-heading > div:first-child {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
  }
  .question-heading h1 {
    font-size: 15px;
    font-weight: 500;
    max-width: 380px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .question-content {
    flex: 1;
    overflow: auto;
    padding: 24px 30px;
    min-height: 0;
    scrollbar-gutter: stable;
  }
  .question-start {
    max-width: 900px;
    margin: 3px auto 0;
  }
  .question-start > .section-title {
    margin-bottom: 16px;
  }
  .question-start > a {
    display: flex;
    gap: 12px;
    align-items: center;
    border-bottom: 1px solid var(--line);
    padding: 19px 3px;
  }
  .recent-question-icon {
    width: 33px;
    height: 33px;
    display: grid;
    place-content: center;
    border: 1px solid #e3e8ef;
    border-radius: 7px;
    background: #f7f9fc;
    color: #626f82;
  }
  .question-start > a > div {
    flex: 1;
    min-width: 0;
  }
  .question-start strong {
    display: block;
    font-size: 13px;
    font-weight: 500;
  }
  .question-start a > div > span {
    font-size: 12px;
    color: var(--muted);
    display: block;
    margin-top: 5px;
  }
  .question-start > a > :global(svg) {
    color: #626f82;
  }
  .question-start-context {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 12px;
    color: var(--muted);
    padding: 21px 2px;
    flex-wrap: wrap;
  }
  .question-start-context i {
    font-style: normal;
    margin-inline: 8px;
  }
  .question-start-context > a {
    display: flex;
    gap: 3px;
    align-items: center;
    margin-left: auto;
  }
  .question-start-context > span {
    font-size: 12px;
  }
  .user-question {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    align-items: flex-start;
    max-width: 1000px;
    margin: 0 auto 27px;
  }
  .user-bubble {
    background: #f1f3f7;
    border: 1px solid #e9edf3;
    padding: 11px 16px;
    font-size: 14px;
    line-height: 1.7;
    border-radius: 9px 3px 9px 9px;
    max-width: 85%;
    white-space: pre-wrap;
  }
  .user-initial {
    font-size: 12px;
    color: #626f82;
    background: #eef2f8;
    display: grid;
    place-content: center;
    width: 27px;
    height: 27px;
    border: 1px solid #e0e7f0;
    border-radius: 7px;
    margin-top: 4px;
    flex: none;
  }
  .answer {
    max-width: 1000px;
    margin: auto;
  }
  .answer-method {
    display: flex;
    gap: 8px;
    align-items: center;
    color: var(--muted);
    font-size: 12px;
  }
  .answer-method > span:last-child {
    margin-left: auto;
    font-size: 12px;
  }
  .assistant-mark {
    color: var(--bf-signal-red);
    display: grid;
    place-content: center;
    width: 23px;
    height: 23px;
    border: 1px solid #f1dadd;
    border-radius: 6px;
    background: #fff7f8;
  }
  .answer-summary {
    font-size: 14px;
    line-height: 1.8;
    margin: 16px 0 20px;
  }
  .answer-card {
    border: 1px solid #dfe5ed;
    border-radius: 9px;
    overflow: hidden;
    box-shadow: var(--panel-shadow);
  }
  .answer-card > header {
    padding: 15px 18px 5px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .answer-card h2 {
    font-size: 14px;
    font-weight: 500;
    line-height: 1.6;
    max-width: 65%;
  }
  .answer-card > header > div {
    display: flex;
    gap: 5px;
    align-items: center;
  }
  .chart-select {
    border: 0;
    background: white;
    color: var(--muted);
    font-size: 12px;
    padding: 5px;
  }
  .answer-tabs {
    margin: 0;
    padding: 0 18px;
    gap: 23px;
    min-height: 44px;
  }
  .answer-tabs > button {
    font-size: 12px;
    padding-top: 10px;
  }
  .answer-chart {
    height: 300px;
    padding: 6px;
  }
  .answer-data {
    max-height: 430px;
    overflow: auto;
  }
  .answer-card > footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 17px;
    border-top: 1px solid var(--line);
    background: #fcfdfe;
  }
  .answer-card > footer > span {
    display: flex;
    gap: 6px;
    align-items: center;
    color: var(--muted);
    font-size: 12px;
  }
  .answer-card > footer select {
    height: 30px;
    font-size: 12px;
  }
  .answer-sql {
    padding: 17px;
  }
  .answer-sql > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 12px;
    color: var(--muted);
  }
  .answer-sql pre {
    padding: 17px 0 0;
    margin: 0;
    font-size: 12px;
    line-height: 1.9;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .answer-context {
    padding: 20px;
  }
  .answer-context dl {
    display: grid;
    grid-template-columns: 100px 1fr;
    gap: 13px;
    font-size: 12px;
    margin: 0;
  }
  .answer-context dt {
    color: var(--muted);
  }
  .answer-context dd {
    margin: 0;
  }
  .answer-context h3 {
    font-size: 13px;
    margin: 22px 0 10px;
  }
  .answer-context > button {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    text-align: left;
    font-size: 12px;
    padding: 9px 0;
  }
  .answer-context > button > span {
    color: var(--muted);
    font-size: 12px;
  }
  .answer-context p {
    font-size: 12px;
    color: var(--muted);
  }
  .answer-caveat {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    font-size: 12px;
    line-height: 1.8;
    color: var(--muted);
    margin-top: 17px;
  }
  .answer-caveat > :global(svg) {
    flex: none;
    margin-top: 3px;
  }
  .answer-feedback {
    display: flex;
    gap: 5px;
    align-items: center;
    margin-top: 10px;
  }
  .answer-feedback > span {
    flex: 1;
  }
  .correction-form {
    border: 1px solid var(--line);
    background: #fafbfd;
    padding: 17px;
    border-radius: 8px;
    margin-top: 15px;
  }
  .correction-form > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 12px;
    font-size: 12px;
    color: var(--muted);
  }
  .question-composer-wrap {
    padding: 16px 30px 12px;
    background: linear-gradient(0deg, #fff 85%, #ffffff00);
    flex: none;
  }
  .question-composer {
    max-width: 1000px;
    margin: auto;
    border: 1px solid #d8dee7;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 2px 6px #1b274508;
  }
  .question-composer:focus-within {
    border-color: #626f82;
    box-shadow: 0 0 0 3px #22344c04;
  }
  .question-composer textarea {
    width: 100%;
    resize: none;
    border: 0;
    outline: 0;
    background: none;
    padding: 15px 17px 5px;
    font-size: 13px;
    line-height: 1.8;
    min-height: 73px;
    max-height: 160px;
  }
  .question-composer textarea::placeholder {
    color: #626f82;
  }
  .question-composer footer {
    display: flex;
    gap: 9px;
    align-items: center;
    padding: 6px 10px 10px;
  }
  .source-pill {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 12px;
    color: #58677c;
    padding: 5px 7px;
    background: #f3f6fa;
    border: 1px solid #e7ecf3;
    border-radius: 5px;
  }
  .question-composer footer > span {
    font-size: 12px;
    color: var(--muted);
  }
  .send-question {
    display: grid;
    place-content: center;
    background: var(--bf-signal-red);
    color: white;
    border-radius: 6px;
    width: 31px;
    height: 31px;
    margin-left: auto;
  }
  .send-question:disabled {
    background: #eef1f5;
    color: #626f82;
  }
  .composer-note {
    max-width: 1000px;
    margin: 8px auto 0;
    text-align: center;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.6;
  }
  .answer-loading {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
    font-size: 12px;
    color: var(--muted);
    max-width: 1000px;
    margin: auto;
  }
  .answer-loading .btn {
    margin-left: auto;
  }
  .answer-skeleton {
    flex-basis: 100%;
    height: 240px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: linear-gradient(90deg, #fafbfd, #f3f5f8, #fafbfd);
  }
  .previous-turns {
    max-width: 1000px;
    margin: 0 auto 20px;
    font-size: 12px;
    color: var(--muted);
  }
  .previous-turns summary {
    cursor: pointer;
  }
  .previous-turns p {
    margin-top: 10px;
  }
  .error-sql {
    margin-top: 12px;
  }
  @media (max-width: 1300px) {
    .questions-workspace {
      grid-template-columns: 220px minmax(0, 1fr);
    }
    .question-heading h1 {
      max-width: 210px;
    }
    .question-heading > :first-child > :global(.status) {
      display: none;
    }
    .question-content {
      padding: 24px;
    }
    .question-composer-wrap {
      padding: 15px 24px 12px;
    }
    .question-composer footer > span {
      display: none;
    }
  }
  @media (max-width: 1100px) {
    .questions-workspace {
      grid-template-columns: 1fr;
    }
    .question-list {
      display: none;
    }
    .question-heading h1 {
      max-width: 360px;
    }
  }
  @media (max-width: 600px) {
    .question-heading {
      padding: 12px 14px;
      flex-wrap: wrap;
    }
    .question-heading h1 {
      max-width: 260px;
    }
    .question-heading > .page-actions {
      margin-left: auto;
    }
    .question-content {
      padding: 20px 14px;
    }
    .question-composer-wrap {
      padding: 12px 14px;
    }
    .question-start-context > a {
      margin-left: 0;
    }
    .answer-card > header {
      padding-inline: 13px;
      flex-wrap: wrap;
    }
    .answer-card h2 {
      max-width: 100%;
      flex: 1;
    }
    .answer-chart {
      height: 265px;
    }
    .answer-card > footer {
      flex-wrap: wrap;
      padding-inline: 12px;
    }
    .question-composer textarea {
      font-size: 13px;
    }
    .source-pill {
      font-size: 12px;
    }
    .answer-method {
      line-height: 1.7;
    }
    .answer-method > span:last-child {
      display: none;
    }
    .correction-form > div {
      flex-wrap: wrap;
    }
    .user-bubble {
      font-size: 13px;
    }
    .user-initial {
      display: none;
    }
    .user-bubble {
      max-width: 95%;
    }
    .question-start a > div > span {
      font-size: 12px;
    }
  }
</style>
