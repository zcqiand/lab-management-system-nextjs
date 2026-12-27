"use client";

// M04.F08 等级维护 — CategoryDictList endpoint=/grades（saas 菜单 m-grades）
import { CategoryDictList } from "@/features/dicts/CategoryDictList";
import { useI18n } from "@/i18n/use-i18n";

export default function Page() {
  const { t } = useI18n();
  return (
    <CategoryDictList
      endpoint="/grades"
      title={t("dict.grades.title")}
      dataFn="M04.F08.I01"
      createDataFn="M04.F08.I02"
      editDataFn="M04.F08.I03"
      deleteDataFn="M04.F08.I04"
    />
  );
}
