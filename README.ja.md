# 建設エンジニアリング実験室管理システム · Next.js フルスタック

[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | 日本語

建設エンジニアリング実験室管理システムの Next.js フルスタックフロントエンド（App Router）—— フロントエンド UI + API routes + schema emit infra。

本リポジトリは『Next.js 基礎から実プロジェクトまで』ケース 1「建設エンジニアリング実験室管理システム」（第 28-34 章、第 41 章「テスト戦略」も本リポジトリからクロスリポジトリで取材）のケースリポジトリであり、書籍コードブロックは本リポジトリの `source=` アンカーに紐づいています（章マッピングは下記）。

## クイックスタート

```bash
npm install            # 安装依赖（提供 pg / drizzle / orval / next）
npm run gen:shared     # shared emit:openapi + 本仓 orval → src/api/endpoints/
npm test               # 全量测试（无 Key / 无 Docker / 无网可跑）
npm run dev            # 本地开发
npm run build          # 生产构建
```

## 機能特性

- **フロントエンド**：AppShell + SidebarNav（メニューは saas 由来）+ M01 契約管理ページ。orval(axios) でバックエンドを呼び出し
- **バックエンド**：`src/app/api/auth/*` M00 auth ルート + `/api/contracts/*` 業務ルート（msw fixtures 駆動）
- **infra の副作用**：`scripts/emit-schema.mjs` など emit チェーン + `generated/`（gitignored）
- SaaS マルチテナント・マルチアプリ認証プラットフォームとの SSO 連携（SAAS_IDP_URL / SAAS_UI_BASE_URL を分離）

## 技術スタック

| 技術 | バージョン |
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

> 依存パッケージのバージョンは `version-lock.json` の `version_lock` と一致させており、lock 外のライブラリは導入しません。

## 関連書籍と章マッピング

> 同一ケースリポジトリに他の書籍が後から紐づく場合は、この節の下に書籍小節を追加します。

### 書籍 1『Next.js 基礎から実プロジェクトまで』

- 書籍での位置づけ：ケース 1「建設エンジニアリング実験室管理システム」。第 28-34 章の本文コードブロックは本リポジトリの `source=` アンカーに紐づく。第 41 章「テスト戦略」は本リポジトリの vitest 体系をクロスリポジトリで取材。第 42 章は概念の総まとめ章（コード抽出なし）
- 書籍バインド tag：`v0.3.86-20260926`（xr-know-004 fn ソースアンカー commit e10c075 を指す。src/ は現在の HEAD と同一。本文の source= アンカー引用ファイルはすべてこの tag 内にある）

| 章 | 書籍の章 | 主な取材箇所 |
| :--- | :--- | :--- |
| 28 | ケース立ち上げ：建設エンジニアリング実験室管理システムのエンジニアリング骨格 | app-shell / sidebar-nav、api/auth/menus、orval.config、src/db |
| 29 | SSO ログイン：OAuth 認可コードフローとセッション管理 | api/auth/sso/{authorize,callback}、login、auth-context、API クライアント |
| 30 | 契約管理：最初の業務クローズドループ | src/api/contracts.ts、api/contracts/route.ts |
| 31 | 受付登録：フォームバリデーションと三状態フィルター | features/receipts、api/receipts、flow-pipeline |
| 32 | タスク割り当て：フロー状態機構の起点 | features/task-assignment、flow-stages、state/flowStore |
| 33 | データ入力：動的フォームと検査記録 | features/data-entry、api/test-records |
| 34 | レポート六段階パイプラインとサマリーダッシュボード | features/reports、features/summary |
| 41 | テスト戦略（クロスリポジトリ部分） | vitest.config、tests/fn*、tests/api/* |

### 書籍 2『Claude Code 基礎から実プロジェクトまで』（巻三）

- 書籍での位置づけ：xr-know-002。第 27、28、29、30、31、32、33 章の本文コードブロックは本リポジトリの `source=` アンカーに紐づく
- 対応バージョン：`v0.3.86-20260926`（registry 凍結 tag、コードはこれを基準とする）

| 章 | 章題 | 対応ソースファイル |
| :--- | :--- | :--- |
| 27 | 要件規約とプロジェクト初期化 | `src/components/app/app-shell.tsx` + `src/components/app/tenant-switcher.tsx` + `src/components/app/sidebar-nav.tsx` |
| 28 | アーキテクチャ決定と生成制約 | `src/api/legacy-client.ts` + `src/app/api/test-records/route.ts` |
| 29 | ドメインモデリングとデータベース接続 | `src/features/inspection-capability/InspectionCapabilityFormModal.tsx` |
| 30 | タスク分解とコア実装 | `src/features/flow-pipeline/flow-stages.ts` + `src/features/reports/ReportReviewPage.tsx` + `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/reports/ReportApprovePage.tsx` + `src/features/reports/ReportIssuePage.tsx` + `src/features/reports/ReportArchivePage.tsx` |
| 31 | テスト駆動と欠陥自動修復 | `src/features/receipts/ReceiptList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/features/reports/ReportReviewPage.tsx` + `src/app/(console)/contracts/page.tsx` |
| 32 | バージョン管理とコミット管理 | `src/features/summary/SummaryPage.tsx` |
| 33 | ローカルビルドと納品振り返り | `src/features/receipts/ReceiptDetailPage.tsx` |

### 書籍 3『Codex 基礎から実プロジェクトまで』

- 書籍での位置づけ：xr-know-003。第 28、29、30、31、32、33、34 章の本文コードブロックは本リポジトリの `source=` アンカーに紐づく
- 対応バージョン：`v0.3.86-20260926`（registry 凍結 tag、コードはこれを基準とする）

| 章 | 章題 | 対応ソースファイル |
| :--- | :--- | :--- |
| 28 | プロダクト位置づけと初版スコープ | `src/app/(console)/layout.tsx` + `src/app/api/auth/menus/route.ts` |
| 29 | 機能ブループリントと優先順位 | — |
| 30 | データ骨格とコアモデル | `src/features/inspection-capability/CalculationMethodList.tsx` + `src/features/inspection-capability/TechnicalRequirementList.tsx` |
| 31 | 基礎データの先行整備 | `src/features/dicts/CategoryDictList.tsx` |
| 32 | 検査能力をゼロから構築する | `src/features/inspection-capability/InspectionCapabilityPage.tsx` |
| 33 | 初めてのエンドツーエンド通し | `src/features/data-entry/DataEntryPage.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowStore.ts` + `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/receipts/ReceiptDetailPage.tsx` |
| 34 | リリース検収とプロダクト振り返り | `src/features/inspection-capability/ParamInterfaceList.tsx` + `src/features/inspection-capability/ParamInterfacePreviewModal.tsx` |

### 書籍 4『Pi 基礎から実プロジェクトまで』

- 書籍での位置づけ：xr-know-017。第 28、29、30、31、32、33、34、35、36 章の本文コードブロックは本リポジトリの `source=` アンカーに紐づく
- 対応バージョン：`v0.3.87-20261004`（registry 凍結 tag、コードはこれを基準とする）

| 章 | 章題 | 対応ソースファイル |
| :--- | :--- | :--- |
| 28 | 七リポジトリ家族における lab リポジトリの位置づけ | — |
| 29 | schema 変更チェーン | `src/features/data-entry/SampleExtFieldsModal.tsx` |
| 30 | 予約モジュール | `src/features/receipts/ReceiptList.tsx` |
| 31 | リソース管理と連動 | `src/features/dicts/CategoryDictList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` |
| 32 | クロスリポジトリ連携 | `src/api/legacy-client.ts` |
| 33 | 複雑な欠陥の攻略 | `src/app/api/test-records/route.ts` + `src/features/data-entry/DataEntryPage.tsx` |
| 34 | スロークエリの特定と最適化 | `src/features/summary/SummaryPage.tsx` |
| 35 | エンジニアリング資産の定着 | — |
| 36 | 二リポジトリ振り返りとワークフロー | — |

### 書籍 5『OpenCode 基礎から実プロジェクトまで』（巻四）

- 書籍での位置づけ：xr-know-018。第 25、26、27、28、29、30、31、32、33 章の本文コードブロックは本リポジトリの `source=` アンカーに紐づく
- 対応バージョン：`v0.3.86-20260926`（registry 凍結 tag、コードはこれを基準とする）

| 章 | 章題 | 対応ソースファイル |
| :--- | :--- | :--- |
| 25 | プロジェクト 1 の始動 | `src/app/api/auth/menus/route.ts` + `src/components/app/sidebar-nav.tsx` |
| 26 | 雛形とデータモデルの実装 | `src/features/inspection-capability/InspectionCapabilityFormModal.tsx` |
| 27 | コア業務モジュール（一） | `src/app/(console)/contracts/page.tsx` + `src/api/legacy-client.ts` |
| 28 | コア業務モジュール（二） | `src/features/receipts/ReceiptList.tsx` + `src/components/app/app-shell.tsx` + `src/components/app/tenant-switcher.tsx` |
| 29 | フロントエンドコンポーネント体系とページ仕上げ | `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/dicts/CategoryDictList.tsx` + `src/features/summary/SummaryPage.tsx` |
| 30 | OpenCode でテスト防衛線を築く | `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` + `src/features/flow-pipeline/FlowStagePage.tsx` |
| 31 | デバッグ実戦 | `src/app/(console)/layout.tsx` + `src/components/app/app-shell.tsx` |
| 32 | コンテナ化と CI リリース | — |
| 33 | プロジェクト 1 の締めくくり | — |
## クイックリンク

- [CLAUDE.md](CLAUDE.md) — エントリポイント、ゲート、禁止事項
- [系统架构.md](docs/ARCHITECTURE.md) — 構造 / 境界 / データフロー / 意思決定
- [功能规格.md](docs/functions/function-tree.md) — 機能名・説明・受け入れ基準
- [今後の開発計画](PLAN.md) — TODO と改善の方向性
- [更新履歴](CHANGELOG.md) — バージョン変更履歴
