import { ui } from './dom.js';

export const PHONE_LAYOUT_MQ = '(max-width: 480px), (max-height: 520px) and (orientation: landscape)';

const PHONE_LOG_LINES = 3;
const PHONE_LOG_LINE_PX = 13;

export function isPhoneHudViewport() {
  if (typeof window !== 'undefined') {
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    if (w > 0 && w <= 480) return true;
    if (h > 0 && h <= 520 && w > h) return true;
  }
  return typeof matchMedia !== 'undefined' && matchMedia(PHONE_LAYOUT_MQ).matches;
}

function isLandscapePhone() {
  return typeof matchMedia !== 'undefined' && matchMedia('(max-height: 520px) and (orientation: landscape)').matches;
}

function measureScrollHeight(el, maxCap) {
  if (!el) return 0;
  const prevMax = el.style.maxHeight;
  el.style.maxHeight = `${maxCap}px`;
  const h = el.scrollHeight;
  el.style.maxHeight = prevMax;
  return h;
}

function clearOverlayInlineStyles(shell) {
  for (const sel of ['.death-panel', '.spectate-hud', '.log']) {
    const el = shell.querySelector(sel);
    if (!el) continue;
    for (const prop of ['top', 'bottom', 'left', 'right', 'maxHeight', 'width', 'maxWidth']) {
      el.style.removeProperty(prop);
    }
  }
}

function boxFromEl(el) {
  if (!el || getComputedStyle(el).display === 'none') return null;
  const b = el.getBoundingClientRect();
  if (b.width < 1 || b.height < 1) return null;
  return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height };
}

/**
 * Measure raid HUD chrome and place log / overlays without overlap.
 * @param {import('./hud.js').Hud} hud
 */
export function layoutRaidHud(hud) {
  const shell = ui();
  if (!shell || !hud?.root) return;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const phone = isPhoneHudViewport();
  const landscape = isLandscapePhone();
  const death = shell.querySelector('.death-panel');
  const spectate = shell.querySelector('.spectate-hud');
  const needOverlays = !!(death || spectate);
  const laptopOverlays = !phone && needOverlays && vh <= 768;

  shell.classList.toggle('hud-phone-layout', phone);
  hud.root.classList.toggle('hud-phone-layout', phone);
  shell.classList.toggle('hud-compact-layout', phone || laptopOverlays);

  if (!phone && !laptopOverlays) {
    for (const key of [
      '--phone-safe-top', '--phone-toast-top', '--phone-safe-bottom', '--phone-col-left',
      '--phone-spectate-top', '--phone-death-max-h', '--phone-hud-top-left', '--raid-log-top',
      '--phone-squad-max-h',
    ]) {
      shell.style.removeProperty(key);
      hud.root.style.removeProperty(key);
    }
    clearOverlayInlineStyles(shell);
    hud.root.querySelector('.squad')?.classList.remove('squad-phone-compact');
    const sq = hud.root.querySelector('.squad');
    const blEarly = hud.root.querySelector('.hud-bl')?.getBoundingClientRect();
    if (sq) {
      sq.style.removeProperty('maxHeight');
      sq.style.removeProperty('overflowY');
      sq.style.removeProperty('top');
      sq.style.removeProperty('left');
      sq.style.removeProperty('gap');
      sq.querySelectorAll('.mate').forEach((m) => {
        m.style.removeProperty('padding');
        m.style.removeProperty('fontSize');
        const d = m.querySelector('.mdef');
        if (d) d.style.removeProperty('fontSize');
      });
    }
    if (hud.logEl) {
      for (const line of hud.logEl.children) line.style.removeProperty('display');
      hud.logEl.style.removeProperty('maxHeight');
      hud.logEl.style.overflowY = '';
    }
    clampSquadAboveVitals(sq, blEarly, hud.root);
    suppressDesktopHint(hud, sq, vh);
    positionHintAvoidSquad(hud, sq, vh);
    return;
  }

  if (phone) {
    layoutPhoneRaidHud(hud, shell, { landscape, vw, vh });
    return;
  }

  layoutLaptopRaidHud(hud, shell, { death, spectate, needOverlays, vw, vh });
}

/** Phone: reserved columns, squad → overlays → log last. */
function layoutPhoneRaidHud(hud, shell, { landscape, vw, vh }) {
  const gap = 6;
  const spectating = shell.classList.contains('raid-spectating');
  const death = shell.querySelector('.death-panel');
  const spectate = shell.querySelector('.spectate-hud');
  const squad = hud.root.querySelector('.squad');
  const hudTl = hud.root.querySelector('.hud-tl');
  const blEl = hud.root.querySelector('.hud-bl');
  const brEl = hud.root.querySelector('.hud-br');

  if (death) clearPanelInline(death);
  if (spectate) clearPanelInline(spectate);

  squad?.classList.add('squad-phone-compact');

  const bossWrap = hud.root.querySelector('.boss-under-timer');
  if (bossWrap) {
    if (death || spectate) bossWrap.style.display = 'none';
    else if (hud.root.classList.contains('hud-boss-active')) bossWrap.style.removeProperty('display');
    else bossWrap.style.display = 'none';
  }

  const zones = measurePhoneZones(hud, shell, { landscape, gap, blEl, brEl, hudTl, vh });
  shell.style.setProperty('--phone-col-left', `${zones.colLeft}px`);
  shell.style.setProperty('--phone-hud-top-left', `${zones.colLeft}px`);
  hud.root.style.setProperty('--phone-hud-top-left', `${zones.colLeft}px`);
  shell.style.setProperty('--phone-safe-top', `${zones.headerBottom + gap}px`);
  shell.style.setProperty('--phone-safe-bottom', `${zones.vitalsTop - gap}px`);
  shell.style.setProperty(
    '--phone-toast-top',
    landscape ? `${zones.headerBottom + gap}px` : `${zones.midBandTop}px`,
  );

  layoutPhoneSquad(squad, zones, landscape, shell, hud.root);
  tuckBossMsgs(shell, hud, zones.headerBottom, gap, landscape);
  tuckPhoneMsgs(shell, death, landscape);
  layoutPhonePromptRow(shell, zones, vh, gap, landscape);

  const bannerLive = hud.biomeBannerEl && getComputedStyle(hud.biomeBannerEl).display !== 'none'
    && hud.biomeBannerEl.getBoundingClientRect().height > 8;
  if (spectating && spectate && death) {
    if (landscape && bannerLive) {
      layoutPortraitOverlayBand(death, spectate, 'pair', zones, gap);
    } else if (landscape) {
      layoutLandscapeSpectatePair(death, spectate, {
        overlayTop: zones.headerBottom + gap,
        rightChromeBottom: zones.vitalsTop - gap,
        leftChromeBottom: zones.vitalsTop - gap,
        stackLimit: zones.vitalsTop - gap,
        gap,
        squad,
        br: zones.br,
        brEl,
      });
    } else {
      layoutPortraitOverlayBand(death, spectate, 'pair', zones, gap);
    }
  } else if (spectating && spectate) {
    if (landscape) {
      layoutLandscapeSpectateSolo(spectate, {
        gap,
        br: zones.br,
        brEl,
        squad,
      }, zones);
    } else {
      layoutPortraitOverlayBand(null, spectate, 'spectate', zones, gap);
    }
  } else if (death) {
    if (landscape) {
      layoutDeathOnly(death, {
        landscape: true,
        overlayTop: zones.headerBottom + gap,
        rightChromeBottom: zones.vitalsTop - gap,
        overlayBottom: zones.vitalsTop - gap,
        gap,
        hud,
        colLeft: zones.colLeft,
      });
    } else {
      layoutPortraitOverlayBand(death, null, 'death', zones, gap);
    }
  }

  const obstacles = collectPhoneObstacles(hud, shell, zones, landscape);
  layoutPhoneLogLast(hud, shell, zones, landscape, obstacles);

  if (landscape && spectate && shell.classList.contains('raid-spectating') && brEl && zones.br) {
    const stackLimit = zones.br.top - gap;
    fitSpectateBesideBossChrome(spectate, brEl, vw, gap);
    fitSpectatePanel(
      spectate,
      parseFloat(spectate.style.top) || spectate.getBoundingClientRect().top,
      stackLimit,
      gap,
    );
    ensureSpectateLeaveVisible(spectate, stackLimit, gap, death);
  }

  if (landscape && spectating && death && spectate && !bannerLive) {
    const stackLimit = zones.vitalsTop - gap;
    pinLandscapeSpectateBelowDeath(death, spectate, stackLimit, gap);
  }
  finalizePhoneOverlayButtons(death, spectate, zones, landscape, gap);

  suppressDesktopHint(hud, squad, vh);
  positionHintAvoidSquad(hud, squad, vh);
}

