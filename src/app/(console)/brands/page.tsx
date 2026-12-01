"use client";

// M04.F09 牌号维护 — CategoryDictList endpoint=/brands（saas 菜单 m-brands）
import { CategoryDictList } from "@/features/dicts/CategoryDictList";

export default function Page() {
  return (
    <CategoryDictList
      endpoint="/brands"
      title="牌号维护"
      dataFn="M04.F09.I01"
      createDataFn="M04.F09.I02"
      editDataFn="M04.F09.I03"
      deleteDataFn="M04.F09.I04"
    />
  );
}
