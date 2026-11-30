# 字体资产（PDF 报告叠印嵌入用）

- `NotoSerifSC-Regular.ttf` — Noto Serif SC Regular（思源宋体）**报告子集**
  （2026-11-30 裁定：GB2312 全集口径 ~3MB 接受，覆盖率优先；精确数值以
  `python scripts/subset-report-font.py` 输出为准，下方硬编码数会随后续扩字漂移）。
  **文件名保持稳定**（ReportPreviewModal 的 CJK_FONT_URL 与预览测试的 fetch mock
  钉死 `/fonts/NotoSerifSC-Regular.ttf`，改名会漂移）——内容已从 14.8MB 全量字体
  替换为 GB2312 全集 + 常用区块子集。
  再生成：`python scripts/subset-report-font.py`
  （fontTools 建库期子集化；原字体真源 `node_modules/@expo-google-fonts/noto-serif-sc/400Regular/`
  的 `NotoSerifSC_400Regular.ttf`，version-lock 钉 0.4.4；字符集 = ASCII + 常用标点 +
  ℃ + 罗马码 + CJK 标点 + ㎡ + 竖排形式 + 全角形式 + GB2312 全集 6763 汉字，7804 码位）。
  版本升级：装新版 devDep → 重跑上述命令 → `npx vitest run tests/features/data-entry/pdfReportRender.test.ts`。
- `NotoSerifSC-OFL.txt` — 字体许可（SIL Open Font License 1.1）。OFL 允许再分发，
  本目录资产入库合规；嵌入 PDF 的字体子集同受 OFL 约束（不影响成品报告分发）。
