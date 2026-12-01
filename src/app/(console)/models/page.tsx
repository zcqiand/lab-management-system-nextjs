"use client";

// M04.F06 型号维护 — CategoryDictList endpoint=/models（saas 菜单 m-models）
import { CategoryDictList } from "@/features/dicts/CategoryDictList";

export default function Page() {
  return (
    <CategoryDictList
      endpoint="/models"
      title="型号维护"
      dataFn="M04.F06.I01"
      createDataFn="M04.F06.I02"
      editDataFn="M04.F06.I03"
      deleteDataFn="M04.F06.I04"
    />
  );
}
