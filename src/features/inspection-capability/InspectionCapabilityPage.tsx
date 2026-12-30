"use client";
// REF src/features/inspection-capability/InspectionCapabilityPage.tsx 移植。
// 差异：react-router useParams → props（Next.js App Router 路由壳传 resource）；
// apiClient → @/api/legacy-client + API_ROUTES；类型从 @/types/inspection 取。
// standards 状态列 msw seeds 无 status 字段，回退 '-'（REF 有 status 枚举）。
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { apiClient, API_ROUTES } from "@/api/legacy-client";
import type {
  InspectionSpecialty,
  InspectionObject,
  InspectionParameter,
  InspectionStandard,
} from "@/types/inspection";
import { InspectionCapabilityFormModal } from "./InspectionCapabilityFormModal";
import { SpecialtyObjectTree } from "./SpecialtyObjectTree";
import type { TreeGroup } from "./SpecialtyObjectTree";
import { ConfirmModal } from "@/components/ConfirmModal";
import { PageLoading } from "@/components/app/page-loading";
import { pickI18n } from "@/i18n/pick-i18n";
import { useI18n } from "@/i18n/use-i18n";

const PAGE_SIZE = 50;
// rules 域直连（终审修2）：standards/parameters 两页一次拉全量（rules 契约
// page/pageSize 仅回显不切片），翻页/筛选在客户端做——取数形状照 T5 三组件。
const BIG_PAGE = "10000";
// 参数页左树「未分类」兜底组 code（无任何专项归属的项目归此组；
// 项目页不设——该页网格是服务端真切片，未关联项目无服务端过滤参数）
const UNLINKED_GROUP = "__unlinked";

/** junction link 行（留驻 5201 的三类 + 直连 rules 的 standard-parameter 共用形状）。 */
interface LinkRow {
  inspectionSpecialtyCode?: string;
  inspectionObjectCode?: string;
  inspectionParameterCode?: string;
  inspectionStandardCode?: string;
}

/** 值反查：link[from]=value 的行收集 link[to] 编码集合。 */
function codesVia(
  links: LinkRow[],
  from: keyof LinkRow,
  to: keyof LinkRow,
  value: string,
): Set<string> {
  const out = new Set<string>();
  for (const l of links) {
    if (l[from] === value && l[to]) out.add(String(l[to]));
  }
  return out;
}

/** 集合反查（两跳第二跳）：link[from] ∈ allowed 的行收集 link[to]。 */
function codesViaSet(
  links: LinkRow[],
  from: keyof LinkRow,
  to: keyof LinkRow,
  allowed: Set<string>,
): Set<string> {
  const out = new Set<string>();
  for (const l of links) {
    if (allowed.has(String(l[from] ?? "")) && l[to]) out.add(String(l[to]));
  }
  return out;
}

/** 聚合列客户端拼装（老 wrapDict fillAggregates 语义逐字对齐）：link 行序去重 +
 * name 缺失回落 code + 全角逗号 join（names 给 code→name 映射）。 */
function aggColumn(
  links: LinkRow[],
  self: keyof LinkRow,
  other: keyof LinkRow,
  names: Record<string, string>,
): Record<string, string> {
  const bySelf: Record<string, string> = {};
  const seen: Record<string, Set<string>> = {};
  for (const l of links) {
    const s = String(l[self] ?? "");
    const o = String(l[other] ?? "");
    if (!s || !o) continue;
    seen[s] ??= new Set();
    if (seen[s].has(o)) continue;
    seen[s].add(o);
    const label = names[o] ?? o;
    bySelf[s] = bySelf[s] ? `${bySelf[s]}，${label}` : label;
  }
  return bySelf;
}

type ResourceKey = "specialties" | "objects" | "parameters" | "standards";

const TITLES: Record<ResourceKey, string> = {
  specialties: "cap.specialty",
  objects: "cap.object",
  parameters: "cap.parameter",
  standards: "cap.standard",
};

const CREATE_LABELS: Record<ResourceKey, string> = {
  specialties: "capList.create.specialties",
  objects: "capList.create.objects",
  parameters: "capList.create.parameters",
  standards: "capList.create.standards",
};

/** REF PATHS 键 → lab-msw 路由（API_ROUTES 查表；键集合封闭，必有命中）。 */
const ROUTES: Record<ResourceKey, string> = {
  specialties: API_ROUTES["/inspection-specialties"],
  objects: API_ROUTES["/inspection-objects"],
  parameters: API_ROUTES["/inspection-parameters"],
  standards: API_ROUTES["/inspection-standards"],
};

const FN_ID: Record<ResourceKey, string> = {
  specialties: "M06.F01.I01",
  objects: "M06.F02.I01",
  parameters: "M06.F03.I01",
  standards: "M06.F04.I01",
};

