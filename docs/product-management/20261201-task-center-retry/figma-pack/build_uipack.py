#!/usr/bin/env python3
"""把任务中心重试原型（prototype/index.html）转换为 uipack.json（Schema v1）。

所有坐标来自原型 CSS；文本单行一个节点；图标用 assets/icons 下 4x PNG。
运行：python build_uipack.py   → 生成 uipack.json
"""
import json
from pathlib import Path

W, H = 1920, 1080
SHEET_X, SHEET_Y = 271, 57
DRAWER_X = 1480
OUT = Path(__file__).resolve().parent / "uipack.json"

C = {
    "bg": "#F9FAFB",
    "white": "#FFFFFF",
    "text": "#111111",
    "text2": "#666666",
    "text3": "#999999",
    "tab": "#777777",
    "placeholder": "#B3B7BF",
    "border": "#EDEEF1",
    "border2": "#F2F3F5",
    "inputBorder": "#E5E7EB",
    "vline": "#E5E5E5",
    "hover": "#F7F7F9",
    "active": "#EAEAEA",
    "chip": "#D9E7FE",
    "blue": "#1070FF",
    "blueBorder": "#BFD6FF",
    "blueBg": "#F5F9FF",
    "red": "#ED4545",
    "green": "#24C30F",
    "disabled": "#C4C7CC",
    "dotSep": "#D9D9D9",
    "shadow": "#0000001A",
    "toastShadow": "#0000001F",
}


def tw(s, size, weight=400):
    w = 0.0
    for ch in s:
        o = ord(ch)
        if ch == " ":
            w += 0.30
        elif ch == "…":
            w += 1.0
        elif ch in "·":
            w += 0.35
        elif ch in ".@/:-_":
            w += 0.42
        elif "0" <= ch <= "9":
            w += 0.56
        elif o > 127:
            w += 1.0
        elif "A" <= ch <= "Z":
            w += 0.63
        else:
            w += 0.52
    w *= size
    if weight >= 600:
        w *= 1.02
    return w


def truncate(s, maxw, size):
    if tw(s, size) <= maxw:
        return s
    out = ""
    for ch in s:
        if tw(out + ch + "…", size) > maxw:
            break
        out += ch
    return out + "…"


def T(name, chars, size, color, x, y, weight=400, w=None, h=None, spacing=None, align=None):
    t = {"characters": chars, "fontSize": size, "fontWeight": weight, "color": color}
    if spacing is not None:
        t["letterSpacing"] = spacing
    if align:
        t["align"] = align
    node = {"type": "text", "name": name, "x": x, "y": y, "text": t}
    if w is not None:
        node["w"] = w
        t["autoResize"] = "HEIGHT"
    if h is not None:
        node["h"] = h
    return node


def R(name, x, y, w, h, fill, radius=0):
    n = {"type": "rect", "name": name, "x": x, "y": y, "w": w, "h": h, "fill": fill}
    if radius:
        n["radius"] = radius
    return n


def F(name, x, y, w, h, children, fill=None, radius=None, stroke=None, effects=None, clip=None):
    n = {"type": "frame", "name": name, "x": x, "y": y, "w": w, "h": h, "children": children}
    if fill:
        n["fill"] = fill
    if radius is not None:
        n["radius"] = radius
    if stroke:
        n["stroke"] = stroke
    if effects:
        n["effects"] = effects
    if clip is not None:
        n["clip"] = clip
    return n


def I(name, asset, x, y, w, h, radius=None):
    n = {"type": "image", "name": name, "x": x, "y": y, "w": w, "h": h,
         "fill": {"type": "image", "asset": asset, "scaleMode": "FILL"}}
    if radius is not None:
        n["radius"] = radius
    return n


def icon_asset(name):
    return name + ".png"


