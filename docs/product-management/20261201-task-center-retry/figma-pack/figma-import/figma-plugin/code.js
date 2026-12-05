// UI Pack Importer — 本地 Figma 插件
// 将 uipack.json 重建为可编辑的 Frame / Component / Instance / 自动布局图层。
// Schema: references/uipack-schema.md（与 scripts/validate_uipack.py 同步维护）

figma.showUI(__html__, { width: 440, height: 400, title: "UI Pack 导入" });

figma.ui.onmessage = async (msg) => {
  if (!msg || msg.type !== "import") return;
  try {
    const pack = JSON.parse(msg.payload);
    const result = await importPack(pack);
    figma.ui.postMessage({ type: "done", result: result.summary });
    figma.notify("UI Pack 导入完成：" + result.summary.frames + " 个画板，已新建页面", { timeout: 6000 });
    if (result.roots.length) figma.viewport.scrollAndZoomIntoView(result.roots);
  } catch (e) {
    const message = String((e && e.message) || e);
    figma.ui.postMessage({ type: "error", message: message });
    figma.notify("导入失败：" + message, { error: true, timeout: 8000 });
  }
};

const STYLE_ALIASES = {
  100: ["Thin"], 200: ["ExtraLight", "Extra Light"], 300: ["Light"],
  400: ["Regular", "Normal"], 500: ["Medium"],
  600: ["SemiBold", "Semi Bold", "Semibold"], 700: ["Bold"],
  800: ["ExtraBold", "Extra Bold"], 900: ["Black"]
};

const NODE_TYPES = ["frame", "component", "instance", "text", "rect", "ellipse", "image", "line"];