function phoneHeaderBottom(hud) {
  const topStack = hud.hudTop?.getBoundingClientRect().bottom ?? 0;
  const banner = hud.biomeBannerEl;
  const bannerBottom = banner && getComputedStyle(banner).display !== 'none'
    ? banner.getBoundingClientRect().bottom
    : 0;
  return Math.max(topStack, bannerBottom);
}

function measurePhoneZones(hud, shell, { landscape, gap, blEl, brEl, hudTl, vh }) {
  const headerBottom = phoneHeaderBottom(hud);
  const bl = blEl?.getBoundingClientRect();
  const br = brEl?.getBoundingClientRect();
  const vitalsTop = Math.min(bl?.top ?? window.innerHeight, br?.top ?? window.innerHeight);
  const tl = hudTl?.getBoundingClientRect();
  const colLeft = landscape
    ? Math.max(152, Math.ceil((tl?.right ?? 150) + gap))
    : Math.max(126, Math.ceil((tl?.right ?? 118) + gap));
  const toastTop = headerBottom + gap;
  const bossTight = hud.root.classList.contains('hud-boss-active');
  const deepTight = hud.root.classList.contains('hud-deep-active');
  let logLines = PHONE_LOG_LINES;
  if (!landscape) {
    if (vh < 700) logLines = 2;
    if (vh < 700 && bossTight && deepTight) logLines = 1;
  }
  const logReserve = logLines * PHONE_LOG_LINE_PX + 4;
  let midBandTop = toastTop + logReserve + gap;
  const banner = hud.biomeBannerEl;
  const bannerLive = banner && getComputedStyle(banner).display !== 'none'
    && banner.getBoundingClientRect().height > 8;
  if (landscape && bannerLive) midBandTop = headerBottom + gap;

  return {
    headerBottom,
    vitalsTop,
    colLeft,
    toastTop,
    midBandTop,
    logReserve,
    logLines,
    gap,
    tl,
    bl,
    br,
    vw: window.innerWidth,
    vh: window.innerHeight,
  };
}

function layoutPhoneSquad(squad, zones, landscape, shell, hudRoot) {
  if (!squad) return;
  const squadBox = squad.getBoundingClientRect();
  const squadTop = squadBox.top;
  const cap = Math.max(landscape ? 66 : 52, zones.vitalsTop - zones.gap - squadTop);
  shell.style.setProperty('--phone-squad-max-h', `${cap}px`);
  hudRoot.style.setProperty('--phone-squad-max-h', `${cap}px`);
  squad.style.maxHeight = `${cap}px`;
  squad.style.overflowY = squad.scrollHeight > cap + 2 ? 'auto' : 'visible';
}

function portraitOverlayLeft(zones, gap) {
  const blRight = zones.bl?.right ?? 0;
  return Math.max(zones.colLeft, Math.ceil(blRight + gap));
}