# ---------------- 顶部栏 ----------------
def topbar():
    tabs = [("内容中心", 480), ("自动化", 576), ("工作台", 656), ("数据中心", 736),
            ("知识中心", 832), ("设置", 928)]
    ch = [
        I("Logo", "logo.png", 24, 14, 22, 28),
        T("品牌名", "天马工作台", 16, C["text"], 56, 17, 600, spacing=0.4),
        I("搜索", "ic-search.png", 197, 20, 16, 16),
        I("收起侧栏", "ic-panel.png", 231, 20, 16, 16),
        T("产品名", "天马智擎", 16, C["text"], 310, 17, 500),
        I("AI 徽标", icon_asset("badge-ai"), 382, 20, 67, 17),
    ]
    ch += [T("导航/" + n, n, 16, C["tab"], x, 16) for n, x in tabs]
    ch += [
        I("知识库", "ic-book.png", 1758, 20, 16, 16),
        I("反馈", "ic-docedit.png", 1793, 20, 16, 16),
        R("分隔线", 1837, 20, 1, 16, C["vline"]),
        I("用户头像", "avatar.png", 1872, 12, 31, 31, radius=16),
    ]
    return F("顶部栏", 0, 0, 1920, 56, ch)


# ---------------- 左侧栏 ----------------
def chat_row(y, name, right=None, active=False):
    ch = []
    if active:
        ch.append(R("选中背景", 0, 0, 247, 38, C["active"], radius=10))
    ch.append(T("会话名", name, 14, C["text"], 12, 9))
    if right and right[0] == "time":
        s = right[1]
        ch.append(T("时间", s, 12, C["text3"], 235 - tw(s, 12), 10))
    elif right and right[0] == "dot":
        ch.append(R("未读点", 229, 16, 6, 6, C["green"], radius=3))
    elif right and right[0] == "sparkle":
        ch.append(I("星光", "sparkle.png", 221, 12, 14, 14))
    elif right and right[0] == "badge":
        ch += [
            R("待确认底", 176, 8, 59, 22, C["text"], radius=11),
            T("待确认文字", "待确认", 11, C["white"], 184, 13),
            R("待确认圆点", 222, 16, 5, 5, C["white"], radius=3),
        ]
    return F("会话/" + name, 12, y, 247, 38, ch)


def sidebar():
    nav = [("新建任务", "ic-newtask", False), ("任务文件", "ic-files", True),
           ("任务收藏", "ic-fav", False), ("专家广场", "ic-expert", False)]
    ch = []
    for i, (label, ic, active) in enumerate(nav):
        y = 70 + i * 39
        if active:
            ch.append(R("选中背景", 12, y, 247, 35, C["active"], radius=10))
        ch.append(I(label + "图标", ic + ".png", 24, y + 7, 20, 20))
        ch.append(T("导航/" + label, label, 14, C["text"], 52, y + 8, 500 if active else 400))

    ch.append(T("分组/置顶", "置顶 (12)", 12, C["text3"], 24, 248))
    sec1 = [
        ("生鞋品销售门店需求字段表明细", ("time", "2小时前")),
        ("行业动态简报", ("time", "10月12日")),
        ("考勤制度问答", ("time", "10月12日")),
        ("B2B项目10月份团购组货方案", ("time", "10月12日")),
        ("客户福利方案优化", ("time", "10月12日")),
    ]
    for i, (n, r) in enumerate(sec1):
        ch.append(chat_row(272 + i * 38, n, r))
    ch.append(T("更多/置顶", "查看更多 (7)", 12, C["text3"], 24, 466))

    ch.append(T("分组/最近", "最近 (35)", 12, C["text3"], 24, 510))
    sec2 = [
        ("生鞋品销售门店需求字段表详情", ("sparkle",)),
        ("行业动态简报", ("dot",)),
        ("考勤制度问答", ("badge",)),
        ("B2B项目10月份团购组货方案", ("time", "1分钟前")),
        ("客户A福利方案优化", ("time", "2小时前")),
    ]
    for i, (n, r) in enumerate(sec2):
        ch.append(chat_row(534 + i * 38, n, r, active=(i == 0)))
    ch.append(T("更多/最近", "查看更多 (16)", 12, C["text3"], 24, 728))
    return F("左侧栏", 0, 0, 271, 1080, ch)


