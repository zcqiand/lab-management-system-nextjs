"use client";

// M04.F07 规格维护 — CategoryDictList endpoint=/specifications（saas 菜单 m-specs）
import { CategoryDictList } from "@/features/dicts/CategoryDictList";
import { useI18n } from "@/i18n/use-i18n";

export default function Page() {
  const { t } = useI18n();
  return (
    <CategoryDictList
      endpoint="/specifications"
      title={t("dict.specifications.title")}
      dataFn="M04.F07.I01"
      createDataFn="M04.F07.I02"
      editDataFn="M04.F07.I03"
      deleteDataFn="M04.F07.I04"
    />
  );
}
