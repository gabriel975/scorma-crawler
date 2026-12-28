// @ts-check
/**
 * Place full-map landmark labels so every name stays readable and none overlap.
 * Coordinates are canvas pixels. Wing names are never passed in.
 */

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function inside(box, width, height, pad) {
  return box.x >= pad && box.y >= pad && box.x + box.w <= width - pad && box.y + box.h <= height - pad;
}

/**
 * @param {Array<{ name: string, cx: number, cy: number }>} labels
 * @param {{ width: number, height: number, fontSize?: number, measure: (name: string, fontSize: number) => number }} opts
 */
export function placeMapLabels(labels, opts) {
  const width = opts.width;
  const height = opts.height;
  const fontSize = opts.fontSize || 12;
  const pad = 3;
  const lineH = fontSize + 3;
  const placed = [];
  const ordered = [...labels].sort((a, b) => b.name.length - a.name.length || a.name.localeCompare(b.name));
  const offsets = [];
  for (let ring = 0; ring <= 8; ring++) {
    const step = Math.max(8, Math.round(fontSize * 0.9));
    if (ring === 0) offsets.push([0, 0]);
    else {
      for (let i = -ring; i <= ring; i++) {
        offsets.push([i * step, -ring * step], [i * step, ring * step]);
      }
      for (let i = -ring + 1; i <= ring - 1; i++) {
        offsets.push([-ring * step, i * step], [ring * step, i * step]);
      }
    }
  }

  for (const label of ordered) {
    const w = Math.ceil(opts.measure(label.name, fontSize)) + 6;
    const h = lineH;
    let chosen = null;
    for (const [dx, dy] of offsets) {
      const box = {
        name: label.name,
        x: Math.round(label.cx + dx - w / 2),
        y: Math.round(label.cy + dy - h / 2),
        w,
        h,
        cx: label.cx,
        cy: label.cy,
      };
      if (!inside(box, width, height, pad)) continue;
      if (placed.some((p) => overlaps(box, p))) continue;
      chosen = box;
      break;
    }
    if (!chosen) {
      chosen = {
        name: label.name,
        x: Math.max(pad, Math.min(width - pad - w, Math.round(label.cx - w / 2))),
        y: Math.max(pad, Math.min(height - pad - h, Math.round(label.cy - h / 2))),
        w,
        h,
        cx: label.cx,
        cy: label.cy,
      };
      // Search the canvas for any free slot so a name is never dropped or left overlapping.
      outer: for (let y = pad; y <= height - pad - h; y += Math.max(2, Math.floor(h / 2))) {
        for (let x = pad; x <= width - pad - w; x += 4) {
          const box = { ...chosen, x, y };
          if (placed.some((p) => overlaps(box, p))) continue;
          chosen = box;
          break outer;
        }
      }
    }
    placed.push(chosen);
  }
  return placed;
}

export function mapLabelsOverlap(placed) {
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      if (overlaps(placed[i], placed[j])) return true;
    }
  }
  return false;
}