# ---------------- 任务文件白卡 ----------------
def sheet():
    folders = [
        ("竞品价格抓取结果", "4KB", "2026-12-01 10:42"),
        ("8月出价数据分析", "12KB", "2026-12-01 10:37"),
        ("9月投放计划表", "12KB", "2026-12-01 10:33"),
        ("竞品价格汇总", "12KB", "2026-12-01 10:21"),
    ]
    ch = [
        T("页面标题", "任务文件", 16, C["text"], 31, 21, 500),
        T("页面说明", "本页面展示所有任务中系统产生的文件，已按任务分组，如需纳入个人知识库可操作保存",
          12, C["text3"], 110, 24),
        F("搜索框", 31, 60, 246, 38, [
            I("搜索图标", "ic-search.png", 14, 12, 14, 14),
            T("搜索占位", "搜索文件夹/文件名...", 13, C["placeholder"], 36, 11),
        ], fill=C["white"], radius=19, stroke={"color": C["inputBorder"], "weight": 1, "align": "INSIDE"}),
        T("表头/任务文件", "任务/文件", 12, C["text3"], 31, 129),
        T("表头/文件大小", "文件大小", 12, C["text3"], 925, 129),
        T("表头/生成时间", "生成时间", 12, C["text3"], 1221, 129),
        T("表头/操作", "操作", 12, C["text3"], 1583 - 3 - tw("操作", 12), 129),
        R("表头分隔线", 31, 156, 1552, 1, C["border2"]),
    ]
    for i, (name, size, t) in enumerate(folders):
        y = 156 + i * 50
        ch += [
            I("展开箭头", icon_asset("chev-right"), 31, y + 19, 12, 12),
            I("文件夹", icon_asset("folder"), 52, y + 16, 20, 20),
            T("文件名", name, 14, C["text"], 80, y + 15),
            T("文件大小", size, 12, C["text2"], 925, y + 17),
            T("生成时间", t, 12, C["text2"], 1221, y + 17),
            R("行分隔线", 31, y + 50, 1552, 1, C["border2"]),
        ]
    return F("任务文件白卡", SHEET_X, SHEET_Y, 1640, 1023, ch,
             fill=C["white"], radius=[12, 12, 0, 0],
             stroke={"color": C["border"], "weight": 1, "align": "INSIDE"})


# ---------------- 抽屉 ----------------
ICON = {"pdf": "file-pdf", "txt": "file-txt", "doc": "file-doc", "md": "file-md"}


def status_text(label, color, x, y):
    return T("状态/" + label, label, 13, color, x, y)


def right_group(kind, y0):
    """返回 (nodes, total_width)。y0 为 line1 顶部。"""
    ty = y0 + 3
    gap = 12
    if kind == "failed_retry":
        items = [("失败", C["red"]), ("回来源", C["text2"]), ("重试", C["blue"])]
        nodes = [status_text(t, c, 0, ty) for t, c in items]
        widths = [tw(t, 13) for t, _ in items]
        total = sum(widths) + gap * 2
        x = 0
        for i, n in enumerate(nodes):
            n["x"] = x
            x += widths[i] + gap
        return nodes, total
    if kind == "failed_disabled":
        items = [("失败", C["red"]), ("回来源", C["text2"]), ("重试", C["disabled"])]
        nodes = [status_text(t, c, 0, ty) for t, c in items]
        widths = [tw(t, 13) for t, _ in items]
        total = sum(widths) + gap * 2
        x = 0
        for i, n in enumerate(nodes):
            n["x"] = x
            x += widths[i] + gap
        return nodes, total
    if kind == "failed_unsupported":
        items = [("失败", C["red"]), ("回会话", C["text2"])]
        nodes = [status_text(t, c, 0, ty) for t, c in items]
        widths = [tw(t, 13) for t, _ in items]
        total = sum(widths) + gap
        x = 0
        for i, n in enumerate(nodes):
            n["x"] = x
            x += widths[i] + gap
        return nodes, total
    if kind == "failed_submitting":
        w1 = tw("失败", 13)
        w2 = tw("回来源", 13)
        w3 = tw("重试中…", 13)
        total = w1 + gap + w2 + gap + 14 + 5 + w3
        x3 = w1 + gap + w2 + gap
        nodes = [
            status_text("失败", C["red"], 0, ty),
            status_text("回来源", C["text2"], w1 + gap, ty),
            I("加载动画", "spinner.png", x3, y0 + 5, 14, 14),
            status_text("重试中…", C["text3"], x3 + 19, ty),
        ]
        return nodes, total
    if kind == "queued":
        total = 14 + 5 + tw("排队中", 13)
        nodes = [
            I("加载动画", "spinner.png", 0, y0 + 5, 14, 14),
            status_text("排队中", C["text3"], 19, ty),
        ]
        return nodes, total
    if kind == "running":
        return [status_text("处理中…", C["text3"], 0, ty)], tw("处理中…", 13)
    if kind == "success":
        w1 = tw("已完成", 13)
        w2 = tw("查看", 13)
        total = 14 + 5 + w1 + gap + w2
        nodes = [
            I("完成图标", icon_asset("check"), 0, y0 + 5, 14, 14),
            status_text("已完成", C["green"], 19, ty),
            status_text("查看", C["blue"], 19 + w1 + gap, ty),
        ]
        return nodes, total
    raise ValueError(kind)