const FN_CREATE: Record<ResourceKey, string> = {
  specialties: "M06.F01.I02", // @entry M06.F01.I02 新建/编辑专项按钮（页面顶部"新建专项"+ 行内"编辑"）
  objects: "M06.F02.I02", // @entry M06.F02.I02 新建/编辑项目按钮
  parameters: "M06.F03.I02", // @entry M06.F03.I02 新建/编辑参数按钮
  standards: "M06.F04.I02", // @entry M06.F04.I02 新建/编辑标准按钮
};

const FN_DELETE: Record<ResourceKey, string> = {
  specialties: "M06.F01.I04", // @entry M06.F01.I04 删除专项按钮（行内"删除"，触发 ConfirmModal）
  objects: "M06.F02.I04", // @entry M06.F02.I04 删除项目按钮（悬空 I11 收口 2026-11-10 人裁：按钮指后端 op，F01.I04 同款）
  parameters: "M06.F03.I04", // @entry M06.F03.I04 删除参数按钮
  standards: "M06.F04.I04", // @entry M06.F04.I04 删除标准按钮（悬空 I09 收口同上）
};

interface ResourceState {
  items: Array<
    InspectionSpecialty | InspectionObject | InspectionParameter | InspectionStandard
  >;
  total: number;
  loading: boolean;
  error: string | null;
}

/** rules 域两页（standards/parameters）的客户端适配数据面：junction links 全量
 * 集合（留驻 5201 三类 + standard-parameter 直连 rules）+ 聚合列 name 映射 +
 * parameters 页标准下拉源。与主列表同一 load 周期拉取（保存/删除后随之刷新）。 */
interface RulesDictData {
  specObjLinks: LinkRow[];
  objStdLinks: LinkRow[];
  objParamLinks: LinkRow[];
  stdParamLinks: LinkRow[];
  /** standards 页=参数 code→name / parameters 页=项目 code→name（兜底 code 用） */
  nameByCode: Record<string, string>;
  /** 聚合列 name 的孪生字典（refdata-i18n 收口：渲染派生时 pickI18n） */
  nameI18nByCode: Record<string, Record<string, string>>;
  /** parameters 页标准下拉源（全量，按 objectFilter 客户端收窄） */
  standardsAll: InspectionStandard[];
  /** parameters 页左树叶源（项目全量，2026-12-02 左树两级化） */
  objectsAll: InspectionObject[];
}

const EMPTY_RULES_DICT: RulesDictData = {
  specObjLinks: [],
  objStdLinks: [],
  objParamLinks: [],
  stdParamLinks: [],
  nameByCode: {},
  nameI18nByCode: {},
  standardsAll: [],
  objectsAll: [],
};

function rowId(item: ResourceState["items"][number]): string {
  return (item as { id: string }).id;
}

function isOfficialRow(key: ResourceKey, item: ResourceState["items"][number]): boolean {
  if (key === "specialties" || key === "objects")
    return (item as { isOfficial?: boolean }).isOfficial === true;
  if (key === "parameters")
    return (item as { sourceType?: string }).sourceType === "official";
  return (item as { sourceDocumentId?: string }).sourceDocumentId != null;
}

export interface InspectionCapabilityPageProps {
  resource?: ResourceKey;
}

const STANDARD_STATUS_KEYS: Record<string, string> = {
  active: "capList.standardStatus.active",
  superseded: "capList.standardStatus.superseded",
  draft: "capList.standardStatus.draft",
};

interface AggRow {
  code: string;
  name: string;
  nameI18n?: Record<string, string>;
  officialNo?: string;
  enabled?: boolean;
  sourceType?: string;
  status?: string;
  unit?: string;
  unitI18n?: Record<string, string>;
  parameterNames?: string;
  standardCodes?: string;
  objectNames?: string;
}

interface Column {
  header: string;
  cell: (i: AggRow) => ReactNode;
}

const codeCell = (i: AggRow): ReactNode => (
  <span className="font-mono text-xs">{i.code}</span>
);
const aggCell = (v?: string): ReactNode => (
  <span className="text-xs text-gray-500 line-clamp-2 inline-block max-w-75 wrap-break-word align-top">
    {v && v.length > 0 ? v : "-"}
  </span>
);

type Translate = (key: string, params?: Record<string, string | number>) => string;

