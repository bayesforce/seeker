# Seeker application design

Seeker is an application for questions, reports, investigations, monitoring, knowledge, and governed data. Navigation and copy assume an existing customer. There are no marketing headers, product promises, decorative statistics, or promotional empty states.

The visual foundation comes from the primary `bayesforce` sibling and the supplied workspace references: Instrument Sans, soft white surfaces, cool near-white navigation, signal red for selected actions, graphite text, fine borders, and restrained elevation. Navigation is 232 px on desktop; the app toolbar is 56 px. Metadata starts at 12 px, navigation at 14 px, and page headings at 23 px. Controls use compact spacing, readable contrast, visible focus, and explicit names. Charts use red, blue-gray, and neutral series; color is accompanied by labels.

## Information architecture

| Surface | Primary work |
| --- | --- |
| Overview | Computed metrics, open investigations, pinned reports, recorded monitor activity |
| Questions | Saved analytical threads, local query templates / backend question planning, follow-ups, evidence, corrections |
| Reports | Collections, draft and published reports, blocks, filters, review, sharing configuration, deliveries |
| Investigations | Observation vs baseline, hypotheses, checks, acknowledgment, assignee, recheck, handoff, disposition |
| Monitors | Typed conditions, persistence, support, recovery, cadence, recipients, critical rules, execution history |
| Library | Searchable models, metrics, segments, questions, reports, documents, and playbooks |
| Knowledge | Documents, canonical definitions, scoped memory, playbooks, dated business events, review queue |
| Data | Sources, schema and metadata, approved reference imports, record browser, models, metrics, segments |
| SQL editor | Read-only SQL, parameters, schema, query plan, history, saved questions, visualization configuration |
| Settings | Members, groups, policy drafts, AI context, execution budgets, delivery configuration, OIDC, audit, health |
| Trash | Soft-deleted items and restoration into drafts |

Workspaces provide the organization/client boundary. Collections organize work inside it. Owners, status, versions, and metadata are shared concepts; details, comments, history, and dependencies use one inspector. Administrative navigation is separate from analytical navigation, following the useful distinction in Metabase.

## Principal workflows

1. **Question → reusable work.** Run a saved question or a supported local template, inspect computed data and SQL, ask a compatible follow-up, propose a correction, save a question, or add the result to a report draft. The connected planner has a separate API boundary. Local matching is explicitly described as template matching.
2. **Report → publication.** Start empty, copy a report, or choose a template. Add metric, chart, table, record, heading, or text blocks; change widths and order; apply validated filters and store defaults. Save the draft, request review, and approve publication. Restore creates a new review revision, including the original blocks and configuration.
3. **Finding → disposition.** Read the recorded observation, baseline, source checks, and unconfirmed hypothesis. Acknowledge, assign, comment, recheck the linked metric, save a handoff and review date, then resolve or dismiss with a reason. Reopening retains previous evidence and history.
4. **Knowledge → trusted context.** Import text/Markdown or write a document, definition, memory, or playbook. Retain provenance, audience scope, effective time, recorded time, owner, and revisions. Approve or request changes; corrections enter the same queue. Material upstream changes mark linked trusted items for review. Document extraction, indexing, access propagation, and evaluation belong to the ingestion service.
5. **Source → governed query.** Save a SQL connection draft or import a bounded CSV reference. A reference must be approved before SQL registration. Browse schema, grain, types, ownership, and dependencies; filter/sort records; hide/reorder columns; open SQL. Queries and catalog caches are selected by workspace.

## Layout and responsive behavior

The overview uses four compact metrics, a large working chart alongside a queue, then reports and monitor activity. Reports use a six-column grid with thirds, halves, and full-width blocks; sections replace report tabs. Questions and SQL have a useful second rail for saved work or schema. Inspectors push content on wide displays and overlay on smaller ones.

Mobile navigation is a dismissible drawer. Metrics become two columns, report blocks stack, detail rails move below content, and tables scroll inside bounded containers. Reading, acknowledgment, comments, and record inspection remain available. SQL and report authoring retain desktop-oriented controls.

## Scope and local operation

The supported inventory contains **103 S-features, eight knowledge capabilities, and 13 supported chart/component entries**. Not every supported feature is a browser implementation: identity, source authorization, live adapters, LLM generation, ingestion, scheduled execution, signed delivery, billing, and infrastructure require services. Their configuration and review surfaces are represented without claiming a live connection.

[Feature coverage](feature-coverage.md) assigns every S/K decision to a surface and records the integration boundary. [Frontend adapters](../system-design/frontend-adapters.md) describes the typed service contracts and the behaviors that currently execute locally.

The UI omits explicitly excluded feature families: report tabs, donut/pie charts, operational database writes, anonymous public links, voice, arbitrary question attachments, native forecasts, unrestricted live federation, general SaaS/MCP tools, embedding, and spreadsheet editing.