def row(name, icon, y, h, kind, reason=None, prog=None, note=None):
    two = reason is not None
    line1_y = 12
    ch = [I("文件图标", icon_asset(ICON[icon]), 24, 12, 24, 24)]
    right_nodes, rw = right_group(kind, line1_y)
    start = 416 - rw
    for n in right_nodes:
        n["x"] = n.get("x", 0) + start
    ch += right_nodes
    avail = start - 12 - 58
    ch.append(T("任务名", name, 14, C["text"], 58, 14,
                w=min(tw(name, 14), max(avail, 40))))
    if two:
        sep = "·"
        prog_w = tw(prog, 12) if prog else 0
        fixed = tw(sep, 12) + 12 + prog_w if prog else 0
        rtext = truncate(reason, 358 - fixed, 12)
        ch.append(T("失败原因", rtext, 12, C["text3"], 58, 38))
        if prog:
            x = 58 + tw(rtext, 12) + 6
            ch.append(T("分隔点", sep, 12, C["dotSep"], x, 38))
            ch.append(T("重试进展", prog, 12, C["text3"], x + tw(sep, 12) + 6, 38))
    if note:
        ch.append(T("上限提示", note, 12, C["text3"], 58, 58))
    return F("任务行/" + name, 0, y, 440, h, ch)


D1 = "竞品价格抓取结果导出"
S1 = "分析 8 月出价数据并生成结论"
R1 = "生成 9 月投放计划表"
OK1 = "8 月竞品价格汇总"
REASON1 = "源数据拉取超时，请在来源页面重新发起"
REASON2 = "智能体执行中断，请回会话重新发起"


def banner(text):
    chip_w = 32 + tw(text, 13)
    return F("概览横幅", 0, 64, 440, 40, [
        F("概览胶囊", 0, 0, chip_w, 40, [
            T("概览文字", text, 13, C["text2"], 16, 11),
        ], fill=C["chip"]),
    ], fill=C["hover"])


def pill(label, x, w, on=False):
    color = C["blue"] if on else C["text2"]
    ch = [
        T("筛选文字", label, 12, color, 10, 4),
        I("下拉箭头", icon_asset("chev-down"), w - 20, 8, 10, 10),
    ]
    return F("筛选/" + label, x, 9, w, 26, ch,
             fill=C["blueBg"] if on else C["white"], radius=6,
             stroke={"color": C["blueBorder"] if on else C["border"], "weight": 1, "align": "INSIDE"})


def filters(failed=False):
    p1 = 84
    p2w = 60 if failed else 84
    x2 = 24 + p1 + 8
    x3 = x2 + p2w + 8
    ch = [pill("全部类型", 24, p1), pill("失败" if failed else "全部状态", x2, p2w, on=failed),
          pill("全部时间", x3, 84),
          R("筛选分隔线", 0, 44, 440, 1, C["border2"])]
    return F("筛选条", 0, 104, 440, 44, ch)


def toast(text, link=None, error=False):
    ch = [T("提示文字", text, 12, C["text"], 14, 12)]
    if link:
        ch.append(T("提示操作", link, 12, C["blue"], 392 - 14 - tw(link, 12), 12))
    return F("轻提示", 24, 974, 392, 42, ch, fill=C["white"], radius=10,
             stroke={"color": C["border"], "weight": 1, "align": "INSIDE"},
             effects=[{"type": "DROP_SHADOW", "color": "#0000001F", "x": 0, "y": 8,
                       "blur": 28, "spread": 0}])


def footer():
    total = 16 + 8 + tw("清除已结束任务", 13)
    x0 = (440 - total) / 2
    return F("底部操作", 0, 1032, 440, 48, [
        R("顶部分隔线", 0, 0, 440, 1, C["border"]),
        I("清除图标", icon_asset("trash"), x0, 16, 16, 16),
        T("清除文字", "清除已结束任务", 13, C["text2"], x0 + 24, 15),
    ])


