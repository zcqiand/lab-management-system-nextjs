import { describe, expect } from "vitest";
import { fnTest } from "../../fn";
import { MANIFEST_BY_BASENAME } from "@/data/templates/manifests";

/**
 * 模板取数源退役码守卫（2026-12-03 ④ 110 报告死源 repoint 批）。
 *
 * inject manifest 的 `param:<code>:<field>` 取数源引用的参数码若已摘码/拆码，
 * 运行时 resolveSource 走 mockField 兜底——报告静默出 mock/空值（假数据面），
 * 不崩不报错，故用静态守卫钉防回归：
 *   - IP-0023 拉伸粘结性：卷材/涂料规格轴批拆码（IP-0757 最大拉伸强度 +
 *     IP-0017 断裂伸长率复用），TR 面零行；
 *   - IP-0012 低温柔度：批R49 重复条目摘除（与 IP-0022 低温柔性同语义重复，
 *     在册码=IP-0022），字典/TR/全引用面零行。
 * repoint 定谳：110-2 密封材料 p3（拉伸粘结性 MPa 行）→ param:IP-0757；
 * 110-4 涂料 p7（低柔度 标准条件行）→ param:IP-0022。
 */
describe("模板取数源不引用已退役参数码", () => {
  fnTest(
    ["M03.F09.I03"],
    "inject manifest 不引用 IP-0023（拆码退役，正典=IP-0757）",
    () => {
      const offenders: string[] = [];
      for (const [base, manifest] of Object.entries(MANIFEST_BY_BASENAME)) {
        const cells = (manifest as { cells?: { source?: string }[] }).cells ?? [];
        for (const cell of cells) {
          if (cell.source?.startsWith("param:IP-0023")) {
            offenders.push(`${base}:${cell.source}`);
          }
        }
      }
      expect(offenders, "IP-0023 已拆码退役，取数源应 repoint 到 IP-0757").toEqual([]);
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "inject manifest 不引用 IP-0012（批R49 摘除，在册码=IP-0022）",
    () => {
      const offenders: string[] = [];
      for (const [base, manifest] of Object.entries(MANIFEST_BY_BASENAME)) {
        const cells = (manifest as { cells?: { source?: string }[] }).cells ?? [];
        for (const cell of cells) {
          if (cell.source?.startsWith("param:IP-0012")) {
            offenders.push(`${base}:${cell.source}`);
          }
        }
      }
      expect(offenders, "IP-0012 已摘除，取数源应 repoint 到 IP-0022").toEqual([]);
    },
  );
});
