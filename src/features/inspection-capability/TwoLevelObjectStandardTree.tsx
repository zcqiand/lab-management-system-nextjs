"use client";
import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
// REF src/features/inspection-capability/TwoLevelObjectStandardTree.tsx 移植。
// TSOT Phase C2：legacy apiClient/API_ROUTES 全部替换为 orval 生成函数；
// 列表拉取与拖拽 PUT 由父组件注入（计算方法/技术要求的复合键寻址不同）。
import {
  inspectionDictionaryListObjectStandardLinks,
  inspectionDictionaryListObjects,
  inspectionDictionaryListStandards,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import type {
  InspectionDictionaryListStandardsParams,
  InspectionStandardRole,
} from "@/api/endpoints/model";
import { PageLoading } from "@/components/app/page-loading";
import { InlineLoading } from "@/components/app/inline-loading";
import { useI18n } from "@/i18n/use-i18n";

/** 检测项目节点（1 级） */
export interface ObjectNode {
  id: string;
  code: string;
  name: string;
  sortOrder?: number;
  /** 关联标准聚合列（GET /api/inspection/objects 返回；全角/半角逗号 join 串或数组）。
   *  树侧按它过滤二级标准——后端 standards 反查是「挂链即保留」的 wrapDict 怪癖
   *  （查询值不参与过滤），不过滤会把别的项目的标准混进来（2026-11-11 用户实证）。
   *  缺省（undefined）时回退不过滤（兼容无聚合列的调用方）。 */
  standardCodes?: string | string[];
}

/** 检测标准节点（2 级） */
export interface StandardNode {
  id: string;
  code: string;
  name: string;
  sortOrder?: number;
}

/** 右侧列表行（计算方法 / 技术要求） */
export interface TreeListItem {
  id: string;
  sortOrder?: number;
  [k: string]: unknown;
}

interface Props<T extends TreeListItem> {
  /** 列表拉取（选中检测标准后调用；返回裸数组或历史 {items} 信封均可）。
   *  第二参数=该标准挂的检测项目 code（2026-11-11 起：右侧列表按项目+标准双键过滤） */
  listFn: (standardCode: string, objectCode?: string) => Promise<T[] | { items?: T[] }>;
  /** 技术要求计数徽标：key=`${objectCode}|${standardCode}`（如 "OBJ-SP01-P1|GB 175-2023"）。
   *  不传则不渲染徽标（计算方法页不传）。 */
  standardCounts?: Record<string, number>;
  /** 计数徽标 title（悬浮提示）；缺省「技术要求条数」（技术要求页语义） */
  standardCountTitle?: string;
  /** data-testid 基名（仅用于列表容器 testid） */
  listName?: string;
  /** 拖拽排序持久化；不传时拖拽把手仍渲染但 PUT 缺失（当前两个父组件
   *  都传非默认 sortBy，拖拽本身禁用，此 prop 仅为契约完整保留） */
  putFn?: (item: T, sortOrder: number) => Promise<unknown>;
  /** 列定义（按顺序渲染在「#」与「操作」之间） */
  columns: Array<{
    key: string;
    label: string;
    width: string;
    align?: "left" | "center" | "right";
    render?: (item: T) => React.ReactNode;
  }>;
  /** 新建按钮 data-fn */
  createDataFn?: string;
  /** 编辑按钮 data-fn */
  editDataFn?: string;
  /** 删除按钮 data-fn */
  deleteDataFn?: string;
  /** 标题 */
  title: string;
  /** 顶层 data-fn */
  dataFn?: string;
  /** "新建" 按钮 click 时调用（父组件负责弹窗） */
  onCreate: () => void;
  /** "编辑" 按钮 click 时调用 */
  onEdit: (item: T) => void;
  /** "删除" 按钮 click 时调用 */
  onDelete: (item: T) => void;
  /** 把右侧行 ID 提取出来（用于稳定可拖拽） */
  getItemId: (item: T) => string;
  /** 自定义排序键数组；默认 ['sortOrder']。传非默认时拖拽手柄自动隐藏 */
  sortBy?: string[];
  /** 父组件控制的选中标准（受控）；传 undefined 走内部状态 */
  selectedStandard?: string | null;
  /** 选中变更回调 */
  onSelectedStandardChange?: (code: string | null) => void;
  /** 列表加载完成回调（用于父组件拿到当前 list 引用） */
  onListLoaded?: (items: T[]) => void;
  /** 外部数据版本号：父组件增删改后 +1 强制列表 refetch（替代已废弃的
   *  「null→回设」刷新——Object.is bailout 会吞掉终值相等的状态变化） */
  reloadSignal?: number;
  /** REQ-2026-039：标准树 role 过滤（可选）。技术要求页传 "JUDGMENT"——
   *  洗链后方法标准（GB/T 1346-2024 等）仍有 TESTING 挂链，必须真过滤；
   *  计算方法页不传 = 行为与改造前完全一致。role 过滤是
   *  objects.standardCodes 聚合列过滤的交集收窄（先聚合列，再 ∩ links role
   *  挂链集合）；links 端点失败回退仅聚合列过滤 + 既有 error 条（不整树空）。 */
  standardRoleFilter?: InspectionStandardRole;
}

/**
 * 通用 2 级树（检测项目 → 检测标准）+ 拖拽列表。
 * 计算方法 / 技术要求 共用。
 */
export function TwoLevelObjectStandardTree<T extends TreeListItem>(props: Props<T>) {
  const {
    listFn,
    listName = "tree",
    putFn,
    columns,
    createDataFn,
    editDataFn,
    deleteDataFn,
    title,
    dataFn,
    onCreate,
    onEdit,
    onDelete,
    getItemId,
    standardCounts,
    standardCountTitle,
    selectedStandard: selectedStandardProp,
    onSelectedStandardChange,
    onListLoaded,
    sortBy,
    reloadSignal,
    standardRoleFilter,
  } = props;

  const { t } = useI18n();
  const sortKeys = sortBy && sortBy.length > 0 ? sortBy : ["sortOrder"];
  const dragEnabled = sortKeys.length === 1 && sortKeys[0] === "sortOrder";

  const [objects, setObjects] = useState<ObjectNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [innerSelected, setInnerSelected] = useState<string | null>(null);
  // 选中标准所属的检测项目 code（右侧列表双键过滤的第二键）
  const [selectedObject, setSelectedObject] = useState<string | undefined>(undefined);
  const selectedStandard =
    selectedStandardProp !== undefined ? selectedStandardProp : innerSelected;
  const setSelectedStandard = (code: string | null) => {
    if (onSelectedStandardChange) onSelectedStandardChange(code);
    if (selectedStandardProp === undefined) setInnerSelected(code);
  };
  const [standardsByObject, setStandardsByObject] = useState<
    Record<string, StandardNode[]>
  >({});
  const [list, setList] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // B6 加载态：检测项目树未就绪也视为整页加载中（树是这两页的首屏主数据）
  const [objectsReady, setObjectsReady] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  // 加载检测项目
  useEffect(() => {
    inspectionDictionaryListObjects({ page: 1, pageSize: 500 })
      .then((r) => {
        const items = Array.isArray(r?.items) ? (r.items as unknown as ObjectNode[]) : [];
        items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setObjects(items);
      })
      .catch(() => {})
      .finally(() => setObjectsReady(true));
  }, []);

  // 展开某个检测项目时，按需加载它下面的检测标准。
  // 契约 InspectionDictionaryListStandardsParams 无 inspectionObjectCode（spec gap，
  // 后端支持一跳反查），交叉类型变量透传保持线上行为。
  const ensureStandardsLoaded = (objectCode: string) => {
    if (standardsByObject[objectCode]) return;
    const params: InspectionDictionaryListStandardsParams & {
      inspectionObjectCode?: string;
    } = { page: 1, pageSize: 500, inspectionObjectCode: objectCode };
    const stdsP = inspectionDictionaryListStandards(params).then((r) => {
      const items = Array.isArray(r?.items) ? (r.items as unknown as StandardNode[]) : [];
      items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      return items;
    });
    if (!standardRoleFilter) {
      // 不传 prop：与改造前逐字节等——单请求，聚合列过滤留给渲染期
      stdsP
        .then((items) =>
          setStandardsByObject((prev) => ({ ...prev, [objectCode]: items })),
        )
        .catch(() => {
          setStandardsByObject((prev) => ({ ...prev, [objectCode]: [] }));
        });
      return;
    }
    // REQ-2026-039：role 过滤 = 聚合列过滤的交集收窄——并行拉 links role
    // 端点，挂链集合 ∩ 聚合列后再入树；拉取失败回退仅聚合列过滤 + 既有
    // error 条展示（不整树空，2026-11-16 Review Focus 钉死）。
    const linksP = inspectionDictionaryListObjectStandardLinks({
      inspectionObjectCode: objectCode,
      role: standardRoleFilter,
    }).then(
      (r): Set<string> | null => {
        const items = Array.isArray(r?.items) ? r.items : [];
        return new Set(items.map((l) => l.inspectionStandardCode));
      },
      (): Set<string> | null => null,
    );
    Promise.all([stdsP, linksP])
      .then(([items, roleSet]) => {
        if (roleSet === null) {
          setError("tree.error.roleLinksFallback");
        }
        const filtered =
          roleSet === null ? items : items.filter((s) => roleSet.has(s.code));
        setStandardsByObject((prev) => ({ ...prev, [objectCode]: filtered }));
      })
      .catch(() => {
        setStandardsByObject((prev) => ({ ...prev, [objectCode]: [] }));
      });
  };

  const toggleExpand = (objectCode: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(objectCode)) next.delete(objectCode);
      else next.add(objectCode);
      return next;
    });
    ensureStandardsLoaded(objectCode);
  };

  // objects.standardCodes 聚合列 → 关联标准 code 集合；undefined（无聚合列）返回
  // null = 不过滤回退；空串/空数组 = 真没有关联 → 显示空
  const stdCodeSet = (o: ObjectNode): Set<string> | null => {
    if (o.standardCodes === undefined) return null;
    const raw = Array.isArray(o.standardCodes)
      ? o.standardCodes
      : o.standardCodes.split(/[，,]/);
    return new Set(raw.map((s) => s.trim()).filter(Boolean));
  };

  // 选中标准后拉列表
  useEffect(() => {
    if (!selectedStandard) {
      setList([]);
      onListLoaded?.([]);
      return;
    }
    setLoading(true);
    setError(null);
    listFn(selectedStandard, selectedObject)
      .then((rawOrEnvelope) => {
        // T11(2026-09-16)：list 端点按 SSOT 是裸数组（不分页），兼容历史 {items} 信封。
        const raw = rawOrEnvelope as T[] | { items?: T[] } | null;
        let items: T[] = Array.isArray(raw)
          ? [...raw]
          : Array.isArray(raw?.items)
            ? [...raw.items]
            : [];
        // 排序：默认按 sortOrder；传 sortBy 时按指定键
        if (dragEnabled) {
          items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        } else {
          items.sort((a, b) => {
            for (const key of sortKeys) {
              const va = a[key as keyof T];
              const vb = b[key as keyof T];
              if (va === vb) continue;
              if (va == null) return 1;
              if (vb == null) return -1;
              if (typeof va === "number" && typeof vb === "number") return va - vb;
              return String(va) < String(vb) ? -1 : 1;
            }
            return 0;
          });
          // 按 sortBy 键去重（保留首条）
          const seen = new Set<string>();
          items = items.filter((it) => {
            const k = sortKeys
              .map((key) => String((it as Record<string, unknown>)[key] ?? ""))
              .join("|");
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          });
        }
        setList(items);
        onListLoaded?.(items);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : "common.loadFailed");
        onListLoaded?.([]);
      })
      .finally(() => setLoading(false));
    // onListLoaded 是回调引用，故意省略以避免无限重渲
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listFn, selectedStandard, selectedObject, reloadSignal]);

  const selectedStandardObj = useMemo(() => {
    for (const arr of Object.values(standardsByObject)) {
      const found = arr.find((s) => s.code === selectedStandard);
      if (found) return found;
    }
    return null;
  }, [standardsByObject, selectedStandard]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = list.findIndex((i) => getItemId(i) === active.id);
    const newIndex = list.findIndex((i) => getItemId(i) === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(list, oldIndex, newIndex);
    setList(next);
    if (!putFn) {
      // 契约上 putFn 可选；当前两个父组件都传非默认 sortBy（拖拽禁用），
      // 此分支实际不可达，仅为类型完整保留。
      return;
    }
    try {
      await Promise.all(
        next.map((item, idx) => {
          const sortOrder = (idx + 1) * 10;
          return putFn(item, sortOrder);
        }),
      );
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;
      setError(msg ?? "tree.error.sortSaveFailed");
    }
  };

  // B6 加载态：检测项目树未就绪整页 PageLoading，不渲染空壳
  if (!objectsReady) return <PageLoading />;

  return (
    <div className="flex flex-col flex-1 min-h-0" data-fn={dataFn}>
      <div className="flex items-center justify-between shrink-0">
        <h2 className="text-2xl font-bold">{title}</h2>
        <button
          type="button"
          onClick={onCreate}
          data-fn={createDataFn}
          disabled={!selectedStandard}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {t("common.new")}
        </button>
      </div>

      {error && (
        <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
          {t(error)}
        </div>
      )}

      <div className="grid grid-cols-[260px_1fr] gap-4 flex-1 min-h-0">
        {/* 左侧 2 级树 */}
        <aside className="bg-white rounded shadow overflow-hidden flex flex-col min-h-0">
          <div className="px-3 py-2 text-xs font-semibold text-gray-500 bg-gray-50 border-b shrink-0">
            {t("cap.object")}
          </div>
          <ul className="flex-1 overflow-y-auto min-h-0">
            {objects.length === 0 && (
              <li className="px-3 py-4 text-sm text-gray-400 text-center">
                {t("tree.noObjects")}
              </li>
            )}
            {objects.map((o) => {
              const isOpen = expanded.has(o.code);
              const allStds = standardsByObject[o.code];
              const rel = stdCodeSet(o);
              // 关系过滤：只显示 junction 真源（objects.standardCodes 聚合列）里挂链的标准
              const stds = rel
                ? (allStds ?? []).filter((s) => rel.has(s.code))
                : (allStds ?? []);
              return (
                <li key={o.code}>
                  <button
                    type="button"
                    onClick={() => toggleExpand(o.code)}
                    className="w-full text-left px-3 py-2 text-sm flex items-center gap-1 hover:bg-gray-50 border-l-2 border-transparent"
                    data-testid={`object-${o.code}`}
                  >
                    <span className="text-gray-400 w-4">{isOpen ? "▾" : "▸"}</span>
                    <span className="truncate">{o.name}</span>
                  </button>
                  {isOpen && (
                    <ul className="bg-gray-50">
                      {allStds === undefined && (
                        <li className="px-3 py-1.5 pl-8">
                          <InlineLoading className="text-xs text-gray-400" />
                        </li>
                      )}
                      {allStds !== undefined && stds.length === 0 && (
                        <li className="px-3 py-1.5 text-xs text-gray-400 pl-8">
                          {t("tree.noLinkedStandards")}
                        </li>
                      )}
                      {stds.map((s) => {
                        const active = s.code === selectedStandard;
                        const count = standardCounts?.[`${o.code}|${s.code}`];
                        return (
                          <li key={s.code}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStandard(s.code);
                                setSelectedObject(o.code);
                              }}
                              data-testid={`standard-${s.code}`}
                              className={`w-full text-left pl-8 pr-3 py-1.5 text-xs flex items-center gap-1 ${
                                active
                                  ? "bg-blue-50 text-blue-700 font-medium border-l-2 border-blue-600"
                                  : "hover:bg-white text-gray-600 border-l-2 border-transparent"
                              }`}
                            >
                              <span className="truncate font-mono">{s.code}</span>
                              {count !== undefined && (
                                <span
                                  data-testid={`std-count-${s.code}`}
                                  className="ml-auto shrink-0 tabular-nums text-[10px] text-gray-400"
                                  title={
                                    standardCountTitle ?? t("tree.standardCountTitle")
                                  }
                                >
                                  {count}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>

        {/* 右侧拖拽列表 */}
        <section className="bg-white rounded shadow overflow-hidden flex flex-col min-h-0">
          <div className="px-3 py-2 text-xs font-semibold text-gray-500 bg-gray-50 border-b flex items-center justify-between shrink-0">
            <span>
              {selectedStandardObj ? (
                <>
                  <span className="text-gray-400">▸</span>
                  <span className="font-mono">{selectedStandardObj.code}</span>
                </>
              ) : (
                t("tree.selectStandardHint")
              )}
            </span>
            {list.length > 1 && (
              <span className="text-gray-400 font-normal">{t("tree.dragHint")}</span>
            )}
          </div>

          {/* REQ-2026-040：门控写 loading 真值——首载与 refetch（换标准/增删改后
            reloadSignal）期间数据区一律「加载中...」，旧行不可见（B6 保旧行为翻转）；
            error 分支（上方 alert）先于本门控渲染 */}
          {loading && (
            <div className="px-4 py-8 text-center">
              <InlineLoading />
            </div>
          )}
          {!loading && list.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-gray-400">
              {selectedStandard ? t("tree.emptyData") : t("tree.selectStandardFirst")}
            </div>
          )}

          {!loading && list.length > 0 && (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={list.map((i) => getItemId(i))}
                strategy={verticalListSortingStrategy}
              >
                <div className="flex-1 overflow-auto min-h-0">
                  {/* 表头 */}
                  <div className="sticky top-0 z-10 flex items-center bg-gray-50 border-b px-3 py-2 text-xs font-semibold text-gray-600 min-w-max">
                    {dragEnabled && (
                      <span className="w-4 mr-2 shrink-0" aria-hidden="true" />
                    )}
                    <span className="w-12 text-center shrink-0">#</span>
                    {columns.map((c, i) => (
                      <span
                        key={i}
                        className={`${c.width} ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : ""} truncate px-1 shrink-0`}
                      >
                        {c.label}
                      </span>
                    ))}
                    <span className="ml-auto pl-3 shrink-0">{t("common.actions")}</span>
                  </div>
                  <ul data-testid={`${listName}-list`} className="min-w-max">
                    {list.map((item, idx) => (
                      <SortableRow
                        key={getItemId(item)}
                        item={item}
                        getItemId={getItemId}
                        columns={columns}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        editDataFn={editDataFn}
                        deleteDataFn={deleteDataFn}
                        dragEnabled={dragEnabled}
                        /* 非拖拽（传 sortBy）时 # 列显示展示行号 1..n，而非后端
                         * sortOrder——字段排序生效后 sortOrder 与展示序脱钩，
                         * 数字乱跳看着像没排序（2026-11-15 用户反馈实证）。 */
                        displayIndex={dragEnabled ? undefined : idx + 1}
                      />
                    ))}
                  </ul>
                </div>
              </SortableContext>
            </DndContext>
          )}
        </section>
      </div>
    </div>
  );
}

function SortableRow<T extends TreeListItem>({
  item,
  getItemId,
  columns,
  onEdit,
  onDelete,
  editDataFn,
  deleteDataFn,
  dragEnabled = true,
  displayIndex,
}: {
  item: T;
  getItemId: (item: T) => string;
  columns: Array<{
    key: string;
    label: string;
    width: string;
    align?: "left" | "center" | "right";
    render?: (item: T) => React.ReactNode;
  }>;
  onEdit: (item: T) => void;
  onDelete: (item: T) => void;
  editDataFn?: string;
  deleteDataFn?: string;
  dragEnabled?: boolean;
  /** 非拖拽模式 # 列展示行号（1..n）；拖拽模式缺省渲染 sortOrder */
  displayIndex?: number;
}) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: getItemId(item) });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  const id = getItemId(item);
  return (
    <li
      ref={setNodeRef}
      style={style}
      data-testid={`row-${id}`}
      className={`flex items-center border-b last:border-b-0 px-3 py-2 text-sm bg-white ${
        isDragging ? "shadow-md z-10 relative" : "hover:bg-gray-50"
      }`}
    >
      {dragEnabled && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={t("tree.dragHandle")}
          data-testid={`drag-handle-${id}`}
          className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-600 mr-2 select-none shrink-0"
        >
          ⋮⋮
        </button>
      )}
      <span
        className="w-12 text-center text-xs text-gray-500 tabular-nums shrink-0"
        data-testid={`sort-${id}`}
      >
        {dragEnabled ? (item.sortOrder ?? "-") : (displayIndex ?? "-")}
      </span>
      {columns.map((c, i) => {
        const raw = c.render ? c.render(item) : (item as Record<string, unknown>)[c.key];
        const isEmpty = raw === "" || raw === undefined || raw === null;
        // render 显式返回 React 节点（如备注列 MarkdownRemark 公式渲染，
        // 2026-11-18）——直渲不走 String() 化通路（历史 render 契约只回
        // 字符串/数字，String(节点) 会落 "[object Object]"）
        const isNode =
          !isEmpty &&
          typeof raw !== "string" &&
          typeof raw !== "number" &&
          typeof raw !== "boolean" &&
          !Array.isArray(raw);
        const display: string = isEmpty ? "—" : String(raw);
        return (
          <span
            key={i}
            className={`${c.width} ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : ""} px-1 text-gray-700 shrink-0 ${isNode ? "whitespace-normal break-words" : "truncate"}`}
            title={isNode ? undefined : display}
          >
            {isNode ? (raw as React.ReactNode) : display}
          </span>
        );
      })}
      <div className="ml-auto pl-3 space-x-2 whitespace-nowrap shrink-0">
        {/* @entry editDataFn / deleteDataFn 由父组件传入：计算方法 M06.F05.I02/I03，技术要求 M06.F06.I02/I03 */}
        <button
          onClick={() => onEdit(item)}
          data-fn={editDataFn}
          className="px-2 py-1 text-blue-600 hover:underline"
        >
          {t("common.edit")}
        </button>
        <button
          onClick={() => onDelete(item)}
          data-fn={deleteDataFn}
          className="px-2 py-1 text-red-600 hover:underline"
        >
          {t("common.delete")}
        </button>
      </div>
    </li>
  );
}