function layoutPortraitOverlayBand(death, spectate, mode, zones, gap) {
  const colLeft = portraitOverlayLeft(zones, gap);
  const bandTop = zones.midBandTop;
  const bandBottom = zones.vitalsTop - gap;

  if (bandBottom <= bandTop + 48) {
    if (death) layoutDeathOnly(death, {
      landscape: false,
      overlayTop: bandTop,
      overlayBottom: bandBottom,
      gap,
      hud: null,
      colLeft,
    });
    if (spectate) layoutSpectateOnly(spectate, {
      landscape: false,
      overlayTop: bandTop,
      overlayBottom: bandBottom,
      leftChromeBottom: bandBottom,
      gap,
      squad: null,
      headerBottom: zones.headerBottom,
      colLeft,
    });
    return;
  }

  if (mode === 'pair' && death && spectate) {
    death.classList.remove('death-panel-minimal', 'death-panel-ultra');
    if (window.innerHeight < 680) death.classList.add('death-panel-minimal');
    spectate.classList.add('spectate-tight', 'spectate-minimal');
    spectate.style.left = `${colLeft}px`;
    spectate.style.right = '10px';
    spectate.style.bottom = 'auto';
    death.style.left = `${colLeft}px`;
    death.style.right = '10px';
    death.style.bottom = 'auto';
    const specFloor = 40;
    let specTop = bandBottom - specFloor;
    for (let attempt = 0; attempt < 36; attempt++) {
      spectate.style.top = `${specTop}px`;
      fitSpectatePanel(spectate, specTop, bandBottom, gap);
      const deathLimit = specTop - gap;
      death.style.top = `${bandTop}px`;
      fitDeathPanel(death, bandTop, deathLimit, 96);
      const need = panelVisibleHeight(death);
      const cap = deathLimit - bandTop;
      const okDeath = overlayButtonsVisible(death) && need <= cap + 2;
      const okSpec = overlayButtonsVisible(spectate);
      if (okDeath && okSpec) break;
      specTop -= 4;
      if (specTop < bandTop + 96 + gap + specFloor) {
        fitDeathPanel(death, bandTop, deathLimit, 96);
        fitSpectatePanel(spectate, Math.max(bandTop + 96 + gap, specTop), bandBottom, gap);
        break;
      }
    }
    const dr = death.getBoundingClientRect();
    if (spectate.getBoundingClientRect().top < dr.bottom + gap - 2) {
      const st = dr.bottom + gap;
      spectate.style.top = `${st}px`;
      fitSpectatePanel(spectate, st, bandBottom, gap);
    }
    death.style.zIndex = '50';
    spectate.style.zIndex = '49';
    pinLandscapeSpectateBelowDeath(death, spectate, bandBottom, gap);
    ensureSpectateLeaveVisible(spectate, bandBottom, gap, death);
    return;
  }

  if (mode === 'death' && death) {
    death.style.left = `${colLeft}px`;
    death.style.right = '10px';
    death.style.top = `${bandTop}px`;
    fitDeathPanel(death, bandTop, bandBottom, 88);
    return;
  }

  if (mode === 'spectate' && spectate) {
    spectate.style.left = `${colLeft}px`;
    spectate.style.right = '10px';
    spectate.style.top = `${bandTop}px`;
    fitSpectatePanel(spectate, bandTop, bandBottom, gap);
  }
}

function finalizePhoneOverlayButtons(death, spectate, zones, landscape, gap) {
  const deathOk = death && overlayButtonsVisible(death);
  const specOk = !spectate || getComputedStyle(spectate).display === 'none' || overlayButtonsVisible(spectate);
  if (deathOk && specOk) return;
  if (!landscape && death && spectate
    && getComputedStyle(death).display !== 'none'
    && getComputedStyle(spectate).display !== 'none') {
    return;
  }
  if (!death || getComputedStyle(death).display === 'none') {
    if (spectate) {
      const lim = landscape && zones.br ? zones.br.top - gap : zones.vitalsTop - gap;
      ensureSpectateLeaveVisible(spectate, lim, gap);
    }
    return;
  }
  const stackLimit = landscape && zones.br ? zones.br.top - gap : zones.vitalsTop - gap;
  let cap = stackLimit;
  if (spectate && getComputedStyle(spectate).display !== 'none') {
    cap = Math.min(cap, spectate.getBoundingClientRect().top - gap);
  }
  const top = death.getBoundingClientRect().top;
  for (let i = 0; i < 12; i++) {
    fitDeathPanel(death, top, cap, 72);
    if (overlayButtonsVisible(death)) break;
    cap -= 6;
    if (cap < top + 72) break;
  }
  if (spectate && getComputedStyle(spectate).display !== 'none') {
    const specTop = death.getBoundingClientRect().bottom + gap;
    spectate.style.top = `${specTop}px`;
    ensureSpectateLeaveVisible(spectate, stackLimit, gap, death);
  }
}

/** @param {HTMLElement | null} [_death] ignored; kept for call-site compatibility */
function ensureSpectateLeaveVisible(spectate, limitBottom, gap, _death = null) {
  if (!spectate) return;
  const leave = spectate.querySelector('.btn');
  for (let i = 0; i < 20; i++) {
    if (overlayButtonsVisible(spectate)) return;
    spectate.classList.add('spectate-tight', 'spectate-minimal');
    let top = parseFloat(spectate.style.top) || spectate.getBoundingClientRect().top;
    let room = Math.max(52, limitBottom - top - gap);
    if (leave) {
      let need = Math.ceil(leave.getBoundingClientRect().bottom - top) + 8;
      if (need > room && top > 32) {
        const lift = need - room;
        top = Math.max(32, top - lift);
        spectate.style.top = `${top}px`;
        room = Math.max(52, limitBottom - top - gap);
        need = Math.ceil(leave.getBoundingClientRect().bottom - top) + 8;
      }
      spectate.style.maxHeight = `${Math.min(room, Math.max(need, 52))}px`;
    }
    spectate.style.overflowY = 'visible';
    fitSpectatePanel(spectate, top, limitBottom, gap);
    if (leave) {
      const sr = spectate.getBoundingClientRect();
      const lr = leave.getBoundingClientRect();
      if (lr.bottom > sr.bottom + 1) {
        spectate.style.maxHeight = `${Math.min(room, Math.ceil(lr.bottom - sr.top) + 6)}px`;
      }
    }
  }
}

function collectPhoneObstacles(hud, shell, zones, landscape) {
  const list = [];
  const push = (sel) => {
    const el = hud.root.querySelector(sel) || shell.querySelector(sel);
    const b = boxFromEl(el);
    if (b) list.push(b);
  };
  push('.hud-tl');
  push('.squad');
  push('.hud-bl');
  push('.hud-br');
  push('.death-panel');
  push('.spectate-hud');
  push('.hud-top');
  return list;
}

