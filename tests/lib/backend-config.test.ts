// backend-config 运行时切换语义（2026-09-14 用户裁定恢复，对齐 saas 家族）。
// 1.B㉒（2026-12-09 人裁）：注册表 nextjs-self → 家族标准七栈归一（正典镜像
// lab-react 1.C-1 `KNOWN_BACKENDS`）；nextjs 即真默认（DEFAULT_BACKEND_KEY），
// 「env 默认」项退役；浏览器未选/无效 key 归一到 nextjs，SSR 仍 ""（同源 env）。
// node 环境（无 localStorage/window）：用内存 stub 模拟，window 存缺两态分别覆盖。
import { afterEach, describe, expect, it } from "vitest";

import {
  BACKENDS,
  DEFAULT_BACKEND_KEY,
  SELECTABLE_BACKENDS,
  getApiBaseUrl,
  getApiMode,
  getSelectedBackend,
  resolveSelectedBackendUrl,
  setSelectedBackend,
} from "@/api/backend-config";

function installFakeLocalStorage(): void {
  const store = new Map<string, string>();
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  (globalThis as { localStorage?: unknown }).localStorage = fake;
}

function installBrowserWindow(): void {
  (globalThis as { window?: unknown }).window = {};
}

function uninstall(): void {
  delete (globalThis as { localStorage?: unknown }).localStorage;
  delete (globalThis as { window?: unknown }).window;
}

const ENV_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

describe("1.B㉒ backend-config — 七栈注册表 + 真默认 nextjs", () => {
  afterEach(() => {
    uninstall();
  });

  it("注册表恰为七栈（1.C-1 判据：CT TARGETS 全契约管理后端；ktor 契约缺面挂账不入列）", () => {
    expect(BACKENDS.map((b) => b.key)).toEqual([
      "nextjs",
      "aspnetcore",
      "springboot",
      "rails",
      "fastapi",
      "laravel",
      "go",
    ]);
    expect(SELECTABLE_BACKENDS).toHaveLength(7);
  });

  it("dev 端口表 = multi-repo-family §6（5201 self 同源 / 5204/5205/5206/5207/5210/5211）", () => {
    expect(BACKENDS.find((b) => b.key === "nextjs")?.baseUrl).toBe("");
    expect(BACKENDS.find((b) => b.key === "aspnetcore")?.baseUrl).toBe(
      "http://localhost:5204",
    );
    expect(BACKENDS.find((b) => b.key === "springboot")?.baseUrl).toBe(
      "http://localhost:5205",
    );
    expect(BACKENDS.find((b) => b.key === "rails")?.baseUrl).toBe(
      "http://localhost:5206",
    );
    expect(BACKENDS.find((b) => b.key === "fastapi")?.baseUrl).toBe(
      "http://localhost:5207",
    );
    expect(BACKENDS.find((b) => b.key === "laravel")?.baseUrl).toBe(
      "http://localhost:5210",
    );
    expect(BACKENDS.find((b) => b.key === "go")?.baseUrl).toBe("http://localhost:5211");
  });

  it("prod 域名 = lab-<stack>.xiangru.uk（nextjs self 保持同源空串）", () => {
    for (const b of BACKENDS) {
      if (b.key === "nextjs") {
        expect(b.prodBaseUrl).toBe("");
      } else {
        expect(b.prodBaseUrl).toBe(`https://lab-${b.key}.xiangru.uk`);
      }
    }
  });

  it("DEFAULT_BACKEND_KEY = nextjs（2026-12-09 人裁：真默认，非 env 默认项）", () => {
    expect(DEFAULT_BACKEND_KEY).toBe("nextjs");
  });

  it('浏览器（有 window）未选择 → 归一 nextjs；SSR（无 window）仍 ""（同源 env 不被归一）', () => {
    installFakeLocalStorage();
    expect(getSelectedBackend()).toBe("");
    installBrowserWindow();
    expect(getSelectedBackend()).toBe("nextjs");
    expect(getApiBaseUrl()).toBe("");
  });

  it("浏览器下无效 key（含旧构建遗留 nextjs-self）归一到 nextjs", () => {
    installFakeLocalStorage();
    installBrowserWindow();
    globalThis.localStorage.setItem("lab.api.backend", "nextjs-self");
    expect(getSelectedBackend()).toBe("nextjs");
    globalThis.localStorage.setItem("lab.api.backend", "retired-backend");
    expect(getSelectedBackend()).toBe("nextjs");
  });

  it("显式选择仍被尊重（rails）+ 持久化", () => {
    installFakeLocalStorage();
    installBrowserWindow();
    setSelectedBackend("rails");
    expect(getSelectedBackend()).toBe("rails");
    expect(getApiBaseUrl()).toBe("http://localhost:5206");
    expect(getApiMode()).toBe("rails");
    expect(globalThis.localStorage.getItem("lab.api.backend")).toBe("rails");
  });

  it("选择 nextjs → 空串 baseURL（同源）必须原样返回，不能 || 吞掉", () => {
    installFakeLocalStorage();
    installBrowserWindow();
    setSelectedBackend("nextjs");
    expect(getSelectedBackend()).toBe("nextjs");
    expect(getApiBaseUrl()).toBe("");
    expect(getApiMode()).toBe("nextjs");
  });

  it("getApiMode 默认档跟随真默认 nextjs（不再是 nextjs-self）", () => {
    installFakeLocalStorage();
    installBrowserWindow();
    expect(getApiMode()).toBe("nextjs");
  });

  it('setSelectedBackend("") 清除选择 → 浏览器落回默认 nextjs', () => {
    installFakeLocalStorage();
    installBrowserWindow();
    setSelectedBackend("rails");
    setSelectedBackend("");
    expect(getSelectedBackend()).toBe("nextjs");
    expect(globalThis.localStorage.getItem("lab.api.backend")).toBeNull();
  });

  it("切换后端时清 lab.token（旧 token 对新验签方必然无效）；同值重复 set 不清", () => {
    installFakeLocalStorage();
    setSelectedBackend("aspnetcore");
    globalThis.localStorage.setItem("lab.token", "stale-jwt-from-old-backend");
    setSelectedBackend("aspnetcore");
    expect(globalThis.localStorage.getItem("lab.token")).toBe(
      "stale-jwt-from-old-backend",
    );
    setSelectedBackend("springboot");
    expect(globalThis.localStorage.getItem("lab.token")).toBeNull();
    expect(globalThis.localStorage.getItem("lab.api.backend")).toBe("springboot");
  });

  it("resolveSelectedBackendUrl：key → URL，未知 key → 空串", () => {
    expect(resolveSelectedBackendUrl("rails")).toBe("http://localhost:5206");
    expect(resolveSelectedBackendUrl("nextjs")).toBe("");
    expect(resolveSelectedBackendUrl("nope")).toBe("");
  });

  it("localStorage 抛异常（隐私模式）不崩：get 返 SSR 语义空串、set 静默", () => {
    installBrowserWindow();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    // 隐私模式走 catch 的 SSR 语义返回 ""：本两仓（self）同源 env 恰与默认 nextjs
    // 同目标，行为无差；badge 触发器标签另有 DEFAULT_BACKEND_KEY 兜底显示。
    expect(getSelectedBackend()).toBe("");
    expect(() => setSelectedBackend("springboot")).not.toThrow();
    expect(getApiBaseUrl()).toBe(ENV_BASE);
  });
});
