# 报告字体建库期子集化（T4 返工）：从 devDep 原字体产出报告子集 TTF。
#
# 背景（105 叠印探针实证）：pdf-lib subset:true 的 FontFile2 只含子集字形但内容流
# CID 引用越界 GID → 大面积空字形，换预清洗源字体仍缺字（subsetter GID 重映射缺陷）。
# 结论：嵌入路线改「建库期 fontTools 预子集 + 运行时 subset:false 全量嵌入」，
# 本脚本就是建库期的子集器。产物入 git（OFL-1.1 允许再分发）。
#
# 字符集：ASCII + 常用标点/破折/省略 + ℃ + 罗马码 + CJK 标点 + ㎡ + 竖排形式 +
# 全角形式 + GB2312 全集 6763 汉字（bytes 枚举 decode，errors 容忍跳过）。
#
# 跑法（全局 python，fonttools 已装）：
#   python scripts/subset-report-font.py
# 产物：src/assets/fonts/NotoSerifSC-Regular.ttf（文件名稳定——ReportPreviewModal 的
# CJK_FONT_URL 与测试 fetch mock 钉死 /fonts/NotoSerifSC-Regular.ttf；内容是 GB2312
# 全集 + 常用区块子集，目标 ≤2.5MB，实测 3.04MB 超标报数挂裁定）
#
# 原字体真源：node_modules/@expo-google-fonts/noto-serif-sc/400Regular/
# NotoSerifSC_400Regular.ttf（version-lock 钉 0.4.4）。

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "node_modules/@expo-google-fonts/noto-serif-sc/400Regular/NotoSerifSC_400Regular.ttf"
DST = ROOT / "src/assets/fonts/NotoSerifSC-Regular.ttf"

# 连续码位区间（与报告数据面字符集对应）
RANGES = [
    (0x0020, 0x007E),  # ASCII
    (0x2010, 0x203B),  # 常用标点/连字/破折—/省略…
    (0x2103, 0x2103),  # ℃
    (0x2160, 0x216F),  # Ⅰ Ⅱ Ⅲ … 罗马码
    (0x3000, 0x303F),  # CJK 标点（、。「」【】等）
    (0x3248, 0x324F),  # 带圈组合补充
    (0x33A1, 0x33A1),  # ㎡
    (0xFE30, 0xFE4F),  # CJK 兼容形式（竖排标点）
    (0xFF00, 0xFFEF),  # 全角形式（，．０-９等）
]


def gb2312_chars() -> set[str]:
    """GB2312 双字节全集（6763 汉字 + 符号），非法码位容忍跳过。"""
    out: set[str] = set()
    for hi in range(0xA1, 0xF8):
        for lo in range(0xA1, 0xFF):
            try:
                out.add(bytes([hi, lo]).decode("gb2312"))
            except UnicodeDecodeError:
                continue
    return out


def collect_unicodes() -> set[int]:
    codes: set[int] = set()
    for lo, hi in RANGES:
        codes.update(range(lo, hi + 1))
    codes.update(ord(ch) for ch in gb2312_chars())
    return codes


def main() -> None:
    codes = collect_unicodes()
    opts = subset.Options()
    opts.layout_features = []  # --layout-features=""：报告叠印不需要 OpenType 排版特性
    opts.hinting = False  # --no-hinting
    opts.name_IDs = [3]  # 只留 unique ID
    opts.glyph_names = False  # drop glyph names
    font = TTFont(str(SRC))
    num_glyphs_before = font["maxp"].numGlyphs
    ss = subset.Subsetter(opts)
    ss.populate(unicodes=sorted(codes))
    ss.subset(font)
    DST.parent.mkdir(parents=True, exist_ok=True)
    font.save(str(DST))
    size_kb = DST.stat().st_size / 1024
    print(f"source glyphs: {num_glyphs_before}")
    print(f"subset glyphs: {font['maxp'].numGlyphs}")
    print(f"unicodes requested: {len(codes)}")
    print(f"written {DST} ({size_kb:.1f} KB)")
    # 2026-11-30 人裁（主线）：GB2312 全集口径 ~3MB 接受（覆盖率优先，砍到常用
    # 3500 字会在人名/公司名生僻字上触发覆盖守卫 throw）。阈值只防异常膨胀。
    if size_kb > 3.5 * 1024:
        print("WARNING: 超出 3.5MB 裁定阈值——检查 RANGES 是否误扩或 fontTools 参数漂移")


if __name__ == "__main__":
    main()
