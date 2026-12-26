import Phaser from 'phaser';
import { bakeAllTextures } from '../gen/textures.js';
import { installArtScaleHooks } from '../gen/artScale.js';
import { save } from '../systems/save.js';
import { sfx } from '../systems/sfx.js';
import { app } from '../app.js';

// Generates every texture at startup, then hands off to the DOM title screen.
export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    installArtScaleHooks(Phaser);
    bakeAllTextures(this);
    sfx.setEnabled(save.data.settings.sound !== false);
    app.menu();
  }
}
