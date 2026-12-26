# 建築工程實驗室管理系統 · Next.js 全棧

[English](README.md) | [简体中文](README.zh-CN.md) | 繁體中文 | [日本語](README.ja.md)

建築工程實驗室管理系統的 Next.js 全棧前端（App Router）—— 前端 UI + API routes + schema emit infra。

本倉為《Next.js 從入門到專案實戰》案例一「建築工程實驗室管理系統」（第 28-34 章，另第 41 章測試策略跨倉取材本倉）的案例倉，書稿程式碼塊掛本倉 source= 錨點（章節對映見下）。

## 快速開始

```bash
npm install            # 安装依赖（提供 pg / drizzle / orval / next）
npm run gen:shared     # shared emit:openapi + 本仓 orval → src/api/endpoints/
npm test               # 全量测试（无 Key / 无 Docker / 无网可跑）
npm run dev            # 本地开发
npm run build          # 生产构建
```

## 功能特性

- **前端**：AppShell + SidebarNav（選單來自 saas）+ M01 合同管理頁面；orval(axios) 調後端
- **後端**：`src/app/api/auth/*` M00 auth 路由 + `/api/contracts/*` 業務路由（msw fixtures 驅動）
- **infra 副作用**：`scripts/emit-schema.mjs` 等 emit 鏈 + `generated/`（gitignored）
- SSO 對接 SaaS 多租戶多應用身份平臺（SAAS_IDP_URL / SAAS_UI_BASE_URL 拆分）

## 技術棧

| 技術 | 版本 |
| :--- | :--- |
| Next.js | ^15.1.0 |
| React | ^19.0.0 |
| @tanstack/react-query | ^5.101.4 |
| Drizzle ORM | ^0.36.4 |
| postgres / pg | ^3.4.9 / ^8.23.0 |
| jose | ^5.10.0 |
| orval（axios client） | ^7.21.0 |
| TypeScript | ^5.7.0 |
| Vitest | ^4.0.0 |

> 依賴版本與 `version-lock.json` 的 `version_lock` 一致，不引入 lock 外的庫。

## 配套書籍及章節對映

> 同一案例倉後續接入其他書籍時，在此節下新增書籍小節。

### 書一《Next.js 從入門到專案實戰》

- 書稿定位：案例一「建築工程實驗室管理系統」，第 28-34 章正文程式碼塊掛本倉 source= 錨點；第 41 章「測試策略」跨倉取材本倉 vitest 體系；第 42 章為概念收官章（無摘碼）
- 書稿繫結 tag：`v0.3.86-20260926`（指向 xr-know-004 fn 源錨點提交 e10c075，src/ 與當前 HEAD 一致；正文 source= 錨點檔案均在該 tag 內）