/** Log is always placed after every other panel; right column only on portrait. */
function layoutPhoneLogLast(hud, shell, zones, landscape, obstacles) {
  const log = hud.logEl;
  if (!log || getComputedStyle(log).display === 'none') return;

  const gap = zones.gap;
  const maxLogH = (zones.logLines ?? PHONE_LOG_LINES) * PHONE_LOG_LINE_PX;

  if (landscape) {
    const deathEl = shell.querySelector('.death-panel');
    const specEl = shell.querySelector('.spectate-hud');
    const overlayActive = (deathEl && getComputedStyle(deathEl).display !== 'none')
      || (specEl && getComputedStyle(specEl).display !== 'none');

    if (overlayActive) {
      const squadRect = hud.root.querySelector('.squad')?.getBoundingClientRect();
      let logTop = Math.max(zones.headerBottom + gap, (squadRect?.bottom ?? 0) + gap);
      let logBottom = zones.vitalsTop - gap;
      const logLeft = 12;
      const logRight = Math.max(logLeft + 48, zones.colLeft - gap);
      const clipsLogColumn = (el) => {
        if (!el || getComputedStyle(el).display === 'none') return false;
        const r = el.getBoundingClientRect();
        return r.right > logLeft + 4 && r.left < logRight - 4;
      };
      if (specEl && clipsLogColumn(specEl)) {
        logBottom = Math.min(logBottom, specEl.getBoundingClientRect().top - gap);
      }
      if (deathEl && clipsLogColumn(deathEl)) {
        logBottom = Math.min(logBottom, deathEl.getBoundingClientRect().top - gap);
      }
      if (logBottom <= logTop + PHONE_LOG_LINE_PX + 2) {
        log.style.left = 'auto';
        log.style.right = '10px';
        log.style.width = 'min(168px, 42vw)';
        log.style.maxWidth = 'min(168px, 42vw)';
        logTop = zones.headerBottom + gap;
        logBottom = zones.vitalsTop - gap;
      } else {
        log.style.left = '12px';
        log.style.right = 'auto';
        log.style.width = `min(200px, calc(${zones.colLeft}px - 24px))`;
        log.style.maxWidth = `min(200px, calc(${zones.colLeft}px - 24px))`;
      }
      log.style.alignItems = 'flex-start';
      log.style.top = `${logTop}px`;
      log.style.bottom = 'auto';
      log.style.maxHeight = `${Math.max(PHONE_LOG_LINE_PX, Math.min(maxLogH, logBottom - logTop))}px`;
    } else {
      const squadRect = hud.root.querySelector('.squad')?.getBoundingClientRect();
      const top = Math.max(zones.headerBottom + gap, (squadRect?.bottom ?? 0) + gap, 6);
      const bottom = zones.vitalsTop - gap;
      log.style.left = '12px';
      log.style.right = 'auto';
      log.style.width = `min(200px, calc(${zones.colLeft}px - 24px))`;
      log.style.maxWidth = `min(200px, calc(${zones.colLeft}px - 24px))`;
      log.style.alignItems = 'flex-start';
      log.style.top = `${top}px`;
      log.style.bottom = 'auto';
      log.style.maxHeight = `${Math.max(24, Math.min(maxLogH, bottom - top))}px`;
    }
  } else {
    const deathEl = shell.querySelector('.death-panel');
    const specEl = shell.querySelector('.spectate-hud');
    const overlayActive = (deathEl && getComputedStyle(deathEl).display !== 'none')
      || (specEl && getComputedStyle(specEl).display !== 'none');
    const logTop = zones.toastTop;
    let logBottom = Math.min(zones.midBandTop - gap, zones.vitalsTop - gap);
    if (overlayActive) {
      log.style.left = 'auto';
      log.style.right = '10px';
      log.style.width = 'min(176px, 46vw)';
      log.style.maxWidth = 'min(176px, 46vw)';
      logBottom = Math.max(logTop + PHONE_LOG_LINE_PX, logBottom);
    } else {
      log.style.left = `${zones.colLeft}px`;
      log.style.right = '10px';
      log.style.width = 'auto';
      log.style.maxWidth = 'none';
    }
    log.style.alignItems = 'flex-start';
    log.style.top = `${logTop}px`;
    log.style.bottom = 'auto';
    let band = Math.min(maxLogH, logBottom - logTop);
    if (band < PHONE_LOG_LINE_PX && log.childElementCount > 0) {
      band = Math.min(maxLogH, Math.max(PHONE_LOG_LINE_PX, zones.midBandTop - gap - logTop));
    }
    log.style.maxHeight = `${Math.max(PHONE_LOG_LINE_PX, band)}px`;
  }

  const deathEl = shell.querySelector('.death-panel');
  const specEl = shell.querySelector('.spectate-hud');
  const overlayHud = (deathEl && getComputedStyle(deathEl).display !== 'none')
    || (specEl && getComputedStyle(specEl).display !== 'none');
  log.style.display = '';
  log.style.zIndex = overlayHud ? '52' : '4';
  log.style.overflowY = 'hidden';
  log.style.overflowX = 'hidden';
  shell.style.setProperty('--raid-log-top', log.style.top || '0px');

  const bandH = parseFloat(log.style.maxHeight) || maxLogH;
  trimPhoneLogDom(log, zones.logLines ?? PHONE_LOG_LINES, bandH);
}

/** Keep newest log lines visible; never use display:none on lines (breaks audits and new messages). */
function trimPhoneLogDom(log, maxLines, bandPx) {
  if (!log || getComputedStyle(log).display === 'none') return;
  for (const line of log.children) line.style.removeProperty('display');
  const lineHpx = PHONE_LOG_LINE_PX;
  const capPx = Math.max(lineHpx, Math.min(maxLines * lineHpx, bandPx ?? maxLines * lineHpx));
  const keep = Math.max(1, Math.min(maxLines, Math.floor(capPx / lineHpx)));
  while (log.children.length > keep) log.removeChild(log.firstChild);
  log.style.overflowY = 'hidden';
  log.style.overflowX = 'hidden';
  log.style.maxHeight = `${keep * lineHpx}px`;
  log.style.paddingTop = '0';
  log.style.paddingBottom = '0';
  while (log.children.length > 0) {
    const lr = log.getBoundingClientRect();
    const last = log.lastElementChild;
    if (!last) break;
    if (last.getBoundingClientRect().bottom <= lr.bottom + 0.5) break;
    if (log.children.length === 1) {
      const h = Math.ceil(last.getBoundingClientRect().height);
      log.style.maxHeight = `${Math.max(lineHpx, h)}px`;
      break;
    }
    log.removeChild(log.firstChild);
    log.style.maxHeight = `${log.children.length * lineHpx}px`;
  }
}

function layoutLaptopRaidHud(hud, shell, { death, spectate, needOverlays, vw, vh }) {
  const gap = 8;
  const bl = hud.root.querySelector('.hud-bl')?.getBoundingClientRect();
  const brEl = hud.root.querySelector('.hud-br');
  const br = brEl?.getBoundingClientRect();
  const squad = hud.root.querySelector('.squad');
  const topStack = hud.hudTop?.getBoundingClientRect();
  const overlayTop = Math.min(vh - 48, (topStack?.bottom ?? 0) + gap);
  const vitalsTop = Math.min(bl?.top ?? vh, br?.top ?? vh);
  const leftChromeBottom = (bl?.top ?? vitalsTop) - gap;
  const rightChromeBottom = (br?.top ?? vitalsTop) - gap;
  const overlayBottom = Math.max(overlayTop + 80, vitalsTop - gap);
  const spectating = shell.classList.contains('raid-spectating');

  if (death) clearPanelInline(death);
  if (spectate) clearPanelInline(spectate);

  layoutLaptopOverlays(death, spectate, spectating, {
    overlayTop, leftChromeBottom, rightChromeBottom, overlayBottom, gap, squad, bl, br, vh,
  });
  positionLaptopLog(hud, overlayTop, gap);
  tuckPhoneMsgs(shell, death, false);
  clampSquadAboveVitals(squad, bl, hud.root);
  suppressDesktopHint(hud, squad, vh);
  positionHintAvoidSquad(hud, squad, vh);
}

