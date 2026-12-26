# Construction Engineering Laboratory Management System · Next.js Full Stack

English | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md)

The Next.js full-stack frontend (App Router) of the construction engineering laboratory management system — frontend UI + API routes + schema emit infra.

This repository is the companion repo for Case 1 of the book *Next.js: From Basics to Real-World Projects*, "Construction Engineering Laboratory Management System" (Chapters 28-34; Chapter 41 "Testing Strategy" also draws cross-repo material from this repo). The book's code blocks are anchored to this repo with `source=` anchors (chapter mapping below).

## Quick Start

```bash
npm install            # 安装依赖（提供 pg / drizzle / orval / next）
npm run gen:shared     # shared emit:openapi + 本仓 orval → src/api/endpoints/
npm test               # 全量测试（无 Key / 无 Docker / 无网可跑）
npm run dev            # 本地开发
npm run build          # 生产构建
```

## Features

- **Frontend**: AppShell + SidebarNav (menus from the SaaS) + M01 contract management pages; calls the backend via orval (axios)
- **Backend**: `src/app/api/auth/*` M00 auth routes + `/api/contracts/*` business routes (driven by msw fixtures)
- **infra side effects**: emit chain such as `scripts/emit-schema.mjs` + `generated/` (gitignored)
- SSO integration with the SaaS multi-tenant multi-app identity platform (SAAS_IDP_URL / SAAS_UI_BASE_URL split)

## Tech Stack

| Technology | Version |
| :--- | :--- |
| Next.js | ^15.1.0 |
| React | ^19.0.0 |
| @tanstack/react-query | ^5.101.4 |
| Drizzle ORM | ^0.36.4 |
| postgres / pg | ^3.4.9 / ^8.23.0 |
| jose | ^5.10.0 |
| orval (axios client) | ^7.21.0 |
| TypeScript | ^5.7.0 |
| Vitest | ^4.0.0 |

> Dependency versions match the `version_lock` in `version-lock.json`; do not introduce libraries outside the lock.

## Companion Books and Chapter Mapping

> When the same case repo is later connected to other books, add a book subsection under this section.

### Book 1: *Next.js: From Basics to Real-World Projects*

- Book positioning: Case 1, "Construction Engineering Laboratory Management System"; code blocks in Chapters 28-34 are anchored to this repo with `source=` anchors; Chapter 41 "Testing Strategy" draws cross-repo material from this repo's vitest setup; Chapter 42 is the conceptual wrap-up chapter (no code excerpts)
- Book binding tag: `v0.3.86-20260926` (points to xr-know-004 fn source anchor commit e10c075; src/ is identical to the current HEAD; all source= anchor files cited in the book are within that tag)