| 章 | 書稿章節 | 主要取材 |
| :--- | :--- | :--- |
| 28 | 案例立項：建築工程實驗室管理系統的工程骨架 | app-shell / sidebar-nav、api/auth/menus、orval.config、src/db |
| 29 | SSO 登入：OAuth 授權碼流與會話管理 | api/auth/sso/{authorize,callback}、login、auth-context、api 客戶端 |
| 30 | 合同管理：第一個業務閉環 | src/api/contracts.ts、api/contracts/route.ts |
| 31 | 接樣登記：表單校驗與三態過濾器 | features/receipts、api/receipts、flow-pipeline |
| 32 | 任務分配：流程狀態機的起點 | features/task-assignment、flow-stages、state/flowStore |
| 33 | 資料錄入：動態表單與檢測記錄 | features/data-entry、api/test-records |
| 34 | 報告六階段管線與彙總儀表盤 | features/reports、features/summary |
| 41 | 測試策略（跨倉部分） | vitest.config、tests/fn*、tests/api/* |

### 書二《Claude Code 從入門到專案實踐》（卷三）

- 書稿定位：xr-know-002，第 27、28、29、30、31、32、33 章正文程式碼塊掛本倉 `source=` 錨點
- 配套版本：`v0.3.86-20260926`（registry 凍結 tag，程式碼以此為準）

| 章 | 章題 | 對應原始檔 |
| :--- | :--- | :--- |
| 27 | 需求規約與專案初始化 | `src/components/app/app-shell.tsx` + `src/components/app/tenant-switcher.tsx` + `src/components/app/sidebar-nav.tsx` |
| 28 | 架構決策與生成約束 | `src/api/legacy-client.ts` + `src/app/api/test-records/route.ts` |
| 29 | 領域建模與資料庫接入 | `src/features/inspection-capability/InspectionCapabilityFormModal.tsx` |
| 30 | 任務拆解與核心編碼 | `src/features/flow-pipeline/flow-stages.ts` + `src/features/reports/ReportReviewPage.tsx` + `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/reports/ReportApprovePage.tsx` + `src/features/reports/ReportIssuePage.tsx` + `src/features/reports/ReportArchivePage.tsx` |
| 31 | 測試驅動與缺陷自動修復 | `src/features/receipts/ReceiptList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/features/reports/ReportReviewPage.tsx` + `src/app/(console)/contracts/page.tsx` |
| 32 | 版本控制與提交管理 | `src/features/summary/SummaryPage.tsx` |
| 33 | 本地構建與交付覆盤 | `src/features/receipts/ReceiptDetailPage.tsx` |

### 書三《Codex 從入門到專案實踐》

- 書稿定位：xr-know-003，第 28、29、30、31、32、33、34 章正文程式碼塊掛本倉 `source=` 錨點
- 配套版本：`v0.3.86-20260926`（registry 凍結 tag，程式碼以此為準）

| 章 | 章題 | 對應原始檔 |
| :--- | :--- | :--- |
| 28 | 產品定位與首版範圍 | `src/app/(console)/layout.tsx` + `src/app/api/auth/menus/route.ts` |
| 29 | 功能藍圖與優先順序 | — |
| 30 | 資料骨架與核心模型 | `src/features/inspection-capability/CalculationMethodList.tsx` + `src/features/inspection-capability/TechnicalRequirementList.tsx` |
| 31 | 基礎資料先行 | `src/features/dicts/CategoryDictList.tsx` |
| 32 | 檢測能力從無到有 | `src/features/inspection-capability/InspectionCapabilityPage.tsx` |
| 33 | 第一次端到端走通 | `src/features/data-entry/DataEntryPage.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowStore.ts` + `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/receipts/ReceiptDetailPage.tsx` |
| 34 | 上線驗收與產品覆盤 | `src/features/inspection-capability/ParamInterfaceList.tsx` + `src/features/inspection-capability/ParamInterfacePreviewModal.tsx` |

### 書四《Pi 從入門到專案實踐》

- 書稿定位：xr-know-017，第 28、29、30、31、32、33、34、35、36 章正文程式碼塊掛本倉 `source=` 錨點
- 配套版本：`v0.3.87-20261004`（registry 凍結 tag，程式碼以此為準）

| 章 | 章題 | 對應原始檔 |
| :--- | :--- | :--- |
| 28 | 七倉家族中的 lab 倉定位 | — |
| 29 | schema 變更鏈 | `src/features/data-entry/SampleExtFieldsModal.tsx` |
| 30 | 預約模組 | `src/features/receipts/ReceiptList.tsx` |
| 31 | 資源管理與聯動 | `src/features/dicts/CategoryDictList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` |
| 32 | 跨倉協同 | `src/api/legacy-client.ts` |
| 33 | 複雜缺陷攻堅 | `src/app/api/test-records/route.ts` + `src/features/data-entry/DataEntryPage.tsx` |
| 34 | 慢查詢定位最佳化 | `src/features/summary/SummaryPage.tsx` |
| 35 | 工程化沉澱 | — |
| 36 | 雙倉覆盤與工作流 | — |

### 書五《OpenCode 從入門到專案實踐》（卷四）

- 書稿定位：xr-know-018，第 25、26、27、28、29、30、31、32、33 章正文程式碼塊掛本倉 `source=` 錨點
- 配套版本：`v0.3.86-20260926`（registry 凍結 tag，程式碼以此為準）

| 章 | 章題 | 對應原始檔 |
| :--- | :--- | :--- |
| 25 | 專案一啟動 | `src/app/api/auth/menus/route.ts` + `src/components/app/sidebar-nav.tsx` |
| 26 | 腳手架與資料模型落地 | `src/features/inspection-capability/InspectionCapabilityFormModal.tsx` |
| 27 | 核心業務模組（一） | `src/app/(console)/contracts/page.tsx` + `src/api/legacy-client.ts` |
| 28 | 核心業務模組（二） | `src/features/receipts/ReceiptList.tsx` + `src/components/app/app-shell.tsx` + `src/components/app/tenant-switcher.tsx` |
| 29 | 前端元件體系與頁面打磨 | `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/dicts/CategoryDictList.tsx` + `src/features/summary/SummaryPage.tsx` |
| 30 | 用 OpenCode 建測試防線 | `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` + `src/features/flow-pipeline/FlowStagePage.tsx` |
| 31 | 除錯實戰 | `src/app/(console)/layout.tsx` + `src/components/app/app-shell.tsx` |
| 32 | 容器化與 CI 上線 | — |
| 33 | 專案一收官 | — |
## 章級驗證工程（lab/chNN）

《Antigravity 从入门到项目实践》的章級驗證工程落在本仓 `lab/chNN/` 目錄：每章一个目錄，可按書中標註的版本对照复跑：

- `lab/ch15/` — 巡检链腳本（`patrol_chain.ps1`、`turbo_batch_demo.ps1`）与按时间戳歸檔的運行回執 `patrol-out/`（Windows PowerShell）。
- `lab/ch19/` — 回归對賬腳本（`inspect_static.py`、`run_dynamic.py`）、對賬記錄 `reconciliation-record.md` 与 `before/`、`after/` 證據快照。

## ## 快速連結

- [CLAUDE.md](CLAUDE.md) — 入口、門禁、禁止事項
- [系統架構.md](docs/ARCHITECTURE.md) — 結構 / 邊界 / 資料流 / 決策
- [功能規格.md](docs/functions/function-tree.md) — 功能名稱、描述與驗收標準
- [未來開發計劃](PLAN.md) — 待辦與迭代方向
- [更新日誌](CHANGELOG.md) — 版本變更記錄