function tuckBossMsgs(shell, hud, headerBottom, gap, landscape) {
  if (landscape) return;
  const msgs = shell.querySelector('.msgs');
  if (!msgs) return;
  if (hud.root.classList.contains('hud-boss-active')) {
    msgs.style.display = 'none';
    return;
  }
  msgs.style.display = '';
}

function mateStackBottom(squad) {
  if (!squad) return 0;
  let bottom = squad.getBoundingClientRect().top;
  for (const m of squad.querySelectorAll('.mate')) {
    bottom = Math.max(bottom, m.getBoundingClientRect().bottom);
  }
  return bottom;
}

function squadMinTopViewport(squad, hudRoot) {
  const hudTl = squad?.closest('.hud-tl') || hudRoot?.querySelector('.hud-tl');
  if (!hudTl) return 72;
  const mini = hudTl.querySelector('.minimap')?.getBoundingClientRect();
  const meta = hudTl.querySelector('.hud-meta')?.getBoundingClientRect();
  const row1Bottom = Math.max(mini?.bottom ?? 0, meta?.bottom ?? hudTl.getBoundingClientRect().top);
  return row1Bottom + 4;
}

function compactSquadMates(squad) {
  if (!squad) return;
  const many = squad.querySelectorAll('.mate').length >= 3;
  squad.style.gap = '2px';
  squad.querySelectorAll('.mate').forEach((m) => {
    m.style.padding = many ? '2px 6px' : '2px 7px';
    if (many) m.style.fontSize = '10px';
    const d = m.querySelector('.mdef');
    if (d && many) d.style.fontSize = '8px';
  });
}

function clampSquadAboveVitals(squad, bl, hudRoot, gap = 8) {
  if (!squad || !bl || isPhoneHudViewport()) return;
  const blRect = bl.top != null ? bl : hudRoot?.querySelector('.hud-bl')?.getBoundingClientRect();
  if (!blRect?.top || !squad.querySelector('.mate')) return;

  const ceiling = blRect.top - gap;
  const positioned = getComputedStyle(squad).position !== 'static';
  if (!positioned) {
    squad.style.removeProperty('top');
    squad.style.removeProperty('left');
  }

  const stackHeight = () => {
    const top = squad.getBoundingClientRect().top;
    return Math.max(0, mateStackBottom(squad) - top);
  };

  const fitAboveVitals = () => {
    if (mateStackBottom(squad) <= ceiling + 0.5) return;
    compactSquadMates(squad);

    if (positioned) {
      const stackH = stackHeight();
      const wantViewportTop = ceiling - stackH;
      const minViewport = squadMinTopViewport(squad, hudRoot);
      const parentTop = squad.offsetParent?.getBoundingClientRect().top ?? 0;
      const topPx = Math.max(minViewport, wantViewportTop) - parentTop;
      squad.style.top = `${Math.max(0, topPx)}px`;
    }

    if (mateStackBottom(squad) > ceiling + 0.5) {
      const squadTop = squad.getBoundingClientRect().top;
      const cap = ceiling - squadTop;
      if (cap >= 28) {
        squad.style.maxHeight = `${cap}px`;
        squad.style.overflowY = 'auto';
      }
    }
  };

  squad.style.overflowY = 'visible';
  squad.style.removeProperty('max-height');
  fitAboveVitals();
  if (mateStackBottom(squad) > ceiling + 0.5) fitAboveVitals();
}

function suppressDesktopHint(hud, squad, vh) {
  const hint = hud.hintEl;
  if (!hint || isPhoneHudViewport()) return;
  const shell = ui();
  const mates = squad?.querySelectorAll('.mate')?.length ?? 0;
  if (mates >= 2 && vh <= 720) hint.style.display = 'none';
  for (const sel of ['.spectate-hud', '.death-panel']) {
    const el = shell?.querySelector(sel);
    if (el && getComputedStyle(el).display !== 'none') {
      hint.style.display = 'none';
      return;
    }
  }
}

function positionHintAvoidSquad(hud, squad, vh) {
  const hint = hud.hintEl;
  if (!hint || hint.style.display === 'none') return;
  if (isPhoneHudViewport()) return;
  const shell = ui();
  if (shell?.classList.contains('hud-compact-layout')) return;
  if (getComputedStyle(hint).display === 'none') return;
  hint.style.removeProperty('bottom');
  const sb = squad?.getBoundingClientRect();
  const bl = hud.root.querySelector('.hud-bl')?.getBoundingClientRect();
  if (!sb) return;
  const hb = hint.getBoundingClientRect();
  if (hb.top < sb.bottom + 6) {
    const newBottom = Math.max(120, vh - sb.bottom - hb.height - 10);
    if (bl && vh - newBottom + hb.height > bl.top - 8) {
      hint.style.display = 'none';
      return;
    }
    hint.style.bottom = `${newBottom}px`;
  }
}

function tuckPhoneMsgs(shell, death, landscape) {
  if (!isPhoneHudViewport()) return;
  const msgs = shell.querySelector('.msgs');
  if (!msgs) return;
  msgs.style.removeProperty('top');
  msgs.style.removeProperty('max-height');
  msgs.style.removeProperty('left');
  msgs.style.removeProperty('right');
  if (death && getComputedStyle(death).display !== 'none') {
    if (landscape) {
      msgs.style.display = 'none';
    } else {
      msgs.style.top = '6px';
      msgs.style.maxHeight = '24px';
      msgs.style.overflow = 'hidden';
    }
  }
}

