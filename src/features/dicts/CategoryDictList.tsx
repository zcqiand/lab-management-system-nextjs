import { useCallback, useEffect, useMemo, useState } from "react";
import { PageLoading } from "@/components/app/page-loading";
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
import { ConfirmModal } from "@/components/ConfirmModal";
import { useI18n } from "@/i18n/use-i18n";
import {
  catalogCreateBrand,
  catalogCreateGrade,
  catalogCreateModel,
  catalogCreateSpec,
  catalogDeleteBrand,
  catalogDeleteGrade,
  catalogDeleteModel,
  catalogDeleteSpec,
  catalogListBrands,
  catalogListGrades,
  catalogListModels,
  catalogListSpecs,
  catalogUpdateBrand,
  catalogUpdateGrade,
  catalogUpdateModel,
  catalogUpdateSpec,
} from "@/api/endpoints/inspection-catalog/inspection-catalog";
import {
  inspectionDictionaryListObjects,
  inspectionDictionaryListSpecialties,
  inspectionDictionaryListSpecialtyObjectLinks,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import type {
  CreateCatalogEntryRequest,
  UpdateCatalogEntryRequest,
} from "@/api/endpoints/model";

/** 型号/规格/等级/牌号 通用行结构（4 个 InspectionBrand/Model/Grade/Spec 共用） */
interface DictItem {
  code: string;
  name: string;
  inspectionObjectCode?: string;
  remark?: string;
  sortOrder?: number;
  createdAt: string;
  updatedAt: string;
}

interface InspectionObject {
  code: string;
  name: string;
  sortOrder?: number;
}

/** 检测专项（树父节点；中文 UI「检测专项」，类型沿用契约命名） */
interface SpecialtyLite {
  code: string;
  name: string;
  sortOrder?: number;
}

/** 检测专项 ↔ 检测项目 关联行（树父子归属真源，M06.F02.I05） */
interface SpecialtyObjectLinkLite {
  inspectionSpecialtyCode: string;
  inspectionObjectCode: string;
}

/** 无关联归属的项目落的兜底分组编码（不会与真实专项 code 撞） */
const UNLINKED_GROUP = "__unlinked";

/** 4 个 catalog 码表的契约 API 形状（按 code 寻址，不按 id） */
interface CatalogApi {
  list: (params: {
    page?: number;
    pageSize?: number;
    inspectionObjectCode?: string;
  }) => Promise<{ items: DictItem[] }>;
  create: (body: CreateCatalogEntryRequest) => Promise<unknown>;
  update: (code: string, body: UpdateCatalogEntryRequest) => Promise<unknown>;
  remove: (code: string) => Promise<void>;
}

const ENTITY_KEY: Record<"/models" | "/specifications" | "/grades" | "/brands", string> =
  {
    "/models": "dict.entity.models",
    "/specifications": "dict.entity.specifications",
    "/grades": "dict.entity.grades",
    "/brands": "dict.entity.brands",
  };

const CATALOG_API: Record<
  "/models" | "/specifications" | "/grades" | "/brands",
  CatalogApi
> = {
  "/models": {
    list: catalogListModels,
    create: catalogCreateModel,
    update: catalogUpdateModel,
    remove: catalogDeleteModel,
  },
  "/specifications": {
    list: catalogListSpecs,
    create: catalogCreateSpec,
    update: catalogUpdateSpec,
    remove: catalogDeleteSpec,
  },
  "/grades": {
    list: catalogListGrades,
    create: catalogCreateGrade,
    update: catalogUpdateGrade,
    remove: catalogDeleteGrade,
  },
  "/brands": {
    list: catalogListBrands,
    create: catalogCreateBrand,
    update: catalogUpdateBrand,
    remove: catalogDeleteBrand,
  },
};

interface Props {
  /** 码表实体：/models /specifications /grades /brands */
  endpoint: "/models" | "/specifications" | "/grades" | "/brands";
  title: string;
  hint?: string;
  /** 功能 ID（用于 data-fn 入口标记），格式 Mxx.Fyy.Izz */
  dataFn?: string;
  /** 新建按钮 data-fn */
  createDataFn?: string;
  /** 编辑按钮 data-fn */
  editDataFn?: string;
  /** 删除按钮 data-fn */
  deleteDataFn?: string;
}

// @entry M04.F06.I01
// @entry M04.F07.I01
// @entry M04.F08.I01
// @entry M04.F09.I01
/**
 * 4 码表通用页（M04.F06/F07/F08/F09 I01）：
 * 左侧检测项目树（一级）+ 右侧可拖拽排序的列表。
 * 拖拽行后 PUT 持久化 sortOrder；新建项 sortOrder 自动续号。
 * 移植自 REF lab-management-system src/features/dicts/CategoryDictList.tsx。
 */
export function CategoryDictList({
  endpoint,
  title,
  hint,
  dataFn,
  createDataFn,
  editDataFn,
  deleteDataFn,
}: Props) {
  const { t } = useI18n();
  const [objects, setObjects] = useState<InspectionObject[]>([]);
  // 2026-12-02 用户指令：左树两级化——父节点=检测专项，叶子=检测项目
  // （父子归属真源=specialty-object 关联表；无关联项目落「未分类」兜底组）
  const [specialties, setSpecialties] = useState<SpecialtyLite[]>([]);
  const [links, setLinks] = useState<SpecialtyObjectLinkLite[]>([]);
  // 展开集合（null=尚未初始化，首渲全展开）
  const [expanded, setExpanded] = useState<Set<string> | null>(null);
  // 节点计数（key=项目 code）：叶=该项目当前码表条目数，父=子叶之和。
  // 计数来自全量拉一次 catalog 列表（契约语义「仅回显不切片」返回全量）
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [list, setList] = useState<DictItem[]>([]);
  // REQ-2026-040：首屏即视为加载中（规约 3：fetch 开始前不闪空态）
  const [loading, setLoading] = useState(true);
  // 检测项目树未就绪也视为整页加载中（树与列表都到齐才出界面）
  const [objectsReady, setObjectsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // REQ-2026-040：列表加载失败错误（错误条先于加载门控渲染；错误不算数据，加载态随之结束）
  const [loadError, setLoadError] = useState<string | null>(null);
  // REQ-2026-040 T7 R2：检测项目树（/api/inspection/objects）加载失败——
  // role=alert 错误条如实呈现，禁静默降级为「暂无检测项目」空态
  const [objectsError, setObjectsError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DictItem | null>(null);
  const [formObject, setFormObject] = useState("");
  const [formName, setFormName] = useState("");
  const [formRemark, setFormRemark] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DictItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  useEffect(() => {
    // 树三源并行：项目 / 专项 / 专项↔项目关联。任一失败都不静默——
    // T7 R2 同款错误条（树结构缺源即整树不可信，禁降级成残树假象）
    Promise.all([
      inspectionDictionaryListObjects({ page: 1, pageSize: 200 }),
      inspectionDictionaryListSpecialties({ page: 1, pageSize: 200 }),
      inspectionDictionaryListSpecialtyObjectLinks(),
    ])
      .then(([objRes, spRes, linkRes]) => {
        const items: InspectionObject[] = (objRes.items ?? []) as InspectionObject[];
        // 检测项目树按 sortOrder 升序展示
        items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setObjects(items);
        const sps: SpecialtyLite[] = (spRes.items ?? []) as SpecialtyLite[];
        sps.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setSpecialties(sps);
        setLinks((linkRes.items ?? []) as SpecialtyObjectLinkLite[]);
        // 默认选中第一个
        setSelectedCode((prev) => prev ?? items[0]?.code ?? null);
      })
      .catch(() => {
        // T7 R2：树源失败不静默——置错误态供错误条渲染（禁降级为「暂无检测项目」）
        setObjectsError(t("dict.objectsLoadFailed"));
      })
      .finally(() => {
        // B6 加载态：树就绪即落定（树与列表都到齐才出界面）；失败也要解除门控
        setObjectsReady(true);
      });
  }, [t]);

  const api = CATALOG_API[endpoint];

  // 节点计数：全量拉当前码表一次，按 inspectionObjectCode 归堆。
  // 2026-12-02 用户报「数字统计不准确」修正：禁带 pageSize——rules catalog
  // 列表是 LIMIT/OFFSET 真切片（pageSize 缺省=total 才回全量），硬传 200 会
  // 把首屏 200 行之外的条目全部漏计（等级 402 行实测截断）。
  // 失败走软降级（无计数徽标），不拦列表主链路——计数是辅助信息非门控数据。
  const fetchCounts = useCallback(async () => {
    try {
      const res = await api.list({ page: 1 });
      const next: Record<string, number> = {};
      for (const it of res.items ?? []) {
        const oc = it.inspectionObjectCode;
        if (oc) next[oc] = (next[oc] ?? 0) + 1;
      }
      setCounts(next);
    } catch {
      // 软降级：计数缺失不清空旧值（保存/删除后的 refetch 失败不应闪掉计数）
    }
  }, [api]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  const selectedObject = useMemo(
    () => objects.find((o) => o.code === selectedCode) ?? null,
    [objects, selectedCode],
  );

  // 树分组：父=专项（sortOrder 升序），叶=关联到该专项的项目（对象自身
  // inspectionSpecialtyCode 兜底并入；跨专项多关联项目在每个父下都出现）。
  // 无任何归属的项目落「未分类」兜底组（排末尾），节点不丢。
  const groups = useMemo(() => {
    const bySp = new Map<string, InspectionObject[]>();
    const grouped = new Set<string>();
    for (const sp of specialties) bySp.set(sp.code, []);
    for (const o of objects) {
      const spCodes = new Set(
        links
          .filter((l) => l.inspectionObjectCode === o.code)
          .map((l) => l.inspectionSpecialtyCode),
      );
      if (!o.code || !spCodes.size) {
        // 关联表未覆盖时回退对象自带的专项字段
        const own = (o as InspectionObject & { inspectionSpecialtyCode?: string })
          .inspectionSpecialtyCode;
        if (own && bySp.has(own)) spCodes.add(own);
      }
      for (const sc of spCodes) {
        bySp.get(sc)!.push(o);
        grouped.add(o.code);
      }
    }
    const out: Array<{
      code: string;
      name: string;
      objects: InspectionObject[];
      total: number;
    }> = specialties.map((sp) => {
      const members = bySp.get(sp.code)!;
      return {
        code: sp.code,
        name: sp.name,
        objects: members,
        total: members.reduce((s, o) => s + (counts[o.code] ?? 0), 0),
      };
    });
    const unlinked = objects.filter((o) => !grouped.has(o.code));
    if (unlinked.length > 0) {
      out.push({
        code: UNLINKED_GROUP,
        name: t("dict.unlinked"),
        objects: unlinked,
        total: unlinked.reduce((s, o) => s + (counts[o.code] ?? 0), 0),
      });
    }
    return out;
  }, [specialties, objects, links, counts, t]);

  // 展开集合初始化：首拿到分组即全展开（节点可见性与旧平铺行为等价）
  useEffect(() => {
    if (expanded === null && groups.length > 0) {
      setExpanded(new Set(groups.map((g) => g.code)));
    }
  }, [groups, expanded]);

  const toggleGroup = (code: string) => {
    setExpanded((prev) => {
      const next = new Set(prev ?? groups.map((g) => g.code));
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const fetchList = useCallback(async () => {
    if (!selectedCode) {
      setList([]);
      // loading 初值改 true 后，无选中对象分支也必须落定，避免整页加载态卡死
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setLoadError(null);
    try {
      const res = await api.list({
        page: 1,
        pageSize: 200,
        inspectionObjectCode: selectedCode,
      });
      const items = [...(res.items ?? [])];
      items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      setList(items);
    } catch (e: unknown) {
      // REQ-2026-040 §2 裁定 3：错误时显示既有错误条，不得停在永久加载（错误不算数据）
      setList([]);
      setLoadError(e instanceof Error ? e.message : t("common.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [api, selectedCode, t]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openCreate = () => {
    setEditing(null);
    setFormObject(selectedCode ?? objects[0]?.code ?? "");
    setFormName("");
    setFormRemark("");
    setFormOpen(true);
  };

  const openEdit = (item: DictItem) => {
    setEditing(item);
    setFormObject(item.inspectionObjectCode ?? "");
    setFormName(item.name);
    setFormRemark(item.remark ?? "");
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!formObject || !formName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await api.update(editing.code, {
          name: formName.trim(),
          remark: formRemark,
        });
      } else {
        // 契约 CreateCatalogEntryRequest.code 必填；旧 UI 不传 code、后端
        // coerce String(body.code ?? "")，这里显式传 "" 保持线上行为。
        await api.create({
          code: "",
          inspectionObjectCode: formObject,
          name: formName.trim(),
          remark: formRemark,
        });
      }
      setFormOpen(false);
      await fetchList();
      await fetchCounts();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;
      setError(msg ?? t("common.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.remove(deleteTarget.code);
      setDeleteTarget(null);
      await fetchList();
      await fetchCounts();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;
      setError(msg ?? t("common.deleteFailed"));
    } finally {
      setDeleting(false);
    }
  };

  // 拖拽结束时：交换前端顺序 + 并行 PUT 所有受影响项的 sortOrder
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = list.findIndex((i) => i.code === active.id);
    const newIndex = list.findIndex((i) => i.code === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(list, oldIndex, newIndex);
    setList(next); // 立即反馈
    try {
      await Promise.all(
        next.map((item, idx) => api.update(item.code, { sortOrder: (idx + 1) * 10 })),
      );
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;
      setError(msg ?? t("dict.sortSaveFailed"));
      // 失败时回滚到服务端顺序
      await fetchList();
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0" data-fn={dataFn}>
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h2 className="text-2xl font-bold">{title}</h2>
          {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
        </div>
        <button
          onClick={openCreate}
          data-fn={createDataFn}
          disabled={!selectedCode && objects.length === 0}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {t("common.new")}
        </button>
      </div>

      {error && (
        <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
          {error}
        </div>
      )}
      {loadError && (
        <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
          {loadError}
        </div>
      )}
      {objectsError && (
        <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
          {objectsError}
        </div>
      )}

      {/* REQ-2026-040：chrome（标题/新建按钮）可先渲染；数据区（检测项目树+码表列表）
          由 loading 真值门控——首载与 refetch（切项目/保存删除后）期间一律 PageLoading，
          旧行不可见（B6 `(loading || !objectsReady) && list.length === 0` 保旧行为已翻转） */}
      {loading || !objectsReady ? (
        <PageLoading />
      ) : (
        <div className="grid grid-cols-[240px_1fr] gap-4 flex-1 min-h-0">
          {/* 左侧：检测专项→检测项目 两级树（2026-12-02 用户指令） */}
          <aside className="bg-white rounded shadow overflow-hidden flex flex-col min-h-0">
            <div className="px-3 py-2 text-xs font-semibold text-gray-500 bg-gray-50 border-b shrink-0">
              {t("dict.objectsHeader")}
            </div>
            <ul className="flex-1 overflow-y-auto min-h-0">
              {/* T7 R2：树源失败时禁静默降级为空态——空态文案只在无错误时渲染 */}
              {objects.length === 0 && !objectsError && (
                <li className="px-3 py-4 text-sm text-gray-400 text-center">
                  {t("dict.noObjects")}
                </li>
              )}
              {groups.map((g) => {
                const open = expanded === null || expanded.has(g.code);
                return (
                  <li key={g.code}>
                    <button
                      type="button"
                      onClick={() => toggleGroup(g.code)}
                      data-testid={`tree-node-${g.code}`}
                      className="w-full text-left px-3 py-2 text-sm flex items-center gap-1 bg-gray-50 hover:bg-gray-100 text-gray-800 font-medium"
                    >
                      <span className="text-gray-400">{open ? "▾" : "▸"}</span>
                      <span className="truncate">{g.name}</span>
                      <span
                        data-testid={`tree-count-${g.code}`}
                        className="ml-auto text-xs text-gray-400 tabular-nums"
                      >
                        {g.total}
                      </span>
                    </button>
                    {open && (
                      <ul>
                        {g.objects.map((o) => {
                          const active = o.code === selectedCode;
                          return (
                            <li key={`${g.code}-${o.code}`}>
                              <button
                                type="button"
                                onClick={() => setSelectedCode(o.code)}
                                data-testid={`tree-node-${o.code}`}
                                className={`w-full text-left pl-6 pr-3 py-2 text-sm flex items-center gap-1 ${
                                  active
                                    ? "bg-blue-50 text-blue-700 font-medium border-l-2 border-blue-600"
                                    : "hover:bg-gray-50 text-gray-700 border-l-2 border-transparent"
                                }`}
                              >
                                <span className="truncate">{o.name}</span>
                                <span
                                  data-testid={`tree-count-${o.code}`}
                                  className="ml-auto text-xs text-gray-400 tabular-nums"
                                >
                                  {counts[o.code] ?? 0}
                                </span>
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

          {/* 右侧：可拖拽列表 */}
          <section className="bg-white rounded shadow overflow-hidden flex flex-col min-h-0">
            <div className="px-3 py-2 text-xs font-semibold text-gray-500 bg-gray-50 border-b flex items-center justify-between shrink-0">
              <span>
                {selectedObject ? (
                  <>
                    <span className="text-gray-400">▸</span> {selectedObject.name}
                  </>
                ) : (
                  t("dict.selectObject")
                )}
              </span>
              {list.length > 1 && (
                <span className="text-gray-400 font-normal">{t("dict.dragToSort")}</span>
              )}
            </div>

            {list.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-gray-400">
                {selectedCode ? t("dict.noData") : t("dict.selectObjectFirst")}
              </div>
            )}

            {list.length > 0 && (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={list.map((i) => i.code)}
                  strategy={verticalListSortingStrategy}
                >
                  <ul
                    data-testid={`${String(endpoint)}-list`}
                    className="flex-1 overflow-y-auto"
                  >
                    {list.map((item) => (
                      <SortableRow
                        key={item.code}
                        item={item}
                        editDataFn={editDataFn}
                        deleteDataFn={deleteDataFn}
                        onEdit={openEdit}
                        onDelete={(it) => setDeleteTarget(it)}
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            )}
          </section>
        </div>
      )}

      <ConfirmModal
        open={formOpen}
        title={t(editing ? "dict.dialog.edit" : "dict.dialog.create", {
          entity: t(ENTITY_KEY[endpoint]),
        })}
        widthClass="w-[768px]"
        message={
          <div className="space-y-3 text-left text-sm">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {t("dict.objectField")}
              </label>
              <select
                value={formObject}
                onChange={(e) => setFormObject(e.target.value)}
                disabled={Boolean(editing)}
                className="w-full border rounded px-2 py-1.5 disabled:bg-gray-100"
              >
                {objects.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {t("dict.name")}
              </label>
              <input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full border rounded px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {t("dict.remark")}
              </label>
              {/* 2026-12-02 用户指令「备注改成多行，对话框宽一点」——溯源备注长，
                  input 换 textarea 多行 + 弹窗 w-[768px] 加宽 */}
              <textarea
                value={formRemark}
                onChange={(e) => setFormRemark(e.target.value)}
                rows={4}
                className="w-full border rounded px-2 py-1.5 resize-y"
              />
            </div>
          </div>
        }
        confirmText={t("common.save")}
        loading={saving}
        onConfirm={handleSave}
        onCancel={() => setFormOpen(false)}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={t("dict.deleteTitle")}
        message={t("dict.deleteMessage", { name: deleteTarget?.name ?? "" })}
        confirmText={t("common.confirm")}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/** 拖拽行：左把手 + 排序号 + 名称 + 备注 + 操作 */
function SortableRow({
  item,
  editDataFn,
  deleteDataFn,
  onEdit,
  onDelete,
}: {
  item: DictItem;
  editDataFn?: string;
  deleteDataFn?: string;
  onEdit: (item: DictItem) => void;
  onDelete: (item: DictItem) => void;
}) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({
      id: item.code,
    });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  return (
    <li
      ref={setNodeRef}
      style={style}
      data-testid={`row-${item.code}`}
      className={`flex items-center border-b last:border-b-0 px-3 py-2 text-sm bg-white ${
        isDragging ? "shadow-md z-10 relative" : "hover:bg-gray-50"
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t("dict.dragHandle")}
        data-testid={`drag-handle-${item.code}`}
        className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-600 mr-2 select-none"
      >
        ⋮⋮
      </button>
      <span
        className="w-12 text-center text-xs text-gray-500 tabular-nums"
        data-testid={`sort-${item.code}`}
      >
        {item.sortOrder ?? "-"}
      </span>
      <span className="flex-1 truncate">{item.name}</span>
      <span className="flex-1 text-gray-500 truncate text-xs">{item.remark ?? ""}</span>
      <div className="space-x-2">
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

export default CategoryDictList;
