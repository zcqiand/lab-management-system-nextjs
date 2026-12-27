// i18n 核心单测（2026-12-26 六语登录试点）。
// 工程设施测试不挂功能 ID。
import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_STORAGE_KEY,
  MESSAGES,
  formatMessage,
  getLocale,
  initLocale,
  setLocale,
  t,
  withLocaleParam,
} from "@/i18n";

describe("i18n 核心（六语目录 + 持久化）", () => {
  beforeEach(() => {
    setLocale(DEFAULT_LOCALE);
    localStorage.clear();
    document.documentElement.lang = "";
  });

  it("六语目录键集合完全一致", () => {
    const baseKeys = Object.keys(MESSAGES[DEFAULT_LOCALE]).sort();
    for (const locale of LOCALES) {
      expect(Object.keys(MESSAGES[locale]).sort(), locale).toEqual(baseKeys);
    }
  });

  it("占位符集合跨语言一致", () => {
    const holders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const base = MESSAGES[DEFAULT_LOCALE] as Record<string, string>;
    for (const key of Object.keys(base)) {
      const expected = holders(base[key] ?? "");
      for (const locale of LOCALES) {
        const table = MESSAGES[locale] as Record<string, string>;
        expect(holders(table[key] ?? ""), `${locale}:${key}`).toEqual(expected);
      }
    }
  });

  it("默认 zh-CN；切到 en 后 t 返回英文并写 localStorage + html lang", () => {
    expect(getLocale()).toBe("zh-CN");
    expect(t("app.title")).toBe("建筑工程实验室管理系统-Next.js");
    setLocale("en");
    expect(getLocale()).toBe("en");
    expect(t("app.title")).toBe("Construction Lab Management System - Next.js");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("六种语言标题各不相同且非空", () => {
    const titles = new Set<string>();
    for (const locale of LOCALES) {
      setLocale(locale);
      const title = t("app.title");
      expect(title.length).toBeGreaterThan(0);
      titles.add(title);
    }
    expect(titles.size).toBe(LOCALES.length);
  });

  it("initLocale 从 localStorage 恢复合法语言；非法值忽略", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "ja");
    initLocale();
    expect(getLocale()).toBe("ja");
    expect(document.documentElement.lang).toBe("ja");
    setLocale("zh-CN");
    localStorage.setItem(LOCALE_STORAGE_KEY, "xx-YY");
    initLocale();
    expect(getLocale()).toBe("zh-CN");
  });

  it("localStorage 缺省时从 cookie 恢复合法语言；非法 cookie 忽略", () => {
    localStorage.clear();
    document.cookie = "lab_locale=ja; path=/";
    initLocale();
    expect(getLocale()).toBe("ja");
    expect(document.documentElement.lang).toBe("ja");
    setLocale("zh-CN");
    localStorage.clear();
    document.cookie = "lab_locale=bogus; path=/";
    initLocale();
    expect(getLocale()).toBe("zh-CN");
  });

  it("占位符参数替换与未知键回退", () => {
    expect(formatMessage("a {x} b {y}", { x: 1, y: "ok" })).toBe("a 1 b ok");
    expect(formatMessage("no params")).toBe("no params");
    expect(t("__missing__.key")).toBe("__missing__.key");
    setLocale("en");
    expect(t("login.status.redirecting", { backend: "nextjs" })).toBe(
      "Not signed in, redirecting to SaaS (backend=nextjs)...",
    );
  });

  it("withLocaleParam：默认语言不改 URL；非默认语言追加 locale 参数并保留原参数", () => {
    const raw = "https://saas.example/login?client_id=lab&state=st-1";
    expect(withLocaleParam(raw)).toBe(raw);
    setLocale("en");
    const url = new URL(withLocaleParam(raw));
    expect(url.searchParams.get("locale")).toBe("en");
    expect(url.searchParams.get("client_id")).toBe("lab");
    expect(url.searchParams.get("state")).toBe("st-1");
    expect(withLocaleParam("not a url")).toBe("not a url");
  });
});
