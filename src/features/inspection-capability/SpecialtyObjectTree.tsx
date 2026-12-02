"use client";
// 左树导航组件（2026-12-02 用户指令）：检测项目页=检测专项一级导航；
// 检测参数页=检测专项→检测项目两级树。树形/testid 同构 CategoryDictList
// 左树两级化先例（tree-node-<code> / tree-count-<code>）；分组与计数由
// 调用页派生（两页计数语义不同：项目页=关联项目数，参数页=挂链参数数）。
// 交互：点击节点过滤右侧网格（选中再点=清除）；父节点不做折叠展开
//（导航树节点数少，全展开即可——折叠需求出现再补）。

export interface TreeLeaf {
  code: string;
  name: string;
  count: number;
}

export interface TreeGroup {
  code: string;
  name: string;
  /** 父节点计数（子叶之和，或专项一级时的直接计数） */
  total: number;
  leaves: TreeLeaf[];
}

interface Props {
  title: string;
  groups: TreeGroup[];
  emptyText: string;
  selectedSpecialty: string;
  selectedObject?: string;
  onSpecialty: (code: string) => void;
  onObject?: (code: string) => void;
}

export function SpecialtyObjectTree({
  title,
  groups,
  emptyText,
  selectedSpecialty,
  selectedObject,
  onSpecialty,
  onObject,
}: Props) {
  return (
    <aside className="bg-white rounded shadow overflow-hidden flex flex-col min-h-0">
      <div className="px-3 py-2 text-xs font-semibold text-gray-500 bg-gray-50 border-b shrink-0">
        {title}
      </div>
      <ul className="flex-1 overflow-y-auto min-h-0">
        {groups.length === 0 && (
          <li className="px-3 py-4 text-sm text-gray-400 text-center">{emptyText}</li>
        )}
        {groups.map((g) => {
          const groupActive = selectedSpecialty === g.code && !selectedObject;
          return (
            <li key={g.code}>
              <button
                type="button"
                onClick={() => onSpecialty(g.code)}
                data-testid={`tree-node-${g.code}`}
                className={`w-full text-left px-3 py-2 text-sm flex items-center gap-1 font-medium ${
                  groupActive
                    ? "bg-blue-50 text-blue-700 border-l-2 border-blue-600"
                    : "bg-gray-50 hover:bg-gray-100 text-gray-800 border-l-2 border-transparent"
                }`}
              >
                <span className="truncate">{g.name}</span>
                <span
                  data-testid={`tree-count-${g.code}`}
                  className="ml-auto text-xs text-gray-400 tabular-nums"
                >
                  {g.total}
                </span>
              </button>
              {g.leaves.length > 0 && (
                <ul>
                  {g.leaves.map((o) => {
                    const active = selectedObject === o.code;
                    return (
                      <li key={`${g.code}-${o.code}`}>
                        <button
                          type="button"
                          onClick={() => onObject?.(o.code)}
                          data-testid={`tree-node-${o.code}`}
                          className={`w-full text-left pl-6 pr-3 py-2 text-sm flex items-center gap-1 border-l-2 ${
                            active
                              ? "bg-blue-50 text-blue-700 font-medium border-blue-600"
                              : "hover:bg-gray-50 text-gray-700 border-transparent"
                          }`}
                        >
                          <span className="truncate">{o.name}</span>
                          <span
                            data-testid={`tree-count-${o.code}`}
                            className="ml-auto text-xs text-gray-400 tabular-nums"
                          >
                            {o.count}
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
  );
}
