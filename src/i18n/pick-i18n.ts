// pickI18n —— refdata-i18n 批①数据孪生消费端取值器（Task 5，签名 plan 钉死）。
// 返回 i18n?.[locale] ?? value ?? ""：不跨语言回退（en 缺不落 ja）；
// zh-CN 永远走基列（nameI18n 无 zh-CN 键，天然回落）；可空全兼容。
// 后续全部前端任务（Task 8/9/13 镜像波）复用此签名。
export function pickI18n(
  value: string | null | undefined,
  i18n: Record<string, string> | null | undefined,
  locale: string,
): string {
  return i18n?.[locale] ?? value ?? "";
}