| Chapter | Book Chapter | Main Material Drawn |
| :--- | :--- | :--- |
| 28 | Case kickoff: the engineering skeleton of the construction engineering laboratory management system | app-shell / sidebar-nav, api/auth/menus, orval.config, src/db |
| 29 | SSO login: OAuth authorization code flow and session management | api/auth/sso/{authorize,callback}, login, auth-context, API client |
| 30 | Contract management: the first business closed loop | src/api/contracts.ts, api/contracts/route.ts |
| 31 | Sample intake registration: form validation and three-state filters | features/receipts, api/receipts, flow-pipeline |
| 32 | Task assignment: the starting point of the workflow state machine | features/task-assignment, flow-stages, state/flowStore |
| 33 | Data entry: dynamic forms and test records | features/data-entry, api/test-records |
| 34 | The report six-stage pipeline and summary dashboard | features/reports, features/summary |
| 41 | Testing strategy (cross-repo portion) | vitest.config, tests/fn*, tests/api/* |

### Book 2: *Claude Code: From Basics to Real-World Projects* (Volume 3)

- Book positioning: xr-know-002; code blocks in Chapters 27, 28, 29, 30, 31, 32, and 33 are anchored to this repo with `source=` anchors
- Companion version: `v0.3.86-20260926` (registry frozen tag; code follows this tag)

| Chapter | Chapter Title | Source Files |
| :--- | :--- | :--- |
| 27 | Requirements specification and project initialization | `src/components/app/app-shell.tsx` + `src/components/app/tenant-switcher.tsx` + `src/components/app/sidebar-nav.tsx` |
| 28 | Architecture decisions and generation constraints | `src/api/legacy-client.ts` + `src/app/api/test-records/route.ts` |
| 29 | Domain modeling and database integration | `src/features/inspection-capability/InspectionCapabilityFormModal.tsx` |
| 30 | Task breakdown and core coding | `src/features/flow-pipeline/flow-stages.ts` + `src/features/reports/ReportReviewPage.tsx` + `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/reports/ReportApprovePage.tsx` + `src/features/reports/ReportIssuePage.tsx` + `src/features/reports/ReportArchivePage.tsx` |
| 31 | Test-driven development and automated defect fixing | `src/features/receipts/ReceiptList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/features/reports/ReportReviewPage.tsx` + `src/app/(console)/contracts/page.tsx` |
| 32 | Version control and commit management | `src/features/summary/SummaryPage.tsx` |
| 33 | Local build and delivery retrospective | `src/features/receipts/ReceiptDetailPage.tsx` |

### Book 3: *Codex: From Basics to Real-World Projects*

- Book positioning: xr-know-003; code blocks in Chapters 28, 29, 30, 31, 32, 33, and 34 are anchored to this repo with `source=` anchors
- Companion version: `v0.3.86-20260926` (registry frozen tag; code follows this tag)

| Chapter | Chapter Title | Source Files |
| :--- | :--- | :--- |
| 28 | Product positioning and first-release scope | `src/app/(console)/layout.tsx` + `src/app/api/auth/menus/route.ts` |
| 29 | Feature blueprint and priorities | — |
| 30 | Data skeleton and core models | `src/features/inspection-capability/CalculationMethodList.tsx` + `src/features/inspection-capability/TechnicalRequirementList.tsx` |
| 31 | Foundational data first | `src/features/dicts/CategoryDictList.tsx` |
| 32 | Building inspection capability from zero | `src/features/inspection-capability/InspectionCapabilityPage.tsx` |
| 33 | The first end-to-end run | `src/features/data-entry/DataEntryPage.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowStore.ts` + `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/receipts/ReceiptDetailPage.tsx` |
| 34 | Launch acceptance and product retrospective | `src/features/inspection-capability/ParamInterfaceList.tsx` + `src/features/inspection-capability/ParamInterfacePreviewModal.tsx` |

### Book 4: *Pi: From Basics to Real-World Projects*

- Book positioning: xr-know-017; code blocks in Chapters 28, 29, 30, 31, 32, 33, 34, 35, and 36 are anchored to this repo with `source=` anchors
- Companion version: `v0.3.87-20261004` (registry frozen tag; code follows this tag)

| Chapter | Chapter Title | Source Files |
| :--- | :--- | :--- |
| 28 | The lab repo's place in the seven-repo family | — |
| 29 | The schema change chain | `src/features/data-entry/SampleExtFieldsModal.tsx` |
| 30 | Appointment module | `src/features/receipts/ReceiptList.tsx` |
| 31 | Resource management and linkage | `src/features/dicts/CategoryDictList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` |
| 32 | Cross-repo collaboration | `src/api/legacy-client.ts` |
| 33 | Tackling complex defects | `src/app/api/test-records/route.ts` + `src/features/data-entry/DataEntryPage.tsx` |
| 34 | Slow query diagnosis and optimization | `src/features/summary/SummaryPage.tsx` |
| 35 | Engineering practices consolidated | — |
| 36 | Two-repo retrospective and workflow | — |

### Book 5: *OpenCode: From Basics to Real-World Projects* (Volume 4)

- Book positioning: xr-know-018; code blocks in Chapters 25, 26, 27, 28, 29, 30, 31, 32, and 33 are anchored to this repo with `source=` anchors
- Companion version: `v0.3.86-20260926` (registry frozen tag; code follows this tag)

| Chapter | Chapter Title | Source Files |
| :--- | :--- | :--- |
| 25 | Project 1 kicks off | `src/app/api/auth/menus/route.ts` + `src/components/app/sidebar-nav.tsx` |
| 26 | Scaffolding and data model landing | `src/features/inspection-capability/InspectionCapabilityFormModal.tsx` |
| 27 | Core business modules (Part 1) | `src/app/(console)/contracts/page.tsx` + `src/api/legacy-client.ts` |
| 28 | Core business modules (Part 2) | `src/features/receipts/ReceiptList.tsx` + `src/components/app/app-shell.tsx` + `src/components/app/tenant-switcher.tsx` |
| 29 | Frontend component system and page polish | `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/dicts/CategoryDictList.tsx` + `src/features/summary/SummaryPage.tsx` |
| 30 | Building a testing defense line with OpenCode | `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` + `src/features/flow-pipeline/FlowStagePage.tsx` |
| 31 | Debugging in practice | `src/app/(console)/layout.tsx` + `src/components/app/app-shell.tsx` |
| 32 | Containerization and CI launch | — |
| 33 | Project 1 wraps up | — |
## Chapter Labs (lab/chNN)

Chapter-level verification projects for the book 《Antigravity 从入门到项目实践》 live under `lab/chNN/` — one directory per chapter, rerunnable against the versions noted in the book:

- `lab/ch15/` — patrol-chain scripts (`patrol_chain.ps1`, `turbo_batch_demo.ps1`) plus timestamped run receipts under `patrol-out/` (Windows PowerShell).
- `lab/ch19/` — reconciliation scripts (`inspect_static.py`, `run_dynamic.py`), the reconciliation record (`reconciliation-record.md`), and `before/` + `after/` evidence snapshots.

## ## Quick Links

- [CLAUDE.md](CLAUDE.md) — Entry points, gates, and prohibited actions
- [系统架构.md](docs/ARCHITECTURE.md) — Structure / boundaries / data flow / decisions
- [功能规格.md](docs/functions/function-tree.md) — Feature names, descriptions, and acceptance criteria
- [Future Development Plan](PLAN.md) — Todos and iteration direction
- [Changelog](CHANGELOG.md) — Version change history
