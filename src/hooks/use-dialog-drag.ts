"use client";
// 弹窗拖拽（2026-11-18 用户需求：编辑界面/预览界面可鼠标点住标题栏移动）。
// 标题栏 pointerdown 起拖（按钮/输入件/页签内按下不触发），window move/up 收尾；
// 位移以 translate 施加在弹窗 panel 上——居中 flex 布局不受影响，零偏移时
// 不写 style（初始 transform 保持空，测试可断言「拖前无位移」）。
import { useCallback, useRef, useState } from "react";

export function useDialogDrag() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const base = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  const onHeaderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      if (target.closest("button, input, select, textarea, a, [role='tab']")) return;
      base.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y };
      const move = (ev: PointerEvent) => {
        const b = base.current;
        if (!b) return;
        setOffset({
          x: b.ox + (ev.clientX - b.px),
          y: b.oy + (ev.clientY - b.py),
        });
      };
      const up = () => {
        base.current = null;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [offset.x, offset.y],
  );

  const panelStyle: React.CSSProperties =
    offset.x === 0 && offset.y === 0
      ? {}
      : { transform: `translate(${offset.x}px, ${offset.y}px)` };

  return { panelStyle, onHeaderPointerDown };
}