function buildColumns(t: Translate, locale: string): Record<ResourceKey, Column[]> {
  const enabledCell = (i: AggRow) =>
    t(i.enabled ? "capList.status.enabled" : "capList.status.disabled");
  return {
    specialties: [
      { header: t("cap.field.code"), cell: codeCell },
      // refdata-i18n ①数据孪生消费点：name 列经 pickI18n 按当前 locale 取值
      { header: t("cap.field.name"), cell: (i) => pickI18n(i.name, i.nameI18n, locale) },
      { header: t("cap.field.status"), cell: enabledCell },
    ],
    objects: [
      { header: t("cap.field.code"), cell: codeCell },
      // refdata-i18n ①数据孪生消费点（Task 14 收口：objects 专属列组同接）
      { header: t("cap.field.name"), cell: (i) => pickI18n(i.name, i.nameI18n, locale) },
      { header: t("cap.parameter"), cell: (i) => aggCell(i.parameterNames) },
      { header: t("cap.standard"), cell: (i) => aggCell(i.standardCodes) },
      { header: t("cap.field.status"), cell: enabledCell },
    ],
    parameters: [
      { header: t("cap.field.code"), cell: codeCell },
      // refdata-i18n ①数据孪生消费点（Task 14 收口：专属列组补接，react 正典同款）
      { header: t("cap.field.name"), cell: (i) => pickI18n(i.name, i.nameI18n, locale) },
      {
        header: t("cap.field.unit"),
        cell: (i) => (i.unit ? pickI18n(i.unit, i.unitI18n, locale) : "-"),
      },
      { header: t("cap.object"), cell: (i) => aggCell(i.objectNames) },
      { header: t("cap.standard"), cell: (i) => aggCell(i.standardCodes) },
    ],
    standards: [
      { header: t("cap.field.code"), cell: codeCell },
      // refdata-i18n ①数据孪生消费点（Task 14 收口：专属列组补接）
      { header: t("cap.field.name"), cell: (i) => pickI18n(i.name, i.nameI18n, locale) },
      {
        header: t("cap.field.status"),
        cell: (i) => {
          const k = STANDARD_STATUS_KEYS[i.status ?? ""];
          return k ? t(k) : (i.status ?? "-");
        },
      },
      { header: t("cap.parameter"), cell: (i) => aggCell(i.parameterNames) },
    ],
  };
}

