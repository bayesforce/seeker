# Feature coverage and integration boundaries

Source: `companion/SEEKER_FEATURES.md`. This is a UI implementation map, not a claim that service-owned features are implemented. The raw 173 S/K decisions also live in `frontend/static/fixtures/feature-inventory.json`.

**Local** means a working browser workflow over the external fixtures. **UI + service** means the configuration/review surface exists and a backend must complete or enforce the capability. **Service** identifies operational commitments or server capabilities represented by status/configuration only. Excluded rows intentionally have no product surface.

See [adapter responsibilities](../system-design/frontend-adapters.md) for precise limits.

| ID | Capability | Surface | Delivery boundary |
| --- | --- | --- | --- |
| S001 | Try the platform before committing | Overview · navigation · collections · workspace search | Service; configuration/status only |
| S002 | Have someone help with implementation | Overview · navigation · collections · workspace search | Service; configuration/status only |
| S003 | Choose a working surface | Overview · navigation · collections · workspace search | Local |
| S004 | Find the main work areas | Overview · navigation · collections · workspace search | Local |
| S005 | Find saved work quickly | Overview · navigation · collections · workspace search | Local |
| S006 | Organize reports in folders | Overview · navigation · collections · workspace search | Local |
| S007 | Use a dedicated desktop application | — | Excluded |
| S008 | Use analytics on a phone | Overview · navigation · collections · workspace search | Local |
| S009 | Connect an existing SQL database or warehouse | Data · sources / catalog / reference imports | UI + service |
| S010 | Bring SaaS data into analytics | — | Excluded |
| S011 | Use a managed analytical warehouse | — | Excluded |
| S012 | Send synchronized data to my own warehouse | — | Excluded |
| S013 | Inspect schemas, columns, and tables | Data · sources / catalog / reference imports | Local |
| S014 | Configure transport and network access | Data · sources / catalog / reference imports | UI + service |
| S015 | Choose source sync frequency | — | Excluded |
| S016 | Pause, resume, or manually sync an ingestion connector | — | Excluded |
| S017 | Select which source tables and columns sync | — | Excluded |
| S018 | Handle historical and connected-account Stripe data | — | Excluded |
| S019 | Mask sensitive connector columns | — | Excluded |
| S020 | Use CSV or spreadsheet files as reusable sources | Data · sources / catalog / reference imports | Local |
| S021 | Attach a file just for one question | — | Excluded |
| S022 | Connect multiple systems to one business question | Data · sources / catalog / reference imports | UI + service |
| S023 | Review every named integration | — | Excluded |
| S024 | Ask a business question in natural language | Questions · evidence / corrections; Knowledge / playbooks | UI + service |
| S025 | Continue the analysis through follow-ups | Questions · evidence / corrections; Knowledge / playbooks | UI + service |
| S026 | Understand where a number came from | Questions · evidence / corrections; Knowledge / playbooks | Local |
| S027 | Get a written explanation with a chart | Questions · evidence / corrections; Knowledge / playbooks | UI + service |
| S028 | Speak instead of typing | — | Excluded |
| S029 | Stop an analysis while it is running | Questions · evidence / corrections; Knowledge / playbooks | Local |
| S030 | Rate answer quality | Questions · evidence / corrections; Knowledge / playbooks | Local |
| S031 | Keep and reuse a useful answer | Questions · evidence / corrections; Knowledge / playbooks | Local |
| S032 | Share a conversation for others to read or continue | Questions · evidence / corrections; Knowledge / playbooks | UI + service |
| S033 | Ask the AI to fix or explain SQL | Questions · evidence / corrections; Knowledge / playbooks | UI + service |
| S034 | Create a repeatable investigation method | Questions · evidence / corrections; Knowledge / playbooks | Local |
| S035 | Provide personal, team, or company terminology | Questions · evidence / corrections; Knowledge / playbooks | Local |
| S036 | Review suggested changes to shared AI guidance | Questions · evidence / corrections; Knowledge / playbooks | UI + service |
| S037 | Change database records with explicit approval | — | Excluded |
| S038 | Choose a particular AI model as an end user | — | Excluded |
| S039 | Write raw SQL | SQL editor · catalog / results / history | Local |
| S040 | Get highlighting and completion | SQL editor · catalog / results / history | UI + service |
| S041 | Browse schema beside code | SQL editor · catalog / results / history | Local |
| S042 | Preview results and inspect execution | SQL editor · catalog / results / history | Local |
| S043 | Format and rerun a query | SQL editor · catalog / results / history | Local |
| S044 | Reuse variable-driven SQL | SQL editor · catalog / results / history | UI + service |
| S045 | Inspect prior SQL versions | SQL editor · catalog / results / history | Local |
| S046 | Share reusable SQL snippets | SQL editor · catalog / results / history | Local |
| S047 | Browse source records directly | SQL editor · catalog / results / history | Local |
| S048 | Join separate database-query results | — | Excluded |
| S049 | Export or drill into a multi-source chart | — | Excluded |
| S050 | Use Python or R notebooks inside the product | — | Excluded |
| S051 | Centralize business definitions | Data · models / metrics / segments; Knowledge; inspector | Local |
| S052 | Create a model from a prompt | Data · models / metrics / segments; Knowledge; inspector | UI + service |
| S053 | Edit a model's SQL and metadata | Data · models / metrics / segments; Knowledge; inspector | Local |
| S054 | Create reusable measures | Data · models / metrics / segments; Knowledge; inspector | Local |
| S055 | Create reusable customer segments | Data · models / metrics / segments; Knowledge; inspector | Local |
| S056 | Approve a trusted model | Data · models / metrics / segments; Knowledge; inspector | UI + service |
| S057 | Review and restore model history | Data · models / metrics / segments; Knowledge; inspector | UI + service |
| S058 | Trace downstream dependencies | Data · models / metrics / segments; Knowledge; inspector | UI + service |
| S059 | Materialize expensive model SQL | — | Excluded |
| S060 | Use existing dbt metadata or models | Data · models / metrics / segments; Knowledge; inspector | UI + service |
| S061 | Add human-readable table and column context | Data · models / metrics / segments; Knowledge; inspector | UI + service |
| S062 | Keep lightweight preferences distinct from executable metrics | Data · models / metrics / segments; Knowledge; inspector | Local |
| S063 | Manage models through Git branches and pull requests | — | Excluded |
| S064 | Set metric caching behavior | Data · models / metrics / segments; Knowledge; inspector | UI + service |
| S065 | Build a single model spanning independent sources | — | Excluded |
| S066 | Generate a whole dashboard from a request | Reports · block editor / filters / activity / sharing | UI + service |
| S067 | Start from useful suggestions/templates | Reports · block editor / filters / activity / sharing | UI + service |
| S068 | Add or change one chart with AI | Reports · block editor / filters / activity / sharing | UI + service |
| S069 | Lay out widgets manually | Reports · block editor / filters / activity / sharing | Local |
| S070 | Split a report into tabs | — | Excluded |
| S071 | Change the canvas width | — | Excluded |
| S072 | Add explanatory headers and text | Reports · block editor / filters / activity / sharing | Local |
| S073 | Add global filters | Reports · block editor / filters / activity / sharing | UI + service |
| S074 | Choose filter values and defaults | Reports · block editor / filters / activity / sharing | Local |
| S075 | Use one filter across sources | — | Excluded |
| S076 | Drill into underlying records | Reports · block editor / filters / activity / sharing | UI + service |
| S077 | Refresh a dashboard | Reports · block editor / filters / activity / sharing | Local |
| S078 | See other people working | — | Excluded |
| S079 | Comment on an analysis | Reports · block editor / filters / activity / sharing | UI + service |
| S080 | Keep a draft before placing it on a dashboard | Reports · block editor / filters / activity / sharing | UI + service |
| S081 | Duplicate or recover a dashboard | Reports · block editor / filters / activity / sharing | Local |
| S082 | Version-control an entire dashboard | — | Excluded |
| S083 | Control who can view or edit a report | Reports · block editor / filters / activity / sharing | UI + service |
| S084 | Publish a report without requiring an account | — | Excluded |
| S085 | Embed a dashboard in a wiki or website | — | Excluded |
| S086 | Export chart data | Reports · block editor / filters / activity / sharing | UI + service |
| S087 | Copy a chart or its SQL | Reports · block editor / filters / activity / sharing | UI + service |
| S088 | Export a complete report as PDF | — | Excluded |
| S089 | Have a report arrive on a schedule | Reports · delivery schedules; inspector | UI + service |
| S090 | Send a CSV rather than a snapshot | — | Excluded |
| S091 | Choose what filters a scheduled report uses | Reports · delivery schedules; inspector | UI + service |
| S092 | Pause or edit a scheduled delivery | Reports · delivery schedules; inspector | UI + service |
| S093 | Receive proactive findings without asking | Monitors · Investigations · delivery configuration | UI + service |
| S094 | Steer proactive analysis toward important topics | Monitors · Investigations · delivery configuration | UI + service |
| S095 | Investigate a finding | Monitors · Investigations · delivery configuration | UI + service |
| S096 | Schedule an AI-written analysis | Monitors · Investigations · delivery configuration | UI + service |
| S097 | Act when a SQL result changes | Monitors · Investigations · delivery configuration | UI + service |
| S098 | Define an alert in ordinary language | Monitors · Investigations · delivery configuration | UI + service |
| S099 | Use thresholds and multiple conditions | Monitors · Investigations · delivery configuration | UI + service |
| S100 | Route alerts by severity or escalation | Monitors · Investigations · delivery configuration | UI + service |
| S101 | Snooze or mute monitoring | Monitors · Investigations · delivery configuration | Local |
| S102 | Deliver to Slack or email | Monitors · Investigations · delivery configuration | UI + service |
| S103 | Send events to webhooks | Monitors · Investigations · delivery configuration | UI + service |
| S104 | Page an incident-response system | — | Excluded |
| S105 | Review runs and acknowledgment history | Monitors · Investigations · delivery configuration | UI + service |
| S106 | Understand whose access a background task uses | Monitors · Investigations · delivery configuration | UI + service |
| S107 | Restrict who can read a proactive finding | Monitors · Investigations · delivery configuration | UI + service |
| S108 | Ask questions inside Slack | — | Excluded |
| S109 | Continue a Slack conversation on the web | — | Excluded |
| S110 | Connect external AI assistants to my analytics | — | Excluded |
| S111 | Let the in-product agent call external tools | — | Excluded |
| S112 | Build with a public API | Workspace switcher · HTTP adapter · Settings / Security | UI + service |
| S113 | Use official programming SDKs | — | Excluded |
| S114 | Embed an interactive workspace, not just a report | — | Excluded |
| S115 | Serve only a customer's own data | Workspace switcher · HTTP adapter · Settings / Security | UI + service |
| S116 | Customize embedding appearance | — | Excluded |
| S117 | Use OAuth for embedded access | — | Excluded |
| S118 | Automate CRM follow-up from an anomaly | — | Excluded |
| S119 | Invite people and assign organization roles | Settings · membership / policies / security / audit | UI + service |
| S120 | Manage teams or groups | Settings · membership / policies / security / audit | UI + service |
| S121 | Restrict data-source access | Settings · membership / policies / security / audit | UI + service |
| S122 | Restrict rows per person or tenant | Settings · membership / policies / security / audit | UI + service |
| S123 | Hide irrelevant schema from AI suggestions | Settings · membership / policies / security / audit | UI + service |
| S124 | Authenticate through SSO | Settings · membership / policies / security / audit | Service; configuration/status only |
| S125 | Provision and deprovision through SCIM | — | Excluded |
| S126 | Audit sign-ins and security changes | Settings · membership / policies / security / audit | UI + service |
| S127 | Audit AI queries, exports, and actions | Settings · membership / policies / security / audit | UI + service |
| S128 | Restrict access by IP | — | Excluded |
| S129 | Review encryption/compliance claims | Settings · membership / policies / security / audit | Service; configuration/status only |
| S130 | Keep AI actions subject to approval | Settings · membership / policies / security / audit | UI + service |
| S131 | Run on vendor-managed infrastructure | Settings · usage / budgets / health; Data / catalog | Service; configuration/status only |
| S132 | Self-host in my own infrastructure | — | Excluded |
| S133 | Control the region or restricted-network deployment | — | Excluded |
| S134 | Track usage and limit AI spending | Settings · usage / budgets / health; Data / catalog | UI + service |
| S135 | Understand what is plan-gated | Settings · usage / budgets / health; Data / catalog | UI + service |
| S136 | Get tailored implementation/service guarantees | Settings · usage / budgets / health; Data / catalog | Service; configuration/status only |
| S137 | Run automations with no AI budget remaining | Settings · usage / budgets / health; Data / catalog | UI + service |
| S138 | Use purpose-built native forecasting algorithms | — | Excluded |
| S139 | Refresh schema without recreating a source | Settings · usage / budgets / health; Data / catalog | UI + service |
| S140 | Use Google Sheets with source-specific setup | — | Excluded |
| S141 | Tune a slow Postgres chart with query hints | — | Excluded |
| S142 | Browse large tables progressively | Data · record browser; SQL editor | UI + service |
| S143 | Search/filter/rearrange raw table columns | Data · record browser; SQL editor | Local |
| S144 | Use stale-while-refreshing chart caching | — | Excluded |
| S145 | Set a fiscal year for reporting | Settings / calendar; metric editor | UI + service |
| S146 | Set an individual display language | — | Excluded |
| S147 | Enforce public filter values server-side | — | Excluded |
| S148 | Show/hide a filter on a public dashboard | — | Excluded |
| S149 | Use full-screen chart viewing | — | Excluded |
| S150 | Manage approval-required tools during unattended runs | — | Excluded |
| S151 | Manage a native per-dashboard chart limit | Settings / execution; report validation | UI + service |
| S152 | Create tenant-specific embedded analytics at scale | — | Excluded |
| S153 | Use downloadable response data with expiration | CSV export controls; backend download service | Service; configuration/status only |
| S154 | Build a question visually, step by step | — | Excluded |
| S155 | Generate and rank many exploratory charts in one investigation | — | Excluded |
| S156 | Maintain a shared business glossary | Knowledge · Library | UI + service |
| S157 | Curate a Library of trusted analytical starting points | Knowledge · Library | Local |
| S158 | Write transformed output back as a database table | — | Excluded |
| S159 | Run managed Python data transformations | — | Excluded |
| S160 | Schedule dependent transformation jobs | — | Excluded |
| S161 | Develop analytics on isolated Git-backed worktrees | — | Excluded |
| S162 | Put database-write forms and actions on analytics screens | — | Excluded |
| S163 | Edit source rows in an administrative table grid | — | Excluded |
| S164 | Build custom multi-page data applications | — | Excluded |
| S165 | Restore a previous saved dashboard revision | Report inspector / revision restore | UI + service |
| K001 | Business-document ingestion | Knowledge · review / source provenance / scope / history | UI + service |
| K002 | Managed knowledge catalog | Knowledge · review / source provenance / scope / history | UI + service |
| K003 | Scoped, editable retained memory | Knowledge · review / source provenance / scope / history | UI + service |
| K004 | Temporal business knowledge | Knowledge · review / source provenance / scope / history | UI + service |
| K005 | Knowledge review and validation | Knowledge · review / source provenance / scope / history | UI + service |
| K006 | Context selection and citations | Knowledge · review / source provenance / scope / history | UI + service |
| K007 | Refresh, access changes, and deletion | Knowledge · review / source provenance / scope / history | UI + service |
| K008 | Permissioned, bounded knowledge use | Knowledge · review / source provenance / scope / history | UI + service |

## Supported visual components

| Component | Implementation |
| --- | --- |
| Line / multi-series | SQL result chart; missing values remain gaps; legend toggles retain series colors |
| Vertical bar | Grouped numeric series with labeled axes and values on focus |
| Horizontal bar / ranking | Category ranking with numeric values |
| Funnel | Counts and percent of the initial eligible stage; cohort caveat retained |
| KPI | Numeric result with explicit unit / method note |
| Table | Sortable, searchable, paginated result rows |
| Single record | Labeled field/value view of the first returned record |
| Text | Report notes and caveats |
| Section heading | Report sections without report tabs |
| Multi-series | Shared axes, legend toggles, keyboard inspection |
| Cohort retention | Fixed denominator, cohort size, and explicit immature/null windows |
| Waterfall | Cumulative additive steps with total anchors and connector lines |
| Chart controls | Supported type, category, value columns, USD format, report placement |

Donut/pie, native forecasts, scatter/bubble, maps, and unsupported display families are not exposed.
