// M03.F09.I03（v2 AcroForm 翻案批，任务 9）：
//   coords.json + 背景 PDF → 单件 AcroForm 模板 PDF（版式 + 域一体）。
// coords.json 是建库期中间件（export-template-pdf.mjs 产物），本脚本据它建域后
// 覆写写回 src/data/templates/<basename>.pdf——单件正式件，coords 不分发运行时。
//
// 探针纪律（_work/probe-acroform-v2.mjs 目检过，设计文档 v2 节）：
//   - 先 addToPage（空值）再写值/外观——反序触发内置外观生成，WinAnsi 编 CJK 炸
//   - widget 删 MK /BG /BC（默认白底黑框盖背景表格线）
//   - AP.N 自绘空外观（模板期无值）；运行时逐域按真字宽换行重算 AP.N
//   - 拍平属运行时（flatten updateFieldAppearances:false），建库期不拍平
//
// 用法：node scripts/build-template-fields.mjs <basename>
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PDFArray,
  PDFDocument,
  PDFBool,
  PDFDict,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from "pdf-lib";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const basename = process.argv[2];
if (!basename) {
  console.error("用法：node scripts/build-template-fields.mjs <basename>");
  process.exit(1);
}

const templatesDir = join(root, "src/data/templates");
const pdfPath = join(templatesDir, `${basename}.pdf`);
const coordsPath = join(templatesDir, `${basename}.coords.json`);
for (const p of [pdfPath, coordsPath]) {
  if (!existsSync(p)) {
    console.error(`缺产物：${p}——先跑 export-template-pdf.mjs`);
    process.exit(1);
  }
}

const raw = JSON.parse(readFileSync(coordsPath, "utf8"));
// _meta 是生成端元信息，建域只吃 tag 键；页高留作 cell 模式换算用
const coords = Object.fromEntries(Object.entries(raw).filter(([k]) => k !== "_meta"));
const pageHeight = raw._meta?.pageHeightPt;
if (typeof pageHeight !== "number" || !(pageHeight > 0)) {
  throw new Error("coords.json 缺 _meta.pageHeightPt——cell 模式格底换算必需（禁兜底）");
}

const doc = await PDFDocument.load(readFileSync(pdfPath));
const form = doc.getForm();
const pages = doc.getPages();

// 幂等：模板可能已建过域（标定迭代反复重跑）——先清空既有域再按 coords 重建
for (const existing of form.getFields()) form.removeField(existing);

// 域几何双模式（任务 12 标定）：
//  - cell 模式（表内纯值格，coords 带 height>0 + cellLeft/cellWidth + XML 拓扑
//    row/rowSpan/tableRows + hAlign/vAlign）：Rect 纵向边界从背景 PDF 栅格线定格
//    ——Word COM 的 Information(6) 对右列纯值格系统性上移一格（T12 debug-marker
//    探针定量在案，marker y 只能当窗口 seed 不能当边界）；行合并拓扑来自 docx
//    XML（w:vMerge，PS1 pass e）。widget 打 /CellM /CA /CV（对齐，true=居中），
//    运行时按 Word 单元格对齐语义绘制。coords.y 来自单字符标记行位（PS1 把
//    占位符换成 ¤ 再读：占位符比典型值宽会在窄格自己换行，位置被顶出格顶）。
//  - baseline 模式（表外/表头域，无 height）：首行 baseline 钉 coords.y，
//    Rect 底边容 DEFAULT_MAX_LINES 行——rectY 必须扣 (maxLines−1) 行容量补偿，
//    内核首行 baseline = rectY + (DESCENT + LH·(maxLines−1))·fs，两处同式抵消。
const LINE_HEIGHT = 1.4;
const DEFAULT_MAX_LINES = 2;
const DESCENT = 0.3;
/** marker y 作窗口 seed 的容差：COM 谎报至多一格高（~21pt），给 35pt 上限。 */
const GRID_SEED_TOL = 35;

// ---- 背景 PDF 栅格线提取（Word 导出的表格线 = 精确行/列边界，域几何真源）----
// 解码各页内容流，跟踪 q/Q/cm 矩阵栈与路径算子：m/l 水平段（|Δy|<0.5）/竖直段
// （|Δx|<0.5）与细 re 矩形（高<1.5→横线、宽<1.5→竖线）分别收进横/竖线段表，
// 再按 y（横）/x（竖）聚类合并共线段。
function pageContentTexts(pdfDoc, page) {
  const contents = page.node.Contents();
  const streams = [];
  if (contents == null) return streams;
  const items = contents instanceof PDFArray ? contents.asArray() : [contents];
  for (const item of items) {
    const s = pdfDoc.context.lookup(item);
    if (s instanceof PDFRawStream) {
      streams.push(new TextDecoder("latin1").decode(decodePDFRawStream(s).decode()));
    }
  }
  return streams;
}

