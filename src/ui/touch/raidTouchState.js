// @ts-check
let raidTouchActive = false;

export function setRaidTouchActive(on) {
  raidTouchActive = !!on;
}

export function isRaidTouchActive() {
  return raidTouchActive;
}