function layoutLaptopOverlays(death, spectate, spectating, ctx) {
  const vitalsTop = Math.min(ctx.bl?.top ?? ctx.vh, ctx.br?.top ?? ctx.vh) - ctx.gap;
  const brTop = (ctx.br?.top ?? vitalsTop) - ctx.gap;

  const stackLimit = Math.min(vitalsTop, brTop);
  const layoutSpectateRight = (topMin) => {
    if (!spectate) return topMin;
    spectate.style.bottom = 'auto';
    spectate.style.left = 'auto';
    spectate.style.right = '14px';
    spectate.style.width = 'min(240px, calc(100vw - 28px))';
    spectate.style.maxWidth = 'min(240px, calc(100vw - 28px))';
    spectate.style.top = `${topMin}px`;
    fitSpectatePanel(spectate, topMin, stackLimit, ctx.gap);
    ensureSpectateLeaveVisible(spectate, stackLimit, ctx.gap);
    return spectate.getBoundingClientRect().bottom + ctx.gap;
  };

  if (spectating && spectate && death) {
    const top = Math.max(10, ctx.overlayTop);
    death.style.bottom = 'auto';
    death.style.left = 'auto';
    death.style.right = '14px';
    death.style.top = `${top}px`;
    death.style.width = 'min(260px, calc(100vw - 28px))';
    const band = vitalsTop - top;
    const deathCap = top + Math.max(164, Math.floor(band * 0.58));
    fitDeathPanel(death, top, Math.min(vitalsTop - ctx.gap, deathCap));

    const specTop = death.getBoundingClientRect().bottom + ctx.gap;
    layoutSpectateRight(specTop);
    ensureSpectateLeaveVisible(spectate, Math.min(vitalsTop, brTop), ctx.gap);
    if (death && !overlayButtonsVisible(death)) {
      fitDeathPanel(death, death.getBoundingClientRect().top, vitalsTop - ctx.gap, 120);
    }
  } else if (spectating && spectate) {
    layoutSpectateRight(ctx.overlayTop);
    ensureSpectateLeaveVisible(spectate, Math.min(vitalsTop, brTop), ctx.gap);
  } else if (death) {
    death.style.bottom = 'auto';
    death.style.left = 'auto';
    death.style.right = '14px';
    death.style.width = 'min(260px, calc(100vw - 28px))';
    death.style.top = `${Math.max(10, ctx.overlayTop)}px`;
    fitDeathPanel(death, Math.max(10, ctx.overlayTop), vitalsTop - ctx.gap);
  }
}

function clearPanelInline(el) {
  for (const prop of ['top', 'bottom', 'left', 'right', 'max-height', 'width', 'maxWidth']) {
    el.style.removeProperty(prop);
  }
  el.style.bottom = 'auto';
}

function positionLaptopLog(hud, overlayTop, gap) {
  const log = hud.logEl;
  if (!log || getComputedStyle(log).display === 'none') return;
  const shell = ui();
  const death = shell?.querySelector('.death-panel');
  const spec = shell?.querySelector('.spectate-hud');
  const top = 70;
  log.style.left = 'auto';
  log.style.right = '14px';
  log.style.top = `${top}px`;
  log.style.width = 'min(200px, 22vw)';
  let floor = overlayTop - gap;
  if (death && getComputedStyle(death).display !== 'none') {
    floor = Math.min(floor, death.getBoundingClientRect().top - gap);
  }
  if (spec && getComputedStyle(spec).display !== 'none') {
    floor = Math.min(floor, spec.getBoundingClientRect().top - gap);
  }
  const room = floor - top;
  if (room < 20) {
    log.style.display = 'none';
    return;
  }
  log.style.display = '';
  log.style.maxHeight = `${Math.max(24, room)}px`;
  log.style.overflowY = 'auto';
  log.style.overflowX = 'hidden';
  log.style.alignItems = 'flex-end';
}

function panelVisibleHeight(panel) {
  if (!panel) return 0;
  const top = panel.getBoundingClientRect().top;
  let bottom = top;
  for (const el of panel.querySelectorAll('h3, .small, .btn, button, p, li')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    bottom = Math.max(bottom, el.getBoundingClientRect().bottom);
  }
  return Math.ceil(bottom - top) + 6;
}

function fitDeathPanel(death, safeTop, limitBottom, minHeight = 132) {
  death.style.bottom = 'auto';
  const cap = Math.max(minHeight, limitBottom - safeTop);
  death.classList.toggle('death-panel-tight', cap < 148);
  death.style.maxHeight = 'none';
  death.style.overflowY = 'visible';
  const full = Math.max(death.scrollHeight, panelVisibleHeight(death));
  let height = Math.min(cap, full);
  const dismiss = death.querySelector('.btn');
  if (dismiss) {
    const need = Math.ceil(dismiss.getBoundingClientRect().bottom - safeTop) + 6;
    height = Math.min(cap, Math.max(height, need));
  }
  death.style.maxHeight = `${height}px`;
  death.style.overflowY = 'visible';
  death.scrollTop = 0;
  if (isPhoneHudViewport()) death.style.setProperty('overflow', 'visible', 'important');
}

function portraitHudChromeBottom(hud) {
  const tl = hud?.root?.querySelector('.hud-tl')?.getBoundingClientRect();
  return (tl?.bottom ?? 0);
}

function layoutDeathOnly(death, ctx) {
  let top = Math.max(6, ctx.overlayTop);
  if (!ctx.landscape && ctx.hud) {
    top = Math.max(top, portraitHudChromeBottom(ctx.hud) + ctx.gap);
  }
  death.style.top = `${top}px`;
  death.style.bottom = 'auto';
  death.style.maxWidth = ctx.landscape ? 'min(220px, 38vw)' : '';
  if (ctx.landscape) {
    death.style.left = 'auto';
    death.style.right = '12px';
    death.style.width = 'min(220px, 38vw)';
    death.style.maxWidth = 'min(220px, 38vw)';
    fitDeathPanel(death, top, ctx.rightChromeBottom);
  } else {
    death.style.left = `${ctx.colLeft ?? 10}px`;
    death.style.right = '10px';
    fitDeathPanel(death, top, ctx.overlayBottom - ctx.gap);
  }
}

function overlayButtonsVisible(panel) {
  if (!panel) return true;
  const pr = panel.getBoundingClientRect();
  for (const btn of panel.querySelectorAll('.btn')) {
    const br = btn.getBoundingClientRect();
    if (br.bottom > pr.bottom + 2 || br.top < pr.top - 2) return false;
  }
  return true;
}

