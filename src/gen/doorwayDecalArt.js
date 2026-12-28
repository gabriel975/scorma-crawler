// @ts-check
import { TILE_IDX } from './tileIndices.js';

/** Logical inset (px) for doorway rectangles on a 16×16 decal tile. */
export const DOOR_INSET = 3;

export const DOORWAY_KIND = {
  H0: 'doorway_h0',
  H1: 'doorway_h1',
  H_MID: 'doorway_h_mid',
  V0: 'doorway_v0',
  V1: 'doorway_v1',
  V_MID: 'doorway_v_mid',
  SINGLE: 'doorway_single',
};

export const DOORWAY_TILE_BY_KIND = {
  [DOORWAY_KIND.H0]: TILE_IDX.DECAL_DOORWAY_H0,
  [DOORWAY_KIND.H1]: TILE_IDX.DECAL_DOORWAY_H1,
  [DOORWAY_KIND.H_MID]: TILE_IDX.DECAL_DOORWAY_H_MID,
  [DOORWAY_KIND.V0]: TILE_IDX.DECAL_DOORWAY_V0,
  [DOORWAY_KIND.V1]: TILE_IDX.DECAL_DOORWAY_V1,
  [DOORWAY_KIND.V_MID]: TILE_IDX.DECAL_DOORWAY_V_MID,
  [DOORWAY_KIND.SINGLE]: TILE_IDX.DECAL_DOORWAY_SINGLE,
};

/**
 * @param {number} index — position along span (0 .. count-1)
 * @param {number} count
 * @param {boolean} horizontal
 */
export function doorwayKindForSlot(index, count, horizontal) {
  if (count <= 1) return DOORWAY_KIND.SINGLE;
  if (horizontal) {
    if (index <= 0) return DOORWAY_KIND.H0;
    if (index >= count - 1) return DOORWAY_KIND.H1;
    return DOORWAY_KIND.H_MID;
  }
  if (index <= 0) return DOORWAY_KIND.V0;
  if (index >= count - 1) return DOORWAY_KIND.V1;
  return DOORWAY_KIND.V_MID;
}

/**
 * @param {number} index
 * @param {number} count
 * @param {boolean} horizontal
 */
export function doorwayTileIndexForSlot(index, count, horizontal) {
  return DOORWAY_TILE_BY_KIND[doorwayKindForSlot(index, count, horizontal)];
}

/** @param {number} count @param {boolean} horizontal */
export function doorwayKindsForSpan(count, horizontal) {
  const kinds = [];
  for (let i = 0; i < count; i++) kinds.push(doorwayKindForSlot(i, count, horizontal));
  return kinds;
}