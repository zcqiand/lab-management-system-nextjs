"use client";

// M04.F06 型号维护 — CategoryDictList endpoint=/models（saas 菜单 m-models）
import { CategoryDictList } from "@/features/dicts/CategoryDictList";
import { useI18n } from "@/i18n/use-i18n";

export default function Page() {
  const { t } = useI18n();
  return (
    <CategoryDictList
      endpoint="/models"
      title={t("dict.models.title")}
      dataFn="M04.F06.I01"
      createDataFn="M04.F06.I02"
      editDataFn="M04.F06.I03"
      deleteDataFn="M04.F06.I04"
    />
  );
}