function layoutLandscapeSpectatePair(death, spectate, ctx) {
  const bossTight = document.querySelector('.hud.hud-boss-active') != null;
  const deepTight = document.querySelector('.hud.hud-deep-active') != null;
  const squadBottom = ctx.squad?.getBoundingClientRect().bottom ?? 0;
  const banner = document.querySelector('.biome-banner');
  const bannerLive = banner && getComputedStyle(banner).display !== 'none'
    && banner.getBoundingClientRect().height > 8;
  const pullUp = bossTight ? (deepTight ? 82 : 72) : (bannerLive ? 4 : 24);
  const minTop = bannerLive ? ctx.overlayTop + ctx.gap : 6;
  const top = Math.max(minTop, Math.min(ctx.overlayTop - pullUp, squadBottom > 40 ? squadBottom + ctx.gap : ctx.overlayTop));
  death.classList.toggle('death-panel-minimal', bannerLive || (bossTight && !deepTight));
  if (bannerLive && bossTight) death.classList.add('death-panel-minimal');
  death.style.top = `${top}px`;
  death.style.bottom = 'auto';
  death.style.left = 'auto';
  death.style.right = '12px';
  death.style.width = 'min(220px, 38vw)';
  death.style.maxWidth = 'min(220px, 38vw)';
  const deathMin = bossTight ? 88 : 132;
  const stackLimit = ctx.stackLimit ?? ctx.leftChromeBottom ?? ctx.rightChromeBottom
    ?? ((ctx.br?.top ?? 0) - ctx.gap);

  if (deepTight) {
    death.classList.remove('death-panel-minimal', 'death-panel-ultra');
    spectate.style.left = 'auto';
    spectate.style.right = '12px';
    fitSpectateBesideBossChrome(spectate, ctx.brEl, window.innerWidth, ctx.gap);
    spectate.classList.add('spectate-tight', 'spectate-minimal');
    spectate.style.maxHeight = 'none';
    const specNeed = Math.max(52, panelVisibleHeight(spectate));
    let specH = specNeed;
    const deathFloor = 76;
    for (let attempt = 0; attempt < 32; attempt++) {
      const specTop = Math.max(top + deathFloor + ctx.gap, stackLimit - specH);
      spectate.style.top = `${specTop}px`;
      fitSpectatePanel(spectate, specTop, stackLimit, ctx.gap);
      spectate.style.maxHeight = `${Math.ceil(spectate.getBoundingClientRect().height)}px`;
      spectate.style.overflowY = 'visible';
      fitDeathPanel(death, top, specTop - ctx.gap, deathFloor);
      const specOk = overlayButtonsVisible(spectate);
      const deathOk = overlayButtonsVisible(death);
      if (specOk && deathOk) break;
      if (!specOk) specH = Math.min(stackLimit - top - deathFloor - ctx.gap, specH + 4);
      else specH = Math.max(48, specH - 3);
    }
    const dr = death.getBoundingClientRect();
    if (spectate.getBoundingClientRect().top < dr.bottom + ctx.gap - 2) {
      const st = dr.bottom + ctx.gap;
      spectate.style.top = `${st}px`;
      fitSpectatePanel(spectate, st, stackLimit, ctx.gap);
    }
    death.style.zIndex = '50';
    spectate.style.zIndex = '49';
    pinLandscapeSpectateBelowDeath(death, spectate, stackLimit, ctx.gap);
    ensureSpectateLeaveVisible(spectate, stackLimit, ctx.gap, death);
    return;
  }

  const maxDeathH = Math.max(deathMin, stackLimit - top - ctx.gap - 48);

  for (let deathH = maxDeathH; deathH >= deathMin; deathH -= 2) {
    fitDeathPanel(death, top, top + deathH, deathMin);
    if (!overlayButtonsVisible(death)) continue;
    spectate.style.left = 'auto';
    spectate.style.right = '12px';
    spectate.style.width = 'min(220px, 38vw)';
    spectate.style.maxWidth = 'min(220px, 38vw)';
    let specTop = death.getBoundingClientRect().bottom + ctx.gap;
    spectate.style.top = `${specTop}px`;
    spectate.style.bottom = 'auto';
    fitSpectateBesideBossChrome(spectate, ctx.brEl, window.innerWidth, ctx.gap);
    fitSpectatePanel(spectate, specTop, stackLimit, ctx.gap);
    if (spectate.getBoundingClientRect().top < death.getBoundingClientRect().bottom + ctx.gap - 2) {
      specTop = death.getBoundingClientRect().bottom + ctx.gap;
      spectate.style.top = `${specTop}px`;
      fitSpectatePanel(spectate, specTop, stackLimit, ctx.gap);
    }
    const sr = spectate.getBoundingClientRect();
    if (sr.bottom <= stackLimit + 1 && overlayButtonsVisible(spectate) && overlayButtonsVisible(death)) {
      pinLandscapeSpectateBelowDeath(death, spectate, stackLimit, ctx.gap);
      ensureSpectateLeaveVisible(spectate, stackLimit, ctx.gap, death);
      return;
    }
  }
  layoutLandscapeSpectateRight(spectate, death, { ...ctx, rightChromeBottom: stackLimit });
  pinLandscapeSpectateBelowDeath(death, spectate, stackLimit, ctx.gap);
  ensureSpectateLeaveVisible(spectate, stackLimit, ctx.gap, death);
}

function pinLandscapeSpectateBelowDeath(death, spectate, stackLimit, gap) {
  if (!death || !spectate) return;
  if (getComputedStyle(death).display === 'none' || getComputedStyle(spectate).display === 'none') return;
  const dr = death.getBoundingClientRect();
  let specTop = Math.max(dr.bottom + gap, parseFloat(spectate.style.top) || 0);
  spectate.style.top = `${specTop}px`;
  death.style.zIndex = '51';
  spectate.style.zIndex = '50';
  fitSpectatePanel(spectate, specTop, stackLimit, gap);
  if (!overlayButtonsVisible(spectate)) {
    specTop = dr.bottom + gap;
    spectate.style.top = `${specTop}px`;
    spectate.style.maxHeight = `${Math.max(52, stackLimit - specTop - gap)}px`;
    spectate.style.overflowY = 'auto';
  }
  if (!overlayButtonsVisible(death)) {
    fitDeathPanel(death, dr.top, Math.min(stackLimit, specTop - gap), 72);
  }
}

function fitSpectateBesideBossChrome(spectate, brEl, vw, gap) {
  if (!spectate || !brEl) return;
  const br = brEl.getBoundingClientRect();
  const maxW = Math.max(148, Math.floor(br.left - gap - 20));
  const cap = Math.min(220, maxW);
  spectate.style.left = 'auto';
  spectate.style.right = '12px';
  spectate.style.width = `min(220px, ${cap}px)`;
  spectate.style.maxWidth = `min(220px, ${cap}px)`;
}