function gridlines(pdfDoc, page) {
  const segs = []; // 水平 {y, x0, x1}
  const vsegs = []; // 竖直 {x, y0, y1}
  for (const text of pageContentTexts(pdfDoc, page)) {
    const tokens = text.match(/[^ \t\r\n]+/g) ?? [];
    let operands = [];
    const cmStack = [];
    let mat = [1, 0, 0, 1, 0, 0];
    let cur = null;
    const apply = ([x, y]) => [
      mat[0] * x + mat[2] * y + mat[4],
      mat[1] * x + mat[3] * y + mat[5],
    ];
    for (const tk of tokens) {
      if (/^[-+.\d]+$/.test(tk) && Number.isFinite(parseFloat(tk))) {
        operands.push(parseFloat(tk));
        continue;
      }
      switch (tk) {
        case "q":
          cmStack.push(mat);
          break;
        case "Q":
          if (cmStack.length > 0) mat = cmStack.pop();
          break;
        case "cm": {
          if (operands.length >= 6) {
            const [a, b, c, d, e, f] = operands.slice(-6);
            mat = [
              a * mat[0] + b * mat[2],
              a * mat[1] + b * mat[3],
              c * mat[0] + d * mat[2],
              c * mat[1] + d * mat[3],
              e * mat[0] + f * mat[2] + mat[4],
              e * mat[1] + f * mat[3] + mat[5],
            ];
          }
          break;
        }
        case "m":
          if (operands.length >= 2) cur = apply(operands.slice(-2));
          break;
        case "l":
          if (operands.length >= 2 && cur) {
            const p = apply(operands.slice(-2));
            if (Math.abs(p[1] - cur[1]) < 0.5) {
              segs.push({
                y: (p[1] + cur[1]) / 2,
                x0: Math.min(p[0], cur[0]),
                x1: Math.max(p[0], cur[0]),
              });
            } else if (Math.abs(p[0] - cur[0]) < 0.5) {
              vsegs.push({
                x: (p[0] + cur[0]) / 2,
                y0: Math.min(p[1], cur[1]),
                y1: Math.max(p[1], cur[1]),
              });
            }
            cur = p;
          }
          break;
        case "re":
          if (operands.length >= 4) {
            const [x, y, w, h] = operands.slice(-4);
            const p1 = apply([x, y]);
            const p2 = apply([x + w, y + h]);
            if (Math.abs(p2[1] - p1[1]) < 1.5) {
              segs.push({
                y: (p1[1] + p2[1]) / 2,
                x0: Math.min(p1[0], p2[0]),
                x1: Math.max(p1[0], p2[0]),
              });
            }
            if (Math.abs(p2[0] - p1[0]) < 1.5) {
              vsegs.push({
                x: (p1[0] + p2[0]) / 2,
                y0: Math.min(p1[1], p2[1]),
                y1: Math.max(p1[1], p2[1]),
              });
            }
          }
          break;
      }
      operands = [];
    }
  }
  // 按 band（横=y/竖=x）聚类（±0.3）合并共线段（间隙<1 的接续段拼成整线）
  function clusterAxis(list, band, lo, hi) {
    list.sort((a, b) => a[band] - b[band] || a[lo] - b[lo]);
    const lines = [];
    let cluster = [];
    const flush = () => {
      if (cluster.length === 0) return;
      const bandV = cluster.reduce((acc, s) => acc + s[band], 0) / cluster.length;
      cluster.sort((a, b) => a[lo] - b[lo]);
      let cur = null;
      for (const s of cluster) {
        if (cur && s[lo] - cur[hi] < 1) {
          cur[hi] = Math.max(cur[hi], s[hi]);
        } else {
          if (cur) lines.push({ [band]: bandV, [lo]: cur[lo], [hi]: cur[hi] });
          cur = { [lo]: s[lo], [hi]: s[hi] };
        }
      }
      if (cur) lines.push({ [band]: bandV, [lo]: cur[lo], [hi]: cur[hi] });
      cluster = [];
    };
    for (const s of list) {
      if (cluster.length > 0 && Math.abs(s[band] - cluster[cluster.length - 1][band]) > 0.3) flush();
      cluster.push(s);
    }
    flush();
    return lines;
  }
  return {
    h: clusterAxis(segs, "y", "x0", "x1"),
    v: clusterAxis(vsegs, "x", "y0", "y1"),
  };
}

