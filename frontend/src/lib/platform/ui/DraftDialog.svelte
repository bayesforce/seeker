<script lang="ts">
  import { tick } from 'svelte';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import type { Artifact, Kind } from '../contracts';
  const app = useApp();
  let dialog = $state<HTMLDialogElement>()!;
  let prompt = $state(''),
    name = $state(''),
    metricId = $state(''),
    templateId = $state(''),
    busy = $state(false),
    error = $state('');
  $effect(() => {
    if (app.draftKind) {
      prompt = '';
      name = '';
      metricId = app.list('metric').find((m) => m.status === 'Approved')?.id ?? '';
      templateId = app.list('report')[0]?.id ?? '';
      error = '';
      void tick().then(() => dialog.showModal());
    }
  });
  async function draft() {
    if (!app.draftKind) return;
    busy = true;
    error = '';
    try {
      const kind = app.draftKind;
      let artifact: Artifact;
      const api = import.meta.env.VITE_SEEKER_API_URL as string | undefined;
      if (api) {
        const response = await fetch(
          `${api.replace(/\/$/, '')}/workspaces/${app.workspaceId}/drafts`,
          {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ kind, name, prompt, metricId, templateId })
          }
        );
        if (!response.ok)
          throw new Error('Draft generation failed. Try again or create a manual draft.');
        artifact = await response.json();
      } else {
        artifact = app.blank(kind);
        artifact.title = name.trim();
        artifact.description = prompt.trim();
        artifact.properties = {
          draftRequest: prompt.trim(),
          draftMethod: 'Local template; analyst review required'
        };
        const metric = app.find(metricId);
        if (kind === 'report') {
          const template = app.find(templateId);
          if (!template) throw new Error('Select a report template.');
          artifact.blocks = structuredClone($state.snapshot(template.blocks));
          artifact.dependencies = [...template.dependencies];
          artifact.body = 'Drafted from ' + template.title + '. ' + prompt.trim();
        } else if (kind === 'monitor') {
          if (!metric) throw new Error('Select an approved metric.');
          artifact.monitor = {
            metricId,
            operator: /above|exceed|greater/i.test(prompt) ? 'above' : 'below',
            threshold: Number(
              prompt.match(
                /(?:above|below|exceed|less than|greater than)\s+(\d+(?:\.\d+)?)/i
              )?.[1] ?? 1000
            ),
            unit: metric.unit,
            cadence: /hour/i.test(prompt) ? 'Hourly' : /week/i.test(prompt) ? 'Weekly' : 'Daily',
            time: '09:00',
            timezone: app.workspace?.timezone ?? 'UTC',
            minSupport: 30,
            persistence: 2,
            critical: false,
            severity: 'Medium',
            recovery: 1100,
            budget: 500,
            recipients: [artifact.ownerId],
            channel: 'In-app'
          };
          artifact.sql = metric.sql;
          artifact.dependencies = [metricId];
          artifact.properties.supportSql =
            "SELECT COUNT(*) FROM public.sales_orders WHERE status = 'Completed'";
        } else {
          if (!metric) throw new Error('Select an approved metric.');
          artifact.sql = metric.sql;
          artifact.unit = metric.unit;
          artifact.grain = metric.grain;
          artifact.dependencies = [metricId];
          artifact.body = prompt.trim();
        }
      }
      app.draftKind = null;
      app.editor = { kind: artifact.kind, draft: artifact };
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Draft could not be created.';
    } finally {
      busy = false;
    }
  }
</script>

{#if app.draftKind}<dialog
    bind:this={dialog}
    oncancel={() => (app.draftKind = null)}
    class="draft-dialog"
    aria-labelledby="draft-request-title"
  >
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void draft();
      }}
    >
      <header>
        <h2 id="draft-request-title">Draft {app.draftKind} from a request</h2>
        <button
          class="icon-button"
          type="button"
          aria-label="Close draft request"
          onclick={() => (app.draftKind = null)}
        >
          <Icon name="Close" size={17} />
        </button>
      </header>
      <div class="draft-body">
        {#if error}<p class="inline-error" role="alert">{error}</p>{/if}<label>
          <span class="field-label">Name</span><input
            class="field"
            bind:value={name}
            required
            maxlength="120"
          />
        </label><label>
          <span class="field-label">Request</span><textarea
            class="field"
            rows="4"
            bind:value={prompt}
            required
            placeholder={app.draftKind === 'monitor'
              ? 'Alert when Revenue is below 45000; check weekly.'
              : 'Describe the metrics, dimensions, population, and time window.'}></textarea>
        </label>{#if app.draftKind === 'report'}<label>
            <span class="field-label">Starting template</span><select
              class="field"
              bind:value={templateId}
            >
              {#each app.list('report') as report}<option value={report.id}>
                  {report.title}
                </option>{/each}
            </select>
          </label>{:else}<label>
            <span class="field-label">Approved starting metric</span><select
              class="field"
              bind:value={metricId}
            >
              {#each app.list('metric').filter((m) => m.status === 'Approved') as metric}<option
                  value={metric.id}
                >
                  {metric.title}
                </option>{/each}
            </select>
          </label>{/if}
        <div class="info-strip">
          <Icon name="InfoCircle" size={16} />{app.local
            ? 'Local mode uses the selected template and records your request. Review the SQL, population, and conditions in the next step.'
            : 'Generated logic remains a draft until reviewed and validated.'}
        </div>
      </div>
      <footer>
        <button type="button" class="btn" onclick={() => (app.draftKind = null)}>
          Cancel
        </button><button class="btn primary" disabled={busy || !name.trim() || !prompt.trim()}>
          {busy ? 'Drafting…' : 'Review draft'}
        </button>
      </footer>
    </form>
  </dialog>{/if}

<style>
  .draft-dialog {
    width: min(570px, calc(100vw - 28px));
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 0;
    color: var(--text);
    max-height: 90dvh;
    box-shadow: 0 20px 70px #19213725;
  }
  .draft-dialog::backdrop {
    background: #17223838;
    backdrop-filter: blur(2px);
  }
  form {
    max-height: 90dvh;
    display: flex;
    flex-direction: column;
  }
  header {
    padding: 17px 22px;
    border-bottom: 1px solid var(--line);
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
  }
  header h2 {
    font-size: 17px;
  }
  .draft-body {
    padding: 22px;
    overflow: auto;
  }
  .draft-body label {
    display: block;
    margin-bottom: 18px;
  }
  .draft-body .inline-error {
    margin-bottom: 17px;
  }
  .info-strip {
    align-items: flex-start;
    line-height: 1.8;
  }
  .info-strip > :global(svg) {
    flex: none;
    margin-top: 3px;
  }
  footer {
    padding: 14px 22px;
    border-top: 1px solid var(--line);
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
