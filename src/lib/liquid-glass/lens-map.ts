/*
 * 液态玻璃的「透镜位移图」：把一块圆角 / 胶囊形玻璃的边缘折射编码成一张 RGBA 位图，
 * 交给 SVG feDisplacementMap 去扭曲 backdrop（见 components/liquid-glass/liquid-glass.tsx）。
 *
 * 通道约定（与 SVG 滤镜保持一致）：
 * - R / G：x / y 位移，128 为零位移。边缘处沿法线**向内**取样（凸透镜放大），
 *   越靠外沿位移越大，到透镜带内沿归零
 * - B：清晰边缘层的遮罩（255 = 完全清晰，0 = 完全模糊）。滤镜里用它把
 *   「锐利的折射层」叠回「模糊的折射层」，形成边缘透亮、中心雾化的玻璃厚度感
 * - A：恒 255
 *
 * 纯计算、无 DOM 依赖：位图生成与「画到 canvas → data URL」分开，后者只在浏览器里做。
 */

export interface LensMapSpec {
  /** 玻璃的 CSS 像素宽高 */
  width: number;
  height: number;
  /** 圆角（CSS px）；胶囊传 height / 2 */
  radius: number;
  /** 透镜带宽度（CSS px）：从边缘向内多远之内有折射 */
  bezel: number;
  /** 清晰边缘层占透镜带的比例（0~1；0 = 不要清晰层）：最外沿这一段完全清晰，向内平滑淡出 */
  ring: number;
  /** 位移随边缘距离的衰减指数（>1 更集中在最外沿） */
  power: number;
  /** 位图相对 CSS px 的倍率（1~2） */
  pixelRatio: number;
}

export interface LensMap {
  width: number;
  height: number;
  /** RGBA，长度 = width * height * 4 */
  data: Uint8ClampedArray;
}

/** 位图边长上限：超大玻璃（异常尺寸）直接降采样，避免一次生成几百万像素 */
const MAX_SIDE = 2048;

/** 缓存键：尺寸与参数都参与，同一块玻璃重复挂载时不必重算 */
export function lensMapSpecKey(spec: LensMapSpec): string {
  return [
    Math.round(spec.width),
    Math.round(spec.height),
    Math.round(spec.radius),
    Math.round(spec.bezel),
    spec.ring.toFixed(3),
    spec.power.toFixed(3),
    spec.pixelRatio.toFixed(2),
  ].join("|");
}

/** 把规格收敛到合法范围（尺寸取整、圆角不超过半边长、倍率夹在 1~2） */
function normalize(spec: LensMapSpec) {
  const pixelRatio = Math.min(
    2,
    Math.max(1, Number.isFinite(spec.pixelRatio) ? spec.pixelRatio : 1),
  );
  const width = Math.max(1, Math.min(MAX_SIDE, Math.round(spec.width * pixelRatio)));
  const height = Math.max(1, Math.min(MAX_SIDE, Math.round(spec.height * pixelRatio)));
  const radius = Math.min(Math.max(0, spec.radius * pixelRatio), Math.min(width, height) / 2);
  const bezel = Math.max(0, spec.bezel * pixelRatio);
  const ring = Math.min(1, Math.max(0, spec.ring));
  const power = Math.max(1, spec.power);
  return { width, height, radius, bezel, ring, power };
}

/**
 * 生成透镜位移图。
 *
 * 每个像素先求「到圆角矩形边界的带符号距离」（SDF）：负值在内部。
 * 落在透镜带内（距边 < bezel）的像素按法线方向向内偏移，强度按 (1 - e/bezel)^power 衰减。
 */
export function buildLensMap(spec: LensMapSpec): LensMap {
  const { width, height, radius, bezel, ring, power } = normalize(spec);
  const data = new Uint8ClampedArray(width * height * 4);
  const halfW = width / 2;
  const halfH = height / 2;
  const innerW = halfW - radius;
  const innerH = halfH - radius;

  for (let y = 0; y < height; y += 1) {
    const py = y + 0.5 - halfH;
    const absY = Math.abs(py);
    const qy = absY - innerH;
    const oy = qy > 0 ? qy : 0;
    for (let x = 0; x < width; x += 1) {
      const px = x + 0.5 - halfW;
      const absX = Math.abs(px);
      const qx = absX - innerW;
      const ox = qx > 0 ? qx : 0;
      const outside = Math.sqrt(ox * ox + oy * oy);
      // 带符号距离：外部取欧氏距离，内部取 max(qx, qy)，再减去圆角半径
      const signed = outside + Math.min(Math.max(qx, qy), 0) - radius;
      const index = (y * width + x) * 4;
      data[index + 3] = 255;

      if (bezel <= 0) {
        data[index] = 128;
        data[index + 1] = 128;
        continue;
      }

      // 到边缘的距离（形状内为正）；形状外（圆角缺口处）按贴边处理
      const edge = signed < 0 ? -signed : 0;
      if (edge >= bezel) {
        data[index] = 128;
        data[index + 1] = 128;
        continue;
      }

      // 法线（指向外侧）
      let nx = 0;
      let ny = 0;
      if (outside > 0) {
        nx = (ox / outside) * Math.sign(px);
        ny = (oy / outside) * Math.sign(py);
      } else if (qx > qy) {
        nx = Math.sign(px);
      } else {
        ny = Math.sign(py);
      }

      const t = 1 - edge / bezel;
      const amount = t ** power;
      data[index] = 128 - nx * amount * 127;
      data[index + 1] = 128 - ny * amount * 127;
      // 清晰层遮罩：最外沿 ring 比例内完全清晰，向内按 smoothstep 淡出到 0
      const ringT = ring > 0 ? Math.min(1, t / ring) : 0;
      data[index + 2] = ringT * ringT * (3 - 2 * ringT) * 255;
    }
  }

  return { width, height, data };
}