function b64ToBytes(b64) {
  const bin = atob(String(b64).replace(/^data:[^;]+;base64,/, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function colorObj(c) {
  let s = String(c == null ? "#000000" : c).replace("#", "").trim();
  if (s.length === 3) s = s.split("").map(x => x + x).join("");
  if (s.length !== 6 && s.length !== 8) throw new Error("颜色格式错误：" + c);
  const a = s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1;
  return {
    r: parseInt(s.slice(0, 2), 16) / 255,
    g: parseInt(s.slice(2, 4), 16) / 255,
    b: parseInt(s.slice(4, 6), 16) / 255,
    a: a
  };
}

function solidPaint(c, opacity) {
  const o = colorObj(c);
  return { type: "SOLID", color: { r: o.r, g: o.g, b: o.b }, opacity: opacity != null ? opacity : o.a };
}

async function loadFont(family, weight) {
  const key = (family || "Inter") + "|" + (weight || 400);
  if (loadFont.cache[key]) return loadFont.cache[key];
  const p = (async () => {
    const seen = Object.create(null);
    const families = (family ? [family] : []).concat(["Microsoft YaHei", "PingFang SC", "Inter"]);
    for (const fam of families) {
      if (!fam || seen[fam]) continue;
      seen[fam] = 1;
      const styles = (STYLE_ALIASES[weight] || ["Regular"]).concat(["Regular"]);
      for (const style of styles) {
        const f = { family: fam, style: style };
        try {
          await figma.loadFontAsync(f);
          return f;
        } catch (e) { /* try next */ }
      }
    }
    const fallback = { family: "Inter", style: "Regular" };
    await figma.loadFontAsync(fallback);
    return fallback;
  })();
  loadFont.cache[key] = p;
  return p;
}
loadFont.cache = {};

function warn(ctx, message) {
  if (!ctx.seenWarnings[message]) {
    ctx.seenWarnings[message] = 1;
    ctx.warnings.push(message);
  }
}

function applyFill(node, spec, ctx) {
  const f = spec.fill;
  if (f == null) return;
  if (typeof f === "string") { node.fills = [solidPaint(f)]; return; }
  if (f.type === "solid") { node.fills = [solidPaint(f.color, f.opacity)]; return; }
  if (f.type === "linear") {
    const rad = ((f.angle || 0) * Math.PI) / 180;
    const cs = Math.cos(rad), sn = Math.sin(rad);
    node.fills = [{
      type: "GRADIENT_LINEAR",
      gradientTransform: [
        [cs, sn, 0.5 - 0.5 * cs - 0.5 * sn],
        [-sn, cs, 0.5 + 0.5 * sn - 0.5 * cs]
      ],
      gradientStops: (f.stops || []).map(s => {
        const c = colorObj(s.color);
        return { position: s.pos, color: { r: c.r, g: c.g, b: c.b, a: c.a } };
      })
    }];
    return;
  }
  if (f.type === "image") {
    const data = ctx.assets[f.asset];
    if (!data) throw new Error("缺少切图资源：" + f.asset + "（请先运行 build_plugin_pack.py 嵌入 assets）");
    let img = ctx.imageCache[f.asset];
    if (!img) {
      img = figma.createImage(b64ToBytes(data));
      ctx.imageCache[f.asset] = img;
    }
    node.fills = [{ type: "IMAGE", scaleMode: f.scaleMode || "FILL", imageHash: img.hash }];
    return;
  }
  warn(ctx, "未知 fill 类型，已忽略：" + f.type);
}

function applyStroke(node, spec) {
  const s = spec.stroke;
  if (!s) return;
  node.strokes = [solidPaint(s.color || "#EDEEF1")];
  node.strokeWeight = s.weight == null ? 1 : s.weight;
  node.strokeAlign = s.align || "INSIDE";
  if (Array.isArray(s.dash) && s.dash.length) node.dashPattern = s.dash;
}

function applyRadius(node, spec) {
  const r = spec.radius;
  if (r == null) return;
  if (Array.isArray(r)) {
    if (r.length !== 4) throw new Error("radius 数组需 4 个值：" + spec.name);
    node.topLeftRadius = r[0];
    node.topRightRadius = r[1];
    node.bottomRightRadius = r[2];
    node.bottomLeftRadius = r[3];
  } else if (typeof r === "number") {
    node.cornerRadius = r;
  }
}

function applyEffects(node, spec) {
  if (!Array.isArray(spec.effects) || !spec.effects.length) return;
  node.effects = spec.effects.map(e => {
    if (e.type && e.type !== "DROP_SHADOW") {
      // 仅支持 DROP_SHADOW，其余降级为投影
    }
    const c = colorObj(e.color || "#00000029");
    return {
      type: "DROP_SHADOW",
      color: { r: c.r, g: c.g, b: c.b, a: c.a },
      offset: { x: e.x || 0, y: e.y || 0 },
      radius: e.blur || 0,
      spread: e.spread || 0,
      visible: true,
      blendMode: "NORMAL"
    };
  });
}

function applyLayout(node, spec) {
  const L = spec.layout;
  if (!L || !L.mode || L.mode === "NONE") return null;
  node.layoutMode = L.mode;
  const p = L.padding;
  if (typeof p === "number") {
    node.paddingTop = node.paddingRight = node.paddingBottom = node.paddingLeft = p;
  } else if (Array.isArray(p) && p.length === 4) {
    node.paddingTop = p[0];
    node.paddingRight = p[1];
    node.paddingBottom = p[2];
    node.paddingLeft = p[3];
  }
  if (typeof L.itemSpacing === "number") node.itemSpacing = L.itemSpacing;
  node.primaryAxisAlignItems = L.primaryAxisAlign || "MIN";
  node.counterAxisAlignItems = L.counterAxisAlign || "MIN";
  if (L.wrap) node.layoutWrap = "WRAP";
  return L;
}

function applyBase(node, spec) {
  node.name = spec.name || node.name;
  if (typeof spec.opacity === "number") node.opacity = spec.opacity;
  if (spec.visible === false) node.visible = false;
}

function applyText(node, spec, ctx) {
  const t = spec.text || {};
  const requested = t.fontFamily || (ctx.pack.tokens && ctx.pack.tokens.font && ctx.pack.tokens.font.family) || null;
  const weight = t.fontWeight || 400;
  return loadFont(requested, weight).then(font => {
    if (requested && font.family !== requested) {
      warn(ctx, "字体回退：" + requested + " → " + font.family + "（" + (spec.name || t.characters || "文本") + "）");
    }
    node.fontName = font;
    node.fontSize = t.fontSize || 13;
    node.characters = t.characters == null ? "文本" : String(t.characters);
    if (t.lineHeight) node.lineHeight = { unit: "PIXELS", value: t.lineHeight };
    if (typeof t.letterSpacing === "number") node.letterSpacing = { unit: "PIXELS", value: t.letterSpacing };
    node.textAlignHorizontal = t.align || "LEFT";
    node.textAlignVertical = t.valign || "TOP";
    const mode = t.autoResize || (spec.w != null ? "HEIGHT" : "WIDTH_AND_HEIGHT");
    node.textAutoResize = mode;
    if (spec.w != null && mode !== "WIDTH_AND_HEIGHT") {
      try { node.resize(spec.w, Math.max(1, spec.h || node.height)); } catch (e) { }
    }
    node.fills = [solidPaint(t.color || "#111111")];
  });
}

function applySizing(node, spec, ctx) {
  const L = spec.layout && spec.layout.mode && spec.layout.mode !== "NONE" ? spec.layout : null;
  if (L) {
    node.primaryAxisSizingMode = L.primaryAxisSizing || "AUTO";
    node.counterAxisSizingMode = L.counterAxisSizing || "AUTO";
    const fixed = node.primaryAxisSizingMode === "FIXED" || node.counterAxisSizingMode === "FIXED";
    if (fixed && typeof spec.w === "number" && typeof spec.h === "number") {
      try { node.resize(spec.w, spec.h); } catch (e) {
        warn(ctx, "自动布局尺寸设置失败：" + spec.name + "（" + e.message + "）");
      }
    } else if (fixed && (typeof spec.w !== "number" || typeof spec.h !== "number")) {
      warn(ctx, "自动布局 FIXED 轴缺少尺寸：" + spec.name);
    }
    return;
  }
  if (spec.type !== "text" && typeof spec.w === "number" && typeof spec.h === "number") {
    try { node.resize(spec.w, spec.h); } catch (e) { }
  }
}

function placeInParent(node, spec, parentHasLayout) {
  if (parentHasLayout) {
    if (spec.absolute) {
      try { node.layoutPositioning = "ABSOLUTE"; } catch (e) { }
      if (typeof spec.x === "number") node.x = spec.x;
      if (typeof spec.y === "number") node.y = spec.y;
    }
    return;
  }
  if (typeof spec.x === "number") node.x = spec.x;
  if (typeof spec.y === "number") node.y = spec.y;
}

async function createTypedNode(spec, ctx) {
  switch (spec.type) {
    case "frame": return figma.createFrame();
    case "component": return figma.createComponent();
    case "rect": return figma.createRectangle();
    case "ellipse": return figma.createEllipse();
    case "text": return figma.createText();
    case "image": return figma.createRectangle();
    case "line": return figma.createLine();
    case "instance": {
      const master = ctx.components[spec.componentId] || await ensureComponent(spec.componentId, ctx);
      const inst = master.createInstance();
      if (typeof spec.w === "number") {
        try { inst.resize(spec.w, typeof spec.h === "number" ? spec.h : inst.height); }
        catch (e) { warn(ctx, "实例尺寸调整失败：" + spec.name); }
      }
      applyBase(inst, spec);
      for (const ov of spec.overrides || []) {
        const targets = inst.findAll(n => n.type === "TEXT" && n.name === ov.name);
        if (!targets.length) { warn(ctx, "实例覆写未命中文本层：" + spec.name + " / " + ov.name); continue; }
        const target = targets[0];
        await figma.loadFontAsync(target.fontName);
        target.characters = String(ov.characters);
      }
      return inst;
    }
    default:
      throw new Error("不支持的节点类型：" + spec.type + "（" + (spec.name || "") + "）");
  }
}

async function buildNode(spec, ctx, parent) {
  if (!spec || !spec.type) throw new Error("节点缺少 type：" + JSON.stringify(spec && spec.name));
  if (NODE_TYPES.indexOf(spec.type) < 0) throw new Error("未知节点类型：" + spec.type);

  const node = await createTypedNode(spec, ctx);
  ctx.nodes++;
  applyBase(node, spec);

  if (spec.type === "text") {
    await applyText(node, spec, ctx);
  } else if (spec.type === "instance") {
    // overrides 已在创建时处理
  } else {
    applyFill(node, spec, ctx);
    applyStroke(node, spec);
    applyRadius(node, spec);
    applyEffects(node, spec);
    if (spec.type === "frame" || spec.type === "component") {
      if (spec.clip != null) node.clipsContent = !!spec.clip;
    }
    if (spec.type === "line") {
      if (typeof spec.w === "number") {
        try { node.resize(spec.w, 0); } catch (e) { }
      }
    }
  }

  const hasLayout = (spec.type === "frame" || spec.type === "component") ? !!applyLayout(node, spec) : false;
  if (spec.type === "frame" || spec.type === "component") ctx.layoutFlags.set(node, hasLayout);

  if (parent) parent.appendChild(node);

  if (spec.type === "frame" || spec.type === "component") {
    for (const child of spec.children || []) {
      const childNode = await buildNode(child, ctx, node);
      placeInParent(childNode, child, hasLayout);
    }
  }

  applySizing(node, spec, ctx);
  if (parent) placeInParent(node, spec, !!ctx.layoutFlags.get(parent));
  return node;
}

function componentSpecs(pack) {
  const map = {};
  (pack.components || []).forEach(c => {
    if (!c.id) throw new Error("组件缺少 id：" + (c.name || "未命名"));
    if (map[c.id]) throw new Error("组件 id 重复：" + c.id);
    map[c.id] = c;
  });
  return map;
}

async function importPack(pack) {
  if (!pack || pack.format !== "uipack") throw new Error("不是有效的 uipack.json（format 必须为 uipack）");
  if (!Array.isArray(pack.frames) || !pack.frames.length) throw new Error("uipack.frames 为空");

  const pageW = (pack.page && pack.page.width) || 1920;
  const page = figma.createPage();
  const stamp = new Date().toLocaleString("zh-CN", { hour12: false });
  page.name = "UI Pack · " + (pack.name || "未命名") + " · " + stamp;
  await figma.setCurrentPageAsync(page);

  const ctx = {
    pack: pack,
    assets: pack.assets || {},
    imageCache: {},
    warnings: [],
    seenWarnings: {},
    components: {},
    compSpecs: componentSpecs(pack),
    building: {},
    layoutFlags: new WeakMap(),
    nodes: 0
  };

  const libSpecs = Object.keys(ctx.compSpecs);
  let lib = null;
  if (libSpecs.length) {
    lib = figma.createFrame();
    lib.name = "组件库 / Components";
    lib.fills = [];
    lib.layoutMode = "VERTICAL";
    lib.itemSpacing = 24;
    lib.paddingTop = lib.paddingRight = lib.paddingBottom = lib.paddingLeft = 24;
    lib.primaryAxisSizingMode = "AUTO";
    lib.counterAxisSizingMode = "AUTO";
    lib.x = pageW + 120;
    lib.y = 0;
    page.appendChild(lib);
    ctx.lib = lib;
  }

  // 先构建组件母版（按需、支持嵌套引用）
  for (const id of libSpecs) {
    await ensureComponent(id, ctx);
  }

  // 再构建页面画板
  const roots = [];
  let cursorX = 0;
  for (const spec of pack.frames) {
    const node = await buildNode(spec, ctx, null);
    if (typeof spec.x === "number" || typeof spec.y === "number") {
      node.x = typeof spec.x === "number" ? spec.x : cursorX;
      node.y = typeof spec.y === "number" ? spec.y : 0;
    } else {
      node.x = cursorX;
      node.y = 0;
    }
    cursorX = node.x + node.width + 80;
    page.appendChild(node);
    roots.push(node);
  }

  return {
    roots: roots,
    summary: {
      frames: roots.length,
      nodes: ctx.nodes,
      components: Object.keys(ctx.components).length,
      warnings: ctx.warnings
    }
  };
}

async function ensureComponent(id, ctx) {
  if (ctx.components[id]) return ctx.components[id];
  if (ctx.building[id]) throw new Error("组件循环引用：" + id);
  const spec = ctx.compSpecs[id];
  if (!spec) throw new Error("组件不存在：" + id);

  ctx.building[id] = 1;
  try {
    const node = figma.createComponent();
    ctx.nodes++;
    applyBase(node, spec);
    applyFill(node, spec, ctx);
    applyStroke(node, spec);
    applyRadius(node, spec);
    applyEffects(node, spec);
    if (spec.clip != null) node.clipsContent = !!spec.clip;
    const hasLayout = !!applyLayout(node, spec);
    if (ctx.lib) ctx.lib.appendChild(node);

    for (const child of spec.children || []) {
      const childNode = await buildNode(child, ctx, node);
      placeInParent(childNode, child, hasLayout);
    }
    applySizing(node, spec, ctx);
    ctx.components[id] = node;
    return node;
  } finally {
    delete ctx.building[id];
  }
}
