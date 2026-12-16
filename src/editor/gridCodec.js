/** RLE + base64 encode a tile grid for smaller map/preset exports. */
export function encodeGrid(grid) {
  const arr = grid instanceof Uint8Array ? grid : Uint8Array.from(grid);
  const runs = [];
  let i = 0;
  while (i < arr.length) {
    const v = arr[i];
    let n = 1;
    while (i + n < arr.length && arr[i + n] === v && n < 255) n++;
    runs.push(v, n);
    i += n;
  }
  let bin = '';
  for (const b of runs) bin += String.fromCharCode(b);
  return { encoding: 'rle-b64', length: arr.length, data: btoa(bin) };
}

/** Accept RLE payload or plain number[] / Uint8Array (back-compat). */
export function decodeGrid(payload, expectedLen) {
  if (!payload) return new Uint8Array(expectedLen || 0);
  if (payload.encoding === 'rle-b64') {
    const bin = atob(payload.data);
    const out = new Uint8Array(payload.length || expectedLen || 0);
    let o = 0;
    for (let i = 0; i + 1 < bin.length; i += 2) {
      const v = bin.charCodeAt(i);
      const n = bin.charCodeAt(i + 1);
      for (let k = 0; k < n && o < out.length; k++) out[o++] = v;
    }
    return out;
  }
  return Uint8Array.from(payload);
}

export function ensureGridArray(grid, len) {
  if (Array.isArray(grid)) return grid;
  if (grid instanceof Uint8Array) return Array.from(grid);
  return Array.from(decodeGrid(grid, len));
}
