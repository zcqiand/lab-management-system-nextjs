"use client";

// M04.F09 牌号维护 — CategoryDictList endpoint=/brands（saas 菜单 m-brands）
import { CategoryDictList } from "@/features/dicts/CategoryDictList";
import { useI18n } from "@/i18n/use-i18n";

export default function Page() {
  const { t } = useI18n();
  return (
    <CategoryDictList
      endpoint="/brands"
      title={t("dict.brands.title")}
      dataFn="M04.F09.I01"
      createDataFn="M04.F09.I02"
      editDataFn="M04.F09.I03"
      deleteDataFn="M04.F09.I04"
    />
  );
}