export function InspectionCapabilityPage(props: InspectionCapabilityPageProps = {}) {
  const { t, locale } = useI18n();
  const key = (props.resource ?? "specialties") as ResourceKey;
  const [state, setState] = useState<ResourceState>({
    items: [],
    total: 0,
    loading: true,
    error: null,
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ResourceState["items"][number] | null>(null);
  const [deleting, setDeleting] = useState<ResourceState["items"][number] | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [specialtyFilter, setSpecialtyFilter] = useState("");
  const [specialtyOptions, setSpecialtyOptions] = useState<InspectionSpecialty[]>([]);
  const [objectFilter, setObjectFilter] = useState("");
  const [standardFilter, setStandardFilter] = useState("");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [objectOptions, setObjectOptions] = useState<InspectionObject[]>([]);
  // rules 域两页客户端适配数据面（standards/parameters；specialties/objects 不用）
  const [rulesDict, setRulesDict] = useState<RulesDictData>(EMPTY_RULES_DICT);
  // objects 页左树源（2026-12-02 检测专项导航+计数）：项目全量 + 专项↔项目关联
  const [treeObjects, setTreeObjects] = useState<InspectionObject[]>([]);
  const [treeLinks, setTreeLinks] = useState<LinkRow[]>([]);

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    setDeleteError(null);
    try {
      await apiClient.delete(`${ROUTES[key]}/${rowId(deleting)}`);
      setDeleting(null);
      load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "common.deleteFailed";
      setDeleteError(msg);
    } finally {
      setDeletingBusy(false);
    }
  };

  // standards/parameters 两页直连 rules（终审修2）：rules 实现「无 junction 反查
  // 过滤 / 无聚合列 / 不切片」，三项全在客户端补——全量拉取（page:1+BIG_PAGE）+
  // 借留驻 links 端点（specialty-object / object-standard / object-parameter 落
  // 5201；standard-parameter 随前缀表直连 rules）取 junction 全量集合，筛选/
  // 聚合列/切片在渲染层派生。路径 (a)（rules 补 junction 反查）涉 shared 契约
  // ADR-0029 人批，禁做（parked 另批）。
  const isRulesDict = key === "standards" || key === "parameters";

  const load = () => {
    const controller = new AbortController();
    // REQ-2026-040：首载与 refetch 一视同仁——门控写 loading 真值，refetch
    //（筛选/翻页/搜索）期间数据区翻到 PageLoading，旧行不可见（B6 保旧行为已翻转）
    setState((prev) => ({ ...prev, loading: true, error: null }));
    if (isRulesDict) {
      // 主列表全量（keyword rules 侧支持，仍走服务端；junction 过滤参数不再发）
      const mainParams: Record<string, string> = {
        page: "1",
        pageSize: BIG_PAGE,
      };
      if (keyword.trim()) mainParams.keyword = keyword.trim();
      const linksOf = (r: { items?: unknown }) =>
        Array.isArray(r?.items) ? (r.items as LinkRow[]) : [];
      const listAll = <T,>(url: string) =>
        apiClient
          .get<{ items: T[] }>(url, { signal: controller.signal })
          .then((res) => (Array.isArray(res.data?.items) ? res.data.items : []));
      const linkAll = (url: string) =>
        apiClient
          .get<{ items: LinkRow[] }>(url, { signal: controller.signal })
          .then((res) => linksOf(res.data));
      const mainP = apiClient.get<{
        items: ResourceState["items"];
        total: number;
      }>(ROUTES[key], { params: mainParams, signal: controller.signal });
      const specObjP = linkAll(API_ROUTES["/inspection-specialty-objects"]);
      const objStdP = linkAll(API_ROUTES["/inspection-object-standards"]);
      const stdParamP = linkAll(API_ROUTES["/inspection-standard-parameters"]);
      const failLoad = (err: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          items: [],
          total: 0,
          loading: false,
          error: err instanceof Error ? err.message : "common.loadFailed",
        });
      };
      const malformed = () => {
        setRulesDict(EMPTY_RULES_DICT);
        setState({
          items: [],
          total: 0,
          loading: false,
          error: "capList.error.malformed",
        });
      };
      if (key === "standards") {
        // 聚合列参数名映射：standard-parameter links + 参数主表全量
        Promise.all([
          mainP,
          specObjP,
          objStdP,
          stdParamP,
          listAll<{
            code: string;
            name: string;
            nameI18n?: Record<string, string>;
          }>(ROUTES.parameters),
        ])
          .then(([main, specObjLinks, objStdLinks, stdParamLinks, parameters]) => {
            if (!Array.isArray(main.data?.items)) return malformed();
            setRulesDict({
              specObjLinks,
              objStdLinks,
              objParamLinks: [],
              stdParamLinks,
              nameByCode: Object.fromEntries(
                parameters.map((p) => [String(p.code), String(p.name)]),
              ),
              nameI18nByCode: Object.fromEntries(
                parameters.map((p) => [String(p.code), p.nameI18n ?? {}]),
              ),
              standardsAll: [],
              objectsAll: [],
            });
            setState({
              items: main.data.items,
              total: main.data.items.length,
              loading: false,
              error: null,
            });
          })
          .catch(failLoad);
      } else {
        // 项目名映射（objectNames 聚合）+ 标准下拉源（按 objectFilter 收窄）
        Promise.all([
          mainP,
          specObjP,
          objStdP,
          linkAll(API_ROUTES["/inspection-object-parameters"]),
          stdParamP,
          listAll<InspectionObject>(ROUTES.objects),
          listAll<InspectionStandard>(ROUTES.standards),
        ])
          .then(
            ([
              main,
              specObjLinks,
              objStdLinks,
              objParamLinks,
              stdParamLinks,
              objects,
              standardsAll,
            ]) => {
              if (!Array.isArray(main.data?.items)) return malformed();
              setRulesDict({
                specObjLinks,
                objStdLinks,
                objParamLinks,
                stdParamLinks,
                nameByCode: Object.fromEntries(
                  objects.map((o) => [String(o.code), String(o.name)]),
                ),
                nameI18nByCode: Object.fromEntries(
                  objects.map((o) => [
                    String(o.code),
                    (o.nameI18n ?? {}) as Record<string, string>,
                  ]),
                ),
                standardsAll,
                objectsAll: objects,
              });
              setState({
                items: main.data.items,
                total: main.data.items.length,
                loading: false,
                error: null,
              });
            },
          )
          .catch(failLoad);
      }
      return () => controller.abort();
    }
    const params: {
      page: number;
      pageSize: string;
      keyword?: string;
      inspectionSpecialtyCode?: string;
    } = {
      page,
      pageSize: String(PAGE_SIZE),
    };
    if (keyword.trim()) params.keyword = keyword.trim();
    if (key === "objects" && specialtyFilter)
      params.inspectionSpecialtyCode = specialtyFilter;
    apiClient
      .get<{ items: ResourceState["items"]; total: number }>(ROUTES[key], {
        params,
        signal: controller.signal,
      })
      .then((res) =>
        setState({
          items: Array.isArray(res.data?.items) ? res.data.items : [],
          total: typeof res.data?.total === "number" ? res.data.total : 0,
          loading: false,
          error: Array.isArray(res.data?.items) ? null : "capList.error.malformed",
        }),
      )
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          items: [],
          total: 0,
          loading: false,
          error: err instanceof Error ? err.message : "common.loadFailed",
        });
      });
    return () => controller.abort();
  };

  // 非 rules 域（specialties/objects）：留驻 5201 路由，服务端过滤/切片/聚合不变，
  // 翻页触发 refetch。
  useEffect(
    () => {
      if (isRulesDict) return;
      return load();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load 每次渲染重建，刻意不入依赖；其内部自管 AbortController 清理
    [key, specialtyFilter, objectFilter, standardFilter, keyword, page],
  );

  // rules 域两页：翻页纯客户端切片零请求（page 不入依赖）；筛选/搜索仍触发
  // refetch（links/名称映射随之刷新）。
  useEffect(
    () => {
      if (!isRulesDict) return;
      return load();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 同上
    [key, specialtyFilter, objectFilter, standardFilter, keyword],
  );

  // 专项下拉选项（objects/standards/parameters，专项页本身不需要筛专项）
  useEffect(() => {
    if (key === "specialties") {
      setSpecialtyOptions([]);
      return;
    }
    const controller = new AbortController();
    apiClient
      .get<{ items: InspectionSpecialty[] }>(ROUTES.specialties, {
        params: { page: 1, pageSize: "100" },
        signal: controller.signal,
      })
      .then((res) =>
        setSpecialtyOptions(Array.isArray(res.data?.items) ? res.data.items : []),
      )
      .catch(() => {
        /* 下拉加载失败不阻塞主列表 */
      });
    return () => controller.abort();
  }, [key]);

  // 项目下拉选项（standards/parameters，按选中专项过滤）
  useEffect(() => {
    if (key !== "standards" && key !== "parameters") {
      setObjectOptions([]);
      return;
    }
    const controller = new AbortController();
    const params: {
      page: number;
      pageSize: string;
      inspectionSpecialtyCode?: string;
    } = { page: 1, pageSize: "200" };
    if (specialtyFilter) params.inspectionSpecialtyCode = specialtyFilter;
    apiClient
      .get<{ items: InspectionObject[] }>(ROUTES.objects, {
        params,
        signal: controller.signal,
      })
      .then((res) =>
        setObjectOptions(Array.isArray(res.data?.items) ? res.data.items : []),
      )
      .catch(() => {});
    return () => controller.abort();
  }, [key, specialtyFilter]);

  // objects 页左树源并行拉取（项目全量 BIG_PAGE 防计数截断 + 关联全量）。
  // 树是辅助导航非门控数据——失败软降级为空树，网格主链路不受阻。
  useEffect(() => {
    if (key !== "objects") {
      setTreeObjects([]);
      setTreeLinks([]);
      return;
    }
    const controller = new AbortController();
    Promise.all([
      apiClient.get<{ items: InspectionObject[] }>(ROUTES.objects, {
        params: { page: 1, pageSize: BIG_PAGE },
        signal: controller.signal,
      }),
      apiClient.get<{ items: LinkRow[] }>(API_ROUTES["/inspection-specialty-objects"], {
        signal: controller.signal,
      }),
    ])
      .then(([objRes, linkRes]) => {
        setTreeObjects(Array.isArray(objRes.data?.items) ? objRes.data.items : []);
        setTreeLinks(Array.isArray(linkRes.data?.items) ? linkRes.data.items : []);
      })
      .catch(() => {
        /* 软降级：树源失败清空树，不拦主列表 */
      });
    return () => controller.abort();
  }, [key]);

  // —— 左树（2026-12-02 两页指令）：分组/计数派生 + 点击过滤 ——
  // objects 页：专项一级导航，计数=关联项目数（归属=specialty-object 关联，
  // 无关联回退项目自带 inspectionSpecialtyCode；不设「未分类」——该页网格是
  // 5201 服务端真切片，未关联项目无服务端过滤参数，客户端过滤只能盖当前页）。
  // parameters 页：专项→项目两级树，叶计数=挂链参数数（link 行去重），
  // 父=子叶之和，无任何归属项目落「未分类」兜底组（rules 直连客户端过滤可覆盖）。
  const showTree = key === "objects" || key === "parameters";
  const handleTreeSpecialty = (code: string) => {
    setSpecialtyFilter((prev) => (prev === code ? "" : code));
    setObjectFilter("");
    setStandardFilter("");
    setPage(1);
  };
  const handleTreeObject = (code: string) => {
    setObjectFilter((prev) => (prev === code ? "" : code));
    setStandardFilter("");
    setPage(1);
  };
  const treeGroups: TreeGroup[] = [];
  const treeUnlinkedObjCodes = new Set<string>();
  const groupObjectsBySpecialty = (
    objs: InspectionObject[],
    links: LinkRow[],
  ): { bySp: Map<string, InspectionObject[]>; unlinked: InspectionObject[] } => {
    const spCodes = new Set(specialtyOptions.map((s) => s.code));
    const bySp = new Map<string, InspectionObject[]>();
    for (const s of specialtyOptions) bySp.set(s.code, []);
    const unlinked: InspectionObject[] = [];
    for (const o of objs) {
      const linked = new Set(
        links
          .filter((l) => l.inspectionObjectCode === o.code)
          .map((l) => String(l.inspectionSpecialtyCode ?? ""))
          .filter((c) => spCodes.has(c)),
      );
      if (!linked.size) {
        // 关联表未覆盖时回退对象自带的专项字段（CategoryDictList 同款）
        const own = (o as InspectionObject & { inspectionSpecialtyCode?: string })
          .inspectionSpecialtyCode;
        if (own && spCodes.has(own)) linked.add(own);
      }
      if (!linked.size) {
        unlinked.push(o);
        continue;
      }
      for (const c of linked) bySp.get(c)!.push(o);
    }
    return { bySp, unlinked };
  };
  if (key === "objects") {
    const objs = [...treeObjects].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const { bySp, unlinked } = groupObjectsBySpecialty(objs, treeLinks);
    for (const o of unlinked) treeUnlinkedObjCodes.add(o.code);
    for (const s of specialtyOptions) {
      treeGroups.push({
        code: s.code,
        name: pickI18n(s.name, s.nameI18n, locale),
        total: bySp.get(s.code)?.length ?? 0,
        leaves: [],
      });
    }
  } else if (key === "parameters") {
    const objs = [...rulesDict.objectsAll].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
    );
    const { bySp, unlinked } = groupObjectsBySpecialty(objs, rulesDict.specObjLinks);
    for (const o of unlinked) treeUnlinkedObjCodes.add(o.code);
    // 叶计数=该项目挂链参数数（link 行去重）
    const paramCount: Record<string, number> = {};
    const seenPairs = new Set<string>();
    for (const l of rulesDict.objParamLinks) {
      const oc = String(l.inspectionObjectCode ?? "");
      const pc = String(l.inspectionParameterCode ?? "");
      if (!oc || !pc) continue;
      const pairKey = `${oc}>${pc}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);
      paramCount[oc] = (paramCount[oc] ?? 0) + 1;
    }
    for (const s of specialtyOptions) {
      const leaves = (bySp.get(s.code) ?? []).map((o) => ({
        code: o.code,
        name: pickI18n(o.name, o.nameI18n, locale),
        count: paramCount[o.code] ?? 0,
      }));
      treeGroups.push({
        code: s.code,
        name: pickI18n(s.name, s.nameI18n, locale),
        total: leaves.reduce((sum, l) => sum + l.count, 0),
        leaves,
      });
    }
    if (unlinked.length > 0) {
      const leaves = unlinked.map((o) => ({
        code: o.code,
        name: pickI18n(o.name, o.nameI18n, locale),
        count: paramCount[o.code] ?? 0,
      }));
      treeGroups.push({
        code: UNLINKED_GROUP,
        name: t("capList.uncategorized"),
        total: leaves.reduce((sum, l) => sum + l.count, 0),
        leaves,
      });
    }
  }

  // —— rules 域两页派生面（筛选集 / 聚合列 / 标准下拉 / 客户端切片条带）——
  // 标准∕参数页主列表：junction 反查过滤集（专项两跳 / 项目·标准一跳）
  let derivedItems: ResourceState["items"] = state.items;
  let derivedTotal = state.total;
  let parameterNamesByCode: Record<string, string> = {};
  let objectNamesByCode: Record<string, string> = {};
  let standardCodesByCode: Record<string, string> = {};
  let standardOptions: InspectionStandard[] = [];
  // refdata-i18n 收口：聚合列 name 映射经 pickI18n 按 locale 取孪生值（缺键回基列）
  const localizedNameByCode: Record<string, string> = Object.fromEntries(
    Object.entries(rulesDict.nameByCode).map(([c, n]) => [
      c,
      pickI18n(n, rulesDict.nameI18nByCode[c], locale),
    ]),
  );
  if (isRulesDict) {
    if (key === "standards") {
      const bySpecialty = specialtyFilter
        ? codesViaSet(
            rulesDict.objStdLinks,
            "inspectionObjectCode",
            "inspectionStandardCode",
            codesVia(
              rulesDict.specObjLinks,
              "inspectionSpecialtyCode",
              "inspectionObjectCode",
              specialtyFilter,
            ),
          )
        : null;
      const byObject = objectFilter
        ? codesVia(
            rulesDict.objStdLinks,
            "inspectionObjectCode",
            "inspectionStandardCode",
            objectFilter,
          )
        : null;
      parameterNamesByCode = aggColumn(
        rulesDict.stdParamLinks,
        "inspectionStandardCode",
        "inspectionParameterCode",
        localizedNameByCode,
      );
      derivedItems = state.items.filter((it) => {
        const code = String((it as { code: string }).code);
        return (
          (!bySpecialty || bySpecialty.has(code)) && (!byObject || byObject.has(code))
        );
      });
    } else {
      // 「未分类」专项（__unlinked）连通集=未归属项目的挂链参数
      const bySpecialty = specialtyFilter
        ? specialtyFilter === UNLINKED_GROUP
          ? codesViaSet(
              rulesDict.objParamLinks,
              "inspectionObjectCode",
              "inspectionParameterCode",
              treeUnlinkedObjCodes,
            )
          : codesViaSet(
              rulesDict.objParamLinks,
              "inspectionObjectCode",
              "inspectionParameterCode",
              codesVia(
                rulesDict.specObjLinks,
                "inspectionSpecialtyCode",
                "inspectionObjectCode",
                specialtyFilter,
              ),
            )
        : null;
      const byObject = objectFilter
        ? codesVia(
            rulesDict.objParamLinks,
            "inspectionObjectCode",
            "inspectionParameterCode",
            objectFilter,
          )
        : null;
      const byStandard = standardFilter
        ? codesVia(
            rulesDict.stdParamLinks,
            "inspectionStandardCode",
            "inspectionParameterCode",
            standardFilter,
          )
        : null;
      objectNamesByCode = aggColumn(
        rulesDict.objParamLinks,
        "inspectionParameterCode",
        "inspectionObjectCode",
        localizedNameByCode,
      );
      standardCodesByCode = aggColumn(
        rulesDict.stdParamLinks,
        "inspectionParameterCode",
        "inspectionStandardCode",
        {},
      );
      derivedItems = state.items.filter((it) => {
        const code = String((it as { code: string }).code);
        return (
          (!bySpecialty || bySpecialty.has(code)) &&
          (!byObject || byObject.has(code)) &&
          (!byStandard || byStandard.has(code))
        );
      });
      // 标准下拉按选中项目过滤：object-standard links 一跳反查（老服务端
      // inspectionObjectCode 过滤参数的客户端等价）
      standardOptions = objectFilter
        ? rulesDict.standardsAll.filter((s) =>
            codesVia(
              rulesDict.objStdLinks,
              "inspectionObjectCode",
              "inspectionStandardCode",
              objectFilter,
            ).has(s.code),
          )
        : rulesDict.standardsAll;
    }
    derivedTotal = derivedItems.length;
  }
  // 客户端切片条带（rules 不切片语义适配；非 rules 域两页 items 即当前页）
  const pageItems = isRulesDict
    ? derivedItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    : state.items;
  // 聚合列在渲染层补（服务端/rules 响应均不带）
  const viewRows: ResourceState["items"] = isRulesDict
    ? pageItems.map((item) => {
        const code = String((item as { code: string }).code);
        return key === "standards"
          ? { ...item, parameterNames: parameterNamesByCode[code] ?? "" }
          : {
              ...item,
              objectNames: objectNamesByCode[code] ?? "",
              standardCodes: standardCodesByCode[code] ?? "",
            };
      })
    : pageItems;
  const totalPages = Math.max(
    1,
    Math.ceil((isRulesDict ? derivedTotal : state.total) / PAGE_SIZE),
  );

  // REQ-2026-040：chrome（标题/筛选工具栏）可先渲染，数据区（表格+分页）由
  // loading 真值门控——首载与 refetch 期间一律 PageLoading；error 分支在其之前
  const columns = buildColumns(t, locale);
  return (
    <div className="space-y-4" data-fn={FN_ID[key]}>
      <header className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">{t(TITLES[key])}</h2>
        <div className="flex items-center gap-2">
          <input
            aria-label={t("common.search")}
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
            placeholder={t("capList.searchPlaceholder")}
            className="px-2 py-1.5 text-sm border rounded"
          />
          {key !== "specialties" && (
            <select
              aria-label={t("capList.filter.specialty")}
              value={specialtyFilter}
              onChange={(e) => {
                setSpecialtyFilter(e.target.value);
                setObjectFilter("");
                setStandardFilter("");
                setPage(1);
              }}
              className="px-2 py-1.5 text-sm border rounded"
            >
              <option value="">{t("capList.filter.allSpecialties")}</option>
              {specialtyOptions.map((s) => (
                <option key={s.code} value={s.code}>
                  {pickI18n(s.name, s.nameI18n, locale)}
                </option>
              ))}
            </select>
          )}
          {(key === "standards" || key === "parameters") && (
            <select
              aria-label={t("capList.filter.object")}
              value={objectFilter}
              onChange={(e) => {
                setObjectFilter(e.target.value);
                setStandardFilter("");
                setPage(1);
              }}
              className="px-2 py-1.5 text-sm border rounded"
            >
              <option value="">{t("capList.filter.allObjects")}</option>
              {objectOptions.map((o) => (
                <option key={o.code} value={o.code}>
                  {pickI18n(o.name, o.nameI18n, locale)}
                </option>
              ))}
            </select>
          )}
          {key === "parameters" && (
            <select
              aria-label={t("capList.filter.standard")}
              value={standardFilter}
              onChange={(e) => {
                setStandardFilter(e.target.value);
                setPage(1);
              }}
              className="px-2 py-1.5 text-sm border rounded"
            >
              <option value="">{t("capList.filter.allStandards")}</option>
              {standardOptions.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            data-fn={FN_CREATE[key]}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            {t(CREATE_LABELS[key])}
          </button>
        </div>
      </header>
      {state.error && (
        <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
          {t(state.error)}
        </div>
      )}
      {state.loading ? (
        <PageLoading />
      ) : (
        <div
          className={
            showTree ? "grid grid-cols-[240px_1fr] gap-4 items-start" : "contents"
          }
        >
          {showTree && (
            <SpecialtyObjectTree
              title={
                key === "objects"
                  ? t("capList.tree.specialtyOnly")
                  : t("capList.tree.specialtyAndObject")
              }
              groups={treeGroups}
              emptyText={t("capList.tree.emptySpecialty")}
              selectedSpecialty={specialtyFilter}
              selectedObject={key === "parameters" ? objectFilter : undefined}
              onSpecialty={handleTreeSpecialty}
              onObject={key === "parameters" ? handleTreeObject : undefined}
            />
          )}
          <div className={showTree ? "space-y-4 min-w-0" : "contents"}>
            <div className="bg-white rounded shadow overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    {columns[key].map((c) => (
                      <th key={c.header} className="px-4 py-2 text-left">
                        {c.header}
                      </th>
                    ))}
                    <th className="px-4 py-2 text-left">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {viewRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={columns[key].length + 1}
                        className="px-4 py-8 text-center text-gray-400"
                      >
                        {t("common.noData")}
                      </td>
                    </tr>
                  )}
                  {viewRows.map((item) => (
                    <tr
                      key={(item as { code: string }).code}
                      className="border-t hover:bg-gray-50"
                    >
                      {columns[key].map((c) => (
                        <td key={c.header} className="px-4 py-2 align-top">
                          {c.cell(item as AggRow)}
                        </td>
                      ))}
                      <td className="px-4 py-2 text-xs whitespace-nowrap align-top">
                        <button
                          type="button"
                          onClick={() => setEditing(item)}
                          data-fn={FN_CREATE[key]}
                          aria-label={t("capList.editAria", {
                            id: (item as { code: string }).code,
                          })}
                          className="text-blue-600 hover:underline disabled:opacity-40 mr-3"
                        >
                          {t("common.edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleting(item);
                            setDeleteError(null);
                          }}
                          data-fn={FN_DELETE[key]}
                          aria-label={t("capList.deleteAria", {
                            id: (item as { code: string }).code,
                          })}
                          disabled={isOfficialRow(key, item)}
                          className="text-red-600 hover:underline disabled:opacity-40"
                        >
                          {t("common.delete")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between text-sm text-gray-600">
              <span>
                {t("common.totalCount", {
                  total: isRulesDict ? derivedTotal : state.total,
                })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={t("common.previousPage")}
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2 py-1 border rounded disabled:opacity-40"
                >
                  {t("common.previousPage")}
                </button>
                <span>{t("common.pageOf", { page, totalPages })}</span>
                <button
                  type="button"
                  aria-label={t("common.nextPage")}
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2 py-1 border rounded disabled:opacity-40"
                >
                  {t("common.nextPage")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <InspectionCapabilityFormModal
        resource={key}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => load()}
      />
      <InspectionCapabilityFormModal
        resource={key}
        open={editing !== null}
        editing={editing ? { id: rowId(editing), ...(editing as object) } : null}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          load();
        }}
      />
      <ConfirmModal
        open={deleting !== null}
        title={t("capList.delete.title", { name: t(TITLES[key]) })}
        message={
          <>
            {t("capList.delete.message", {
              code: (deleting as { code?: string } | null)?.code ?? "",
            })}
            {deleteError && (
              <div role="alert" className="mt-2 text-red-600">
                {t(deleteError)}
              </div>
            )}
          </>
        }
        loading={deletingBusy}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleting(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}

export default InspectionCapabilityPage;
