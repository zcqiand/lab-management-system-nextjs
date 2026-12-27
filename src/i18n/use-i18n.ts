"use client";

// React hook：订阅语言变化并暴露 t/setLocale。
// 首帧用模块默认值（与 SSR 一致，防 hydration mismatch），mount 后再从
// localStorage 同步（同 BackendBadge / login-page apiMode 双帧规避形状）。

import { useEffect, useState } from "react";
import {
  getLocale,
  initLocale,
  setLocale,
  subscribeLocale,
  t,
  type Locale,
} from "./index";

export interface I18n {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: typeof t;
}

export function useI18n(): I18n {
  const [locale, setLocaleState] = useState<Locale>(() => getLocale());
  useEffect(() => {
    initLocale();
    setLocaleState(getLocale());
    return subscribeLocale(() => setLocaleState(getLocale()));
  }, []);
  return { locale, setLocale, t };
}
