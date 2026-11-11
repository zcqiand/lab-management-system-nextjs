# PLAN — 建筑工程实验室管理系统 · Next.js 全栈

> 待办与迭代方向。详细上下文见 `.state/session.json` 与 `docs/adr/`。

## 待办

（空——批 2 连带修已清偿）

## 执行裁定（2026-11-12 批 2 执行中）

- **引擎 mean 口径**（plan 拍板，批 3a 装配器人审时复核）：mean = 有效组全精度均值，
  引擎不再修约；展示/报告口径由调用侧决定（spec §3.2「中间值不修约」推论）。
- **-3^2 = -9**：一元负号作用于幂（数学惯例），`power()` 折叠负号实现。
- **super_ratio data 键 = superRatios**（既有 2026-11-10 人裁，一致性测试对照时复认）。

## 迭代方向

- **批 3a 引擎接线**（前置 = 本批全绿已达成）：DynamicFormRenderer 内按 calc 行
  （formula 非空）改派发到引擎；修 half-up → 五成双时同步更新
  `tests/lib/calc-engine/consistency.test.ts` 用例 4 的 code 断言（1.13→1.12）；
  装配器 + 消费切点形状按 spec §4.3/§10。
