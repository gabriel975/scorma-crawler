// Interactive 3D Playable Bunker / Hub overlay using Three.js.
// Walk around with WASD + mouse-look, approach any station pedestal, and press E to open it.

import * as THREE from 'three';
import { buildHubScene, findNearestHubStation, HUB_SIZE } from '../render/threeHub.js';
import { save } from '../systems/save.js';
import { app } from '../app.js';

const STATION_TAB = {
  deploy: 'lobby',
  trader: 'trader',
  workbench: 'workbench',
  stash: 'stash',
  skills: 'skills',
};

let activeHub = null;

export function closeHub3d() {
  if (!activeHub) return;
  activeHub.dispose();
  activeHub = null;
}

export function showHub3d() {
  closeHub3d();
  const quality = save.data?.settings?.graphicsQuality === 'low' ? 'low' : 'standard';

  const root = document.createElement('div');
  root.className = 'hub3d-root';
  root.style.cssText = 'position:fixed;inset:0;z-index:25;background:#14161b;';

  const prompt = document.createElement('div');
  prompt.className = 'raid-lock-hint';
  prompt.style.cssText = 'position:fixed;left:50%;top:calc(50% + 42px);transform:translateX(-50%);z-index:27;';
  prompt.textContent = 'Click to look around · WASD move · E interact · Esc exit';

  const topRight = document.createElement('div');
  topRight.style.cssText = 'position:fixed;top:14px;right:16px;z-index:28;display:flex;gap:8px;';

  const menuBtn = document.createElement('button');
  menuBtn.textContent = 'Main Menu';
  menuBtn.className = 'btn';

  const exitBtn = document.createElement('button');
  exitBtn.textContent = 'Exit 3D Hub';
  exitBtn.className = 'btn';

  topRight.appendChild(exitBtn);
  topRight.appendChild(menuBtn);

  const stationBar = document.createElement('div');
  stationBar.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:28;display:flex;gap:8px;flex-wrap:wrap;justify-content:center;';
  const stationDefs = [
    { id: 'deploy', label: 'Deploy Gate' },
    { id: 'trader', label: 'Trader' },
    { id: 'workbench', label: 'Workbench' },
    { id: 'stash', label: 'Stash' },
    { id: 'skills', label: 'Skills' },
  ];
  for (const s of stationDefs) {
    const b = document.createElement('button');
    b.textContent = s.label;
    b.className = 'btn';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      closeHub3d();
      app.stash(STATION_TAB[s.id] || 'lobby');
    });
    stationBar.appendChild(b);
  }

  const crosshair = document.createElement('div');
  crosshair.style.cssText = 'position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#d7fbff;box-shadow:0 0 4px #000;pointer-events:none;z-index:26;';

  root.appendChild(crosshair);
  root.appendChild(prompt);
  root.appendChild(topRight);
  root.appendChild(stationBar);
  document.body.appendChild(root);

  const hub = buildHubScene({ quality });
  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 40);
  camera.position.set(0, 1.55, 2.5);
  camera.rotation.order = 'YXZ';

  const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', failIfMajorPerformanceCaveat: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;';
  root.insertBefore(renderer.domElement, crosshair);

  let yaw = 0;
  let pitch = 0;
  const keys = new Set();
  let rafId = 0;
  let lastT = performance.now();
  let disposed = false;

  const onResize = () => {
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  const onKeyDown = (e) => {
    keys.add(e.code);
    if (e.code === 'Escape') {
      closeHub3d();
      app.stash('lobby');
      return;
    }
    if (e.code === 'KeyE') {
      const st = findNearestHubStation(camera.position.x, camera.position.z);
      if (st) {
        closeHub3d();
        app.stash(STATION_TAB[st.id] || 'lobby');
      }
    }
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onMouseMove = (e) => {
    if (document.pointerLockElement !== renderer.domElement) return;
    yaw -= (e.movementX || 0) * 0.0022;
    pitch = Math.max(-1.1, Math.min(1.1, pitch - (e.movementY || 0) * 0.0022));
  };
  const onClick = (e) => {
    if (e.target && e.target.closest && e.target.closest('button')) return;
    try {
      const res = renderer.domElement.requestPointerLock?.();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch (_) { /* ignore */ }
  };

  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeHub3d();
    app.menu();
  });
  exitBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeHub3d();
    app.stash('lobby');
  });
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('mousemove', onMouseMove);
  renderer.domElement.addEventListener('click', onClick);

  const boundX = HUB_SIZE.w / 2 - 0.9;
  const boundZ = HUB_SIZE.d / 2 - 0.9;

  const tick = (now) => {
    if (disposed) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    if (fwd || strafe) {
      const speed = 4.2 * dt;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const len = Math.hypot(fwd, strafe) || 1;
      const f = fwd / len;
      const s = strafe / len;
      camera.position.x = Math.max(-boundX, Math.min(boundX, camera.position.x + (-sin * f + cos * s) * speed));
      camera.position.z = Math.max(-boundZ, Math.min(boundZ, camera.position.z + (-cos * f - sin * s) * speed));
    }

    camera.rotation.y = yaw;
    camera.rotation.x = pitch;

    const near = findNearestHubStation(camera.position.x, camera.position.z);
    if (near) {
      prompt.textContent = `[E] Open ${near.label}`;
    } else if (document.pointerLockElement === renderer.domElement) {
      prompt.textContent = 'WASD move · Walk to a station · Esc exit';
    } else {
      prompt.textContent = 'Click to look around · WASD move · E interact · Esc exit';
    }

    renderer.render(hub.scene, camera);
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);

  activeHub = {
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      try {
        if (document.pointerLockElement === renderer.domElement) document.exitPointerLock?.();
      } catch (_) { /* ignore */ }
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('click', onClick);
      hub.dispose();
      renderer.dispose();
      root.remove();
    },
  };
}
