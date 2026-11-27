// 内置函数库（批 2 只注册本批用到的：PI、ROUND_HALF_EVEN；函数库只增不改，spec §3.2）。
// 批R31 增 max（多粒级取最大——GB/T 14684-2011 7.13.1.4.3「用各粒级试样中的
// 最大损失率作为判定结果」，坚固性判定面；实参 <2 由 parser validateCall arity 拒）。
// 批R33 增 avg（算术均值——shared 种子 IP-0646 GB/T 18242-2025 7.18 涂层厚度
// 三试件均值行；空参 NaN 由求值器 non-finite→null 兜，与 rules 仓同形状）。
// 引擎跨仓同构件：与 rules 仓 src/lib/calc-engine/functions.ts 镜像同步。
export const ENGINE_FUNCTIONS: Record<string, (args: number[]) => number> = {
  PI: () => Math.PI,
  ROUND_HALF_EVEN: (args) => roundHalfEven(args[0]!, args[1]!),
  max: (args) => Math.max(...args),
  avg: (args) => args.reduce((a, b) => a + b, 0) / args.length,
};

/**
 * GB/T 8170 四舍六入五成双（批 2 断言基准，spec §9-1 人裁）。
 * 缩放整数 + tie 检测 epsilon 1e-9（兜 2.675*100=267.4999… 类浮点噪声；
 * 禁引 decimal.js——version-lock，spec §8）。
 */
export function roundHalfEven(x: number, digits: number): number {
  const scale = 10 ** digits;
  const scaled = x * scale;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  if (Math.abs(diff - 0.5) < 1e-9) {
    const even = floor % 2 === 0 ? floor : floor + 1;
    return even / scale;
  }
  return Math.round(scaled) / scale;
}