def drawer(state):
    failed = state == "filtered"
    if failed:
        rows = [row(S1, "txt", 156, 68, "failed_unsupported", reason=REASON2)]
    elif state == "limit":
        rows = [
            row(D1, "pdf", 156, 88, "failed_disabled",
                reason=REASON1, prog="重试 3/3",
                note="已达重试上限，请回来源页面重新发起"),
            row(S1, "txt", 244, 68, "failed_unsupported", reason=REASON2),
            row(R1, "doc", 312, 48, "running"),
            row(OK1, "md", 360, 48, "success"),
        ]
    else:
        if state == "queued":
            rows = [row(D1, "pdf", 156, 68, "queued",
                        reason="上次失败原因：" + REASON1, prog="重试 2/3")]
        elif state == "submitting":
            rows = [row(D1, "pdf", 156, 68, "failed_submitting",
                        reason=REASON1, prog="重试 1/3")]
        else:
            rows = [row(D1, "pdf", 156, 68, "failed_retry",
                        reason=REASON1, prog="重试 1/3")]
        rows += [
            row(S1, "txt", 224, 68, "failed_unsupported", reason=REASON2),
            row(R1, "doc", 292, 48, "running"),
            row(OK1, "md", 340, 48, "success"),
        ]

    counts = {"default": (1, 1, 2), "submitting": (1, 1, 2), "queued": (2, 1, 1),
              "filtered": (2, 1, 1), "limit": (1, 1, 2), "error": (1, 1, 2)}
    run, ok, fail = counts[state]
    btext = f"正在执行 {run} 个任务，已成功 {ok} 个，失败 {fail} 个"

    ch = [
        F("抽屉头部", 0, 0, 440, 64, [
            T("抽屉标题", "任务中心", 16, C["text"], 24, 22, 500),
            I("关闭", icon_asset("close"), 392, 20, 20, 20),
        ]),
        banner(btext),
        filters(failed),
    ]
    ch += rows
    if state == "queued":
        ch.append(toast("已提交重试，任务已回到排队中"))
    elif state == "filtered":
        ch.append(toast("已提交重试，任务已回到排队中", link="切到全部"))
    elif state == "error":
        ch.append(toast("重试发起失败，请稍后再试"))
    ch.append(footer())
    return F("任务中心抽屉", DRAWER_X, 0, 440, 1080, ch,
             fill=C["white"],
             effects=[{"type": "DROP_SHADOW", "color": C["shadow"], "x": -6, "y": 0,
                       "blur": 22, "spread": 0}])


STATES = [("default", "默认"), ("submitting", "重试提交中"), ("queued", "重试后排队中"),
          ("filtered", "筛选失败后重试"), ("limit", "达到重试上限"), ("error", "重试发起失败")]


def main():
    frames = []
    for i, (state, label) in enumerate(STATES):
        frames.append(F("任务中心/" + label, i * (W + 80), 0, W, H,
                        [topbar(), sidebar(), sheet(), drawer(state)], fill=C["bg"]))
    pack = {
        "format": "uipack",
        "version": "1.0",
        "name": "天马智擎 · 任务中心失败任务重试",
        "page": {"width": 1920, "height": 1080, "background": C["bg"]},
        "tokens": {
            "colors": {k: v for k, v in C.items()},
            "font": {"sizes": {"title": 16, "body": 14, "caption": 12, "badge": 11}},
        },
        "assets": {
            **{n + ".png": "../prototype/assets/" + n + ".png" for n in
               ["logo", "avatar", "ic-search", "ic-panel", "ic-book", "ic-docedit",
                "ic-newtask", "ic-files", "ic-fav", "ic-expert", "sparkle", "spinner"]},
            **{n + ".png": "assets/icons/" + n + ".png" for n in
               ["badge-ai", "close", "trash", "check", "chev-right", "chev-down",
                "folder", "file-pdf", "file-txt", "file-doc", "file-md"]},
        },
        "components": [],
        "frames": frames,
    }
    OUT.write_text(json.dumps(pack, ensure_ascii=False, indent=2), encoding="utf-8")
    nodes = json.dumps(pack, ensure_ascii=False)
    print(f"[完成] {OUT}  ({len(nodes)} 字符, {len(frames)} 个状态画板)")


if __name__ == "__main__":
    main()
