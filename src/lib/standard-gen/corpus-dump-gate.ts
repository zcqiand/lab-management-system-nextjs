// 批R20 Task 1：corpus-dump 等值门纯函数（零 IO 零 env）。
// 挂账转正三处：--std 子串混部（2653→26538，批R17 实锤）、dump 文件名斜杠
// 落 corpus-JG/ 子目录（批R19 实锤）、CLI 迁 .mjs→TS（本模块为真源，CLI 壳消费）。

/** 去全部空白——在册码有 spaced 真形（GB/T 13545 - 2014），等值比较先归一。 */
export function normalizeStdCode(s: string): string {
  return s.replace(/\s+/g, "");
}

/**
 * 等值分组：variants 是 Like 子串抓回的 {standard_no: 块数} 面。
 * exact = normalize 后与 std 等值的变体键（保原形，渲染分组用原形）；
 * others = 其余命中变体（混部嫌疑面，fail 消息列出）。
 */
export function exactGate(
  variants: Record<string, number>,
  std: string,
): { exact: string[]; others: string[] } {
  const target = normalizeStdCode(std);
  const exact: string[] = [];
  const others: string[] = [];
  for (const k of Object.keys(variants)) {
    if (normalizeStdCode(k) === target) exact.push(k);
    else others.push(k);
  }
  return { exact: exact.sort(), others: others.sort() };
}

/** dump 默认文件名消毒：/ 与 \ → -（corpus-JG/ 子目录事故防护）。 */
export function safeDumpName(std: string): string {
  return std.replace(/[/\\]/g, "-");
}