let built = 0;
const gridlineCache = new Map(); // pageIdx → horizontal lines
for (const [tag, c] of Object.entries(coords)) {
  const page = pages[c.page - 1];
  if (!page) throw new Error(`页码越界 tag=${tag}`);
  const fs = c.fontSize;
  const isCell = typeof c.height === "number" && c.height > 0;
  if (isCell) {
    // cell 模式契约键（PS1 纯值格发射）——缺即 throw（禁兜底）
    for (const k of ["cellLeft", "cellWidth", "hAlign", "vAlign", "colCellIdx", "colCells", "colStart", "gridSpan"]) {
      if (typeof c[k] !== "number") {
        throw new Error(`coords[${tag}] 缺 ${k}（cell 模式契约，PS1 纯值格发射）——禁兜底`);
      }
    }
    if (!Array.isArray(c.rowBounds) || c.rowBounds.length < 2 || c.rowBounds.some((v) => typeof v !== "number")) {
      throw new Error(`coords[${tag}] rowBounds 非法（须为格端栅格列号升序数组，PS1 纯值格发射）——禁兜底`);
    }
  }
  let rectX = c.x;
  let rectW = c.width;
  let rectY, rectH;
  if (isCell) {
    const centerX = c.hAlign === 1; // w:jc center；左/右一律按左贴处理
    const centerY = c.vAlign === 1; // w:vAlign center；顶/底按顶贴处理
    if (!gridlineCache.has(c.page - 1)) {
      gridlineCache.set(c.page - 1, gridlines(doc, page));
    }
    // 该格所在列的行界线：横向覆盖标记 x 的水平线，按 y 降序。列内格与线区间
    // 一一对应（合并区域内部不画线——XML colCells 个格起点 ↔ colCells+1 条线）：
    // 先选连续 colCells+1 条的窗口（其区间最贴近 marker 行位者即本表），
    // 再取第 colCellIdx 个区间为本格。
    const markerY = c.y + 0.8 * fs; // 标记行顶（bottom-up）
    const colLines = (gridlineCache.get(c.page - 1) ?? {}).h
      .filter((L) => L.x0 - 2 <= c.x && c.x <= L.x1 + 2)
      .sort((a, b) => b.y - a.y);
    const need = c.colCells + 1;
    let best = null;
    for (let i = 0; i + need <= colLines.length; i++) {
      const top = colLines[i].y;
      const bot = colLines[i + need - 1].y;
      const dist =
        markerY > top ? markerY - top : markerY < bot ? bot - markerY : 0;
      if (best === null || dist < best.dist) best = { i, dist };
    }
    if (best === null || best.dist > GRID_SEED_TOL) {
      throw new Error(
        `coords[${tag}] 找不到可信格边界（覆盖 x=${c.x} 的栅格线 ` +
          `${colLines.length} 条，colCells=${c.colCells}，markerY=${markerY.toFixed(1)}）——禁兜底`,
      );
    }
    const cellTop = colLines[best.i + c.colCellIdx].y;
    const cellBottom = colLines[best.i + c.colCellIdx + 1].y;
    if (!(cellTop > cellBottom)) {
      throw new Error(`coords[${tag}] 格边界异常 top=${cellTop} bottom=${cellBottom}（禁兜底）`);
    }
    rectH = cellTop - cellBottom;
    rectY = cellBottom;
    // 该格所在行的列界线：纵向覆盖格带中点的竖线，按 x 升序。行的格端边界集合
    // （rowBounds，栅格列号升序）↔ 带内实际画出的竖线一一对应（宽合并格所在行
    // 不画内部竖线，故按覆盖行实际格端计而非全表栅格）：先选连续 rowBounds.length
    // 条的窗口（其区间最贴近 marker x 者即本表），再取 colStart / colStart+gridSpan
    // 在 rowBounds 中的位置对应的竖线为本格左右界。
    // COM cellLeft（cellLeft/cellWidth）只是探针证据——右列谎报在案（gcbw +23pt
    // 实锤），横向几何一律以竖线为准。
    const markerX = c.x + c.width / 2;
    const rowLines = (gridlineCache.get(c.page - 1) ?? {}).v
      .filter((L) => L.y0 - 2 <= rectY + rectH / 2 && rectY + rectH / 2 <= L.y1 + 2)
      .sort((a, b) => a.x - b.x);
    const iL = c.rowBounds.indexOf(c.colStart);
    const iR = c.rowBounds.indexOf(c.colStart + c.gridSpan);
    if (iL < 0 || iR <= iL) {
      throw new Error(
        `coords[${tag}] rowBounds 不含格端（rowBounds=${JSON.stringify(c.rowBounds)} ` +
          `colStart=${c.colStart} gridSpan=${c.gridSpan}）——禁兜底`,
      );
    }
    const needX = c.rowBounds.length;
    let bestX = null;
    for (let i = 0; i + needX <= rowLines.length; i++) {
      const lf = rowLines[i].x;
      const rt = rowLines[i + needX - 1].x;
      const dist = markerX < lf ? lf - markerX : markerX > rt ? markerX - rt : 0;
      if (bestX === null || dist < bestX.dist) bestX = { i, dist };
    }
    if (bestX === null || bestX.dist > GRID_SEED_TOL) {
      throw new Error(
        `coords[${tag}] 找不到可信列边界（覆盖格带的竖线 ${rowLines.length} 条，` +
          `rowBounds=${JSON.stringify(c.rowBounds)}，markerX=${markerX.toFixed(1)}）——禁兜底`,
      );
    }
    const cellLeft = rowLines[bestX.i + iL].x;
    const cellRight = rowLines[bestX.i + iR].x;
    if (!(cellRight > cellLeft)) {
      throw new Error(`coords[${tag}] 列边界异常 left=${cellLeft} right=${cellRight}（禁兜底）`);
    }
    if (centerX) {
      rectX = cellLeft;
      rectW = cellRight - cellLeft;
    } else {
      // 左对齐：标记 x = 真实文字起点（Word 左贴从行首起画），Rect 右缘=格右缘
      rectX = c.x;
      rectW = cellRight - c.x;
    }
    if (!(rectW > 0)) throw new Error(`coords[${tag}] cell Rect 宽非正（cellLeft=${c.cellLeft} cellWidth=${c.cellWidth} x=${c.x}）`);
  } else {
    rectH = (DESCENT + LINE_HEIGHT * DEFAULT_MAX_LINES) * fs;
    rectY = c.y - (DESCENT + LINE_HEIGHT * (DEFAULT_MAX_LINES - 1)) * fs;
  }

  const field = form.createTextField(tag);
  // 空值建域：addToPage 先行（内置外观空值安全），不 setText——值属运行时
  field.addToPage(page, {
    x: rectX,
    y: rectY,
    width: rectW,
    height: rectH,
    borderWidth: 0,
    borderColor: undefined,
    backgroundColor: undefined,
  });
  // cell 模式标记：widget /CellM + /CA /CV（值按 Word 单元格对齐语义绘制；域即
  // SSOT，运行时不读 coords——居中/对齐语义必须烘进模板）
  if (isCell) {
    const widget = doc.context.lookup(field.acroField.Kids().get(0));
    widget.set(PDFName.of("CellM"), PDFBool.True);
    widget.set(PDFName.of("CA"), c.hAlign === 1 ? PDFBool.True : PDFBool.False);
    widget.set(PDFName.of("CV"), c.vAlign === 1 ? PDFBool.True : PDFBool.False);
  }
  // fontSize 钉进 DA（运行时解析 DA 取字号——域即 SSOT，运行时不读 coords；缺 DA 禁兜底）
  field.setFontSize(fs);

  const widgetDict = doc.context.lookup(field.acroField.Kids().get(0));
  const mk = widgetDict.lookupMaybe(PDFName.of("MK"), PDFDict);
  if (mk) {
    mk.delete(PDFName.of("BG"));
    mk.delete(PDFName.of("BC"));
  }
  // 自绘空外观：BBox 同 rect，无文字算子——模板期视觉零侵入
  const apStream = doc.context.flateStream("", {
    Type: "XObject",
    Subtype: "Form",
    FormType: 1,
    BBox: doc.context.obj([0, 0, rectW, rectH]),
    Matrix: doc.context.obj([1, 0, 0, 1, 0, 0]),
    Resources: doc.context.obj({}),
  });
  const apDict = doc.context.obj({});
  apDict.set(PDFName.of("N"), doc.context.register(apStream));
  widgetDict.set(PDFName.of("AP"), apDict);
  built++;
}

const out = await doc.save();
writeFileSync(pdfPath, out);
console.log(
  JSON.stringify({
    basename,
    fieldsBuilt: built,
    coordsTotal: Object.keys(coords).length,
    bytes: out.byteLength,
    written: pdfPath,
  }),
);
