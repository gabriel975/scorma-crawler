// @ts-check
// Shared visuals for local and remote players: directional body, rotating held weapon, label.
export class Avatar {
  constructor(scene, x, y, { physics = false, label = null, color = '#ffd35a' } = {}) {
    this.scene = scene;
    this.body = physics ? scene.physics.add.sprite(x, y, 'player_down', 0) : scene.add.sprite(x, y, 'player_down', 0);
    this.body.setDepth(10);
    this.held = scene.add.image(x, y, 'held_melee').setOrigin(0.2, 0.5).setDepth(11);
    this.shadow = scene.add.image(x, y + 7, 'shadow').setDepth(9).setAlpha(0.6);
    this.label = label ? scene.add.text(x, y - 13, label, { fontFamily: 'monospace', fontSize: '16px', color, stroke: '#000', strokeThickness: 3, resolution: 4 }).setOrigin(0.5).setScale(0.32).setDepth(12) : null;
    this.dot = label ? scene.add.image(x, y - 18, 'px4').setTint(parseInt(color.slice(1), 16)).setDepth(12).setScale(0.6) : null;
    for (const d of ['down', 'up', 'side']) {
      const key = `player_${d}_walk`;
      if (!scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(`player_${d}`, { start: 0, end: 1 }), frameRate: 9, repeat: -1 });
    }
    this.kick = 0;
    this.swing = 0;
  }

  setVisual(x, y, aim, moving, heldTex, downed, sprinting = false) {
    const b = this.body;
    if (!b.active) return;
    if (!this.scene.physics || b.body == null) b.setPosition(x, y);
    this.shadow.setPosition(x, y + 7);
    if (downed) {
      b.setTexture('player_downed', 0);
      b.anims.stop();
      this.held.setVisible(false);
      b.setDepth(y);
      if (this.label) { this.label.setPosition(x, y - 14); this.dot.setPosition(x, y - 21); }
      return;
    }
    this.held.setVisible(!!heldTex);
    const cx = Math.cos(aim);
    const cy = Math.sin(aim);
    let dir = 'side';
    if (cy > 0.72) dir = 'down';
    else if (cy < -0.72) dir = 'up';
    const tex = `player_${dir}`;
    if (b.texture.key !== tex) b.setTexture(tex, 0);
    b.setFlipX(dir === 'side' && cx > 0);
    if (moving) {
      b.anims.play(`${tex}_walk`, true);
      if (b.anims.currentAnim) b.anims.msPerFrame = sprinting ? 70 : 110;
    } else {
      b.anims.stop();
      b.setFrame(0);
    }
    if (heldTex) {
      if (this.held.texture.key !== heldTex) this.held.setTexture(heldTex);
      const swingA = this.swing > 0 ? Math.sin((1 - this.swing) * Math.PI) * 1.6 - 0.8 : 0;
      const a = aim + swingA;
      this.held.setRotation(a);
      this.held.setFlipY(cx < 0);
      const k = this.kick;
      this.held.setPosition(x + Math.cos(a) * (5 - k) + (dir === 'side' ? 0 : 0), y + 3 + Math.sin(a) * (5 - k));
    }
    b.setDepth(y);
    this.held.setDepth(cy < -0.2 ? y - 0.5 : y + 0.5);
    this.shadow.setDepth(y - 1);
    if (this.label) {
      this.label.setPosition(x, y - 14).setDepth(y + 2);
      this.dot.setPosition(x, y - 21).setDepth(y + 2);
    }
  }

  tick(dt) {
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 30);
    if (this.swing > 0) this.swing = Math.max(0, this.swing - dt * 4.5);
  }

  setLabel(text) {
    if (this.label) this.label.setText(String(text || ''));
  }

  setVisible(v) {
    this.body.setVisible(v);
    this.held.setVisible(v && this.held.visible);
    this.shadow.setVisible(v);
    this.label?.setVisible(v);
    this.dot?.setVisible(v);
  }

  destroy() {
    this.body.destroy();
    this.held.destroy();
    this.shadow.destroy();
    this.label?.destroy();
    this.dot?.destroy();
  }
}

export function heldTextureFor(item, ITEMS) {
  if (!item) return null;
  const d = ITEMS[item.id];
  if (!d) return null;
  if (d.type === 'gun') return `held_${d.gunType}`;
  // Prefer element so spell families share a wand tip color; fall back to school/spell id.
  if (d.type === 'magic') return `held_${d.element || d.school || 'arcane'}`;
  if (d.type === 'melee') return 'held_melee';
  if (d.type === 'consumable' || d.type === 'tool' || d.use?.throw) return d.icon ? `icon_${d.icon}` : null;
  return null;
}
