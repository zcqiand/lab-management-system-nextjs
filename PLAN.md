# PLAN — 建筑工程实验室管理系统 · Next.js 全栈

> 待办与迭代方向。详细上下文见 `.state/session.json` 与 `docs/adr/`。

## 待办

- **批 2（引擎一致性校验）连带修**（2026-11-11 批1 终审 Important×2，人裁延至批 2）：
  ① generated 镜像 `src/data/generated/inspection-calculation-rule.json` 仅 15 行，
  缺 sorts 18-22 五条非 P2 行（IP-0190/0226/0227/0456/0577，自 msw 收容 2cb61b6 即缺；
  种子不变式用例 2 的 multiset 限定 P2 域故不可见）——扩 multiset 断言到全文件 + 回填
  或白名单登记；批 3a 引擎若信 generated 真源会静默丢行。
  ② 不变式测试空转绿护栏：normalize() 键漂移时 p2() 过滤成空集、三用例假绿——加
  绝对计数护栏（每镜像 p2() 行数 === 11）。连带 minors：multiset 键补 reportNameCode、
  用例 3 扩全域扫描。

## 迭代方向

- （待补）