function spectateVisibleContentHeight(spectate) {
  if (!spectate) return 0;
  const sr = spectate.getBoundingClientRect();
  let bottom = sr.top;
  for (const el of spectate.querySelectorAll('h3, .small, .btn, button, p')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    bottom = Math.max(bottom, el.getBoundingClientRect().bottom);
  }
  return Math.ceil(bottom - sr.top) + 4;
}

function fitSpectatePanel(spectate, top, limitBottom, gap = 8) {
  if (!spectate) return;
  const specMax = Math.max(52, limitBottom - top - gap);
  spectate.style.maxHeight = 'none';
  spectate.classList.remove('spectate-tight', 'spectate-minimal');
  let full = Math.max(spectate.scrollHeight, spectateVisibleContentHeight(spectate), panelVisibleHeight(spectate));
  if (full > specMax) spectate.classList.add('spectate-tight');
  full = Math.max(spectate.scrollHeight, spectateVisibleContentHeight(spectate));
  if (full > specMax) spectate.classList.add('spectate-minimal');
  full = Math.max(spectate.scrollHeight, spectateVisibleContentHeight(spectate));
  let h = Math.min(specMax, full);
  const leave = spectate.querySelector('.btn');
  if (leave) {
    const needH = Math.ceil(leave.getBoundingClientRect().bottom - top) + 4;
    h = Math.min(specMax, Math.max(h, needH));
  }
  spectate.style.maxHeight = `${h}px`;
  spectate.style.overflowY = 'visible';
  if (leave) {
    const sr = spectate.getBoundingClientRect();
    const lr = leave.getBoundingClientRect();
    if (lr.bottom > sr.bottom + 1) {
      const fixH = Math.ceil(lr.bottom - sr.top) + 8;
      spectate.style.maxHeight = `${Math.min(specMax, fixH)}px`;
      spectate.style.overflowY = 'visible';
    }
  }
  if (leave) {
    const sr2 = spectate.getBoundingClientRect();
    const lr2 = leave.getBoundingClientRect();
    if (lr2.bottom > sr2.bottom + 1) {
      const bump = Math.ceil(lr2.bottom - sr2.top) + 8;
      spectate.style.maxHeight = `${Math.min(specMax, bump)}px`;
    }
  }
}

function layoutLandscapeSpectateSolo(spectate, ctx, zones) {
  const bossTight = document.querySelector('.hud.hud-boss-active') != null;
  const deepTight = document.querySelector('.hud.hud-deep-active') != null;
  const stackLimit = (ctx.br?.top ?? zones.vitalsTop) - ctx.gap;
  const floorTop = Math.max(
    6,
    zones.headerBottom + ctx.gap - (bossTight ? 16 : 0) - (deepTight ? 18 : 0),
  );
  spectate.style.left = 'auto';
  spectate.style.right = '12px';
  spectate.style.bottom = 'auto';
  spectate.classList.add('spectate-tight');
  fitSpectateBesideBossChrome(spectate, ctx.brEl, window.innerWidth, ctx.gap);
  spectate.style.maxHeight = 'none';
  const needH = Math.max(52, panelVisibleHeight(spectate));
  let top = Math.max(floorTop, stackLimit - needH - ctx.gap);
  if (top + needH > stackLimit) top = Math.max(floorTop, stackLimit - needH);
  spectate.style.top = `${top}px`;
  fitSpectatePanel(spectate, top, stackLimit, ctx.gap);
  ensureSpectateLeaveVisible(spectate, stackLimit, ctx.gap);
}

function layoutLandscapeSpectateRight(spectate, aboveEl, ctx) {
  const tl = document.querySelector('.hud .hud-tl')?.getBoundingClientRect();
  let top = aboveEl
    ? aboveEl.getBoundingClientRect().bottom + ctx.gap
    : Math.max(ctx.overlayTop, (tl?.bottom ?? 0) + ctx.gap);
  spectate.style.left = 'auto';
  spectate.style.right = '12px';
  spectate.style.width = 'min(220px, 38vw)';
  spectate.style.maxWidth = 'min(220px, 38vw)';
  spectate.style.top = `${top}px`;
  spectate.style.bottom = 'auto';
  fitSpectateBesideBossChrome(spectate, ctx.brEl, window.innerWidth, ctx.gap);
  const chromeTop = ctx.br ? ctx.br.top - ctx.gap : ctx.rightChromeBottom;
  fitSpectatePanel(spectate, top, chromeTop, ctx.gap);
}

function layoutSpectateOnly(spectate, ctx) {
  if (ctx.landscape) {
    layoutLandscapeSpectateRight(spectate, null, ctx);
    return;
  }

  const squadBottom = ctx.squad?.getBoundingClientRect().bottom ?? ctx.headerBottom;
  let top = Math.max(ctx.overlayTop, squadBottom + ctx.gap);
  const boss = document.querySelector('.boss-under-timer');
  if (boss && getComputedStyle(boss).display !== 'none') {
    top = Math.max(top, boss.getBoundingClientRect().bottom + ctx.gap);
  }

  spectate.style.left = `${ctx.colLeft ?? 10}px`;
  spectate.style.right = '10px';
  spectate.style.top = `${top}px`;
  spectate.style.bottom = 'auto';
  const specMax = Math.max(64, ctx.overlayBottom - top - ctx.gap);
  const specH = Math.min(specMax, Math.max(64, measureScrollHeight(spectate, specMax)));
  spectate.style.maxHeight = `${specH}px`;
  spectate.style.overflowY = spectate.scrollHeight > specH + 2 ? 'auto' : 'visible';
}

/** Keep raid-event prompt + touch button above vitals / weapon row on phones. */
function layoutPhonePromptRow(shell, zones, vh, gap, landscape) {
  const row = shell.querySelector('.prompt-row');
  if (!row || getComputedStyle(row).display === 'none') {
    shell.style.removeProperty('--phone-prompt-bottom');
    return;
  }
  const rowH = row.getBoundingClientRect().height || 52;
  const aboveVitals = Math.max(0, vh - zones.vitalsTop + gap);
  const lift = landscape
    ? Math.max(aboveVitals + Math.ceil(rowH * 0.5), rowH + 12, 84)
    : Math.max(aboveVitals + 8, rowH + 16);
  shell.style.setProperty('--phone-prompt-bottom', `${Math.round(lift)}px`);
}