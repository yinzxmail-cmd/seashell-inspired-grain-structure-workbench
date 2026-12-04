// Project each A road onto the build plane. A full-width B strip must
// clear that footprint at every point, including at both of its end faces.
function clipBand(points, boundary, sign) {
  const clipped = [];
  let before = points.at(-1);
  for (const point of points) {
    if ((before[1] > boundary) !== (point[1] > boundary)) {
      const t = (boundary - before[1]) / (point[1] - before[1]);
      clipped.push([before[0] + (point[0] - before[0]) * t, boundary]);
    }
    if ((point[1] - boundary) * sign >= 0) clipped.push(point);
    before = point;
  }
  return clipped;
}

function layout(tracks, length, breadth, width, pitch, swap, phase) {
  const radius = width / 2;
  const clearance = width * 0.05;
  const first = radius + phase * pitch;
  const count = Math.max(0, 1 + Math.floor((breadth - radius - first + 1e-9) / pitch));
  const blocked = Array.from({ length: count }, () => []);
  const place = swap ? ([u, v]) => [v, u] : point => point;
  for (const { startFace, endFace } of tracks) {
    const polygon = [startFace[0], endFace[0], endFace[1], startFace[1]].map(place);
    const across = polygon.map(point => point[1]);
    const low = Math.max(0, Math.ceil((Math.min(...across) - radius - clearance - first) / pitch));
    const high = Math.min(count - 1, Math.floor((Math.max(...across) + radius + clearance - first) / pitch));
    for (let i = low; i <= high; i++) {
      const center = first + i * pitch;
      const strip = clipBand(clipBand(polygon, center - radius - clearance, 1), center + radius + clearance, -1);
      if (!strip.length) continue;
      const along = strip.map(point => point[0]);
      blocked[i].push([Math.min(...along) - clearance, Math.max(...along) + clearance]);
    }
  }
  const roads = [];
  let total = 0;
  for (const [row, exclusions] of blocked.entries()) {
    const center = first + row * pitch;
    const face = u => swap
      ? [[center + radius, u], [center - radius, u]]
      : [[u, center - radius], [u, center + radius]];
    function add(start, end) {
      if (end - start < width) return;
      roads.push({ startFace: face(start), endFace: face(end), width });
      total += end - start;
    }
    exclusions.sort((a, b) => a[0] - b[0]);
    let cursor = 0;
    for (const [start, end] of exclusions) {
      if (start >= length) break;
      add(cursor, start);
      cursor = Math.max(cursor, end);
    }
    add(cursor, length);
  }
  return { roads, total };
}

export function planPhaseB(specimen, range, limit = 12000) {
  const { width, height, plan } = specimen;
  const pitch = plan.width;
  let count = 0;
  const layers = plan.layers.map(({ tracks }, index) => {
    if (index + 1 < range[0] || index + 1 > range[1]) return { tracks: [] };
    if (Math.floor(Math.max(width, height) / pitch) > limit) throw Error("Too many material B roads. Increase strand diameter or reduce specimen size.");
    let best = { roads: [], total: 0 };
    for (const swap of [false, true]) {
      for (const offset of [0, 0.25, 0.5, 0.75]) {
        const candidate = layout(tracks, swap ? height : width, swap ? width : height, plan.width, pitch, swap, offset);
        if (candidate.total > best.total) best = candidate;
      }
    }
    count += best.roads.length;
    if (count > limit) throw Error("Too many material B roads. Increase strand diameter or reduce specimen size.");
    return { tracks: best.roads };
  });
  return { ...plan, layers, count };
}

