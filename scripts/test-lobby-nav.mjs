/**
 * Static checks for the Lobby UI rework (nav tabs, Esc policy markers, net kick/chat/level).
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import { LOBBY_QUESTS, QUEST_DEFS } from '../src/systems/quests.js';
import { readStashSource } from './stash-src.mjs';

const stash = readStashSource();
const net = fs.readFileSync('src/net/net.js', 'utf8');
const menu = fs.readFileSync('src/ui/menu.js', 'utf8');
const css = fs.readFileSync('src/ui/style.css', 'utf8');
const playerLook = fs.readFileSync('src/gen/playerLook.js', 'utf8');
const result = fs.readFileSync('src/ui/result.js', 'utf8');

assert.ok(stash.includes("['lobby', 'Lobby']"), 'Lobby nav tab');
assert.ok(stash.includes("['quests', 'Quests']"), 'Quests nav tab');
assert.ok(stash.includes("['cosmetics', 'Cosmetics']"), 'Cosmetics nav tab');
assert.ok(stash.includes('renderCosmeticsTab'), 'cosmetics tab screen');
assert.ok(!stash.includes('cosmetics-fab'), 'lobby cosmetics FAB removed');
assert.ok(stash.includes("['attributes', 'Skills']"), 'Skills nav tab');
assert.ok(!stash.includes("['attributes', 'Skill Tree']"), 'Skill Tree tab label renamed to Skills');
assert.ok(stash.includes('top-nav'), 'centered top nav');
assert.ok(!stash.includes('side-tabs'), 'side tabs removed');
assert.ok(!stash.includes("showHelp()"), 'How to Play removed from top bar');
assert.ok(stash.includes('renderLobby'), 'lobby screen');
assert.ok(stash.includes('renderLobbyChat'), 'party chat');
assert.ok(!stash.includes("h('h3.lobby-stage-title', 'Party')"), 'no Party stage heading');
assert.ok(stash.includes("cls: net ? '' : 'solo'"), 'solo lobby hides chat layout');
assert.ok(/if \(net\) bottom\.appendChild\(this\.renderLobbyChat/.test(stash), 'party chat only when in a party');
assert.ok(css.includes('.lobby-bottom.solo'), 'solo lobby bottom styles');
assert.ok(stash.includes('lobby-crown'), 'host crown');
assert.ok(stash.includes('PLAYER.down') || stash.includes('playerPortrait'), 'player sprite');
assert.ok(stash.includes('onPreRaidReady'), 'pre-raid Ready Up');
assert.ok(stash.includes("if (this.tab === 'lobby') return"), 'Esc noop on lobby');
assert.ok(menu.includes("app.stash('lobby')"), 'Start opens Lobby');
assert.ok(result.includes("app.returnToParty('lobby')") || result.includes("app.stash('lobby')"), 'return to lobby');
assert.ok(net.includes('sendChat'), 'chat relay');
assert.ok(net.includes('kick('), 'kick API');
assert.ok(net.includes('setLevel'), 'level sync');
assert.ok(css.includes('.top-nav'), 'top nav styles');
assert.ok(css.includes('.lobby-stage'), 'lobby stage styles');
assert.ok(/\.lobby-stage \{[^}]*left:\s*50%/s.test(css) && /\.lobby-stage \{[^}]*translate\(-50%,\s*-50%\)/s.test(css), 'stage centered on lobby viewport');
assert.ok(/\.lobby-stage \{[^}]*background:\s*transparent/s.test(css), 'lobby stage has no framed panel background');
assert.ok(!/lobby-figure\.empty/.test(stash), 'no empty flank pedestals in solo lobby');
assert.ok(!css.includes('.lobby-figure-slot'), 'empty pedestal slot styles removed');
assert.ok(!/\.lobby-stage::before/.test(css) && !/\.lobby-stage::after/.test(css), 'stage light bar and floor pedestal removed');
assert.ok(/\.lobby-quests \{[^}]*position:\s*absolute/s.test(css), 'quests corner overlay');
assert.ok(/\.lobby-bottom \{[^}]*pointer-events:\s*none/s.test(css), 'bottom bar passes clicks through');
assert.ok(!css.includes('.side-tabs {'), 'side-tabs CSS removed');
assert.ok(!stash.includes('lobby-main'), 'lobby-main column layout removed');
assert.ok(!css.includes('.lobby-shadow'), 'lobby ground shadow removed');
assert.ok(!css.match(/\.lobby-sprite[^}]*drop-shadow/s), 'lobby sprite drop-shadow removed');
assert.ok(!playerLook.includes('#0f0d12'), 'portrait plate fill removed from drawLookPortrait');
assert.ok(playerLook.includes('blitNearestPortrait'), 'portrait uses NN blit (no fractional fillRect scale)');
assert.ok(css.includes('.stash-body.cosmetics-body'), 'cosmetics tab uses full-width body grid');
assert.ok(/@media \(max-width: 960px\)[\s\S]*\.top-nav[\s\S]*flex:\s*1\s+1\s+100%/s.test(css), 'phone top nav wraps to full-width row');
assert.ok(stash.includes("'data-tab': id"), 'nav tabs expose data-tab for mobile tests');

assert.strictEqual(LOBBY_QUESTS.length, 4);
assert.ok(QUEST_DEFS.foundry.title.includes('Furnace'));
assert.ok(QUEST_DEFS.mines.title.includes('Furnace'));
assert.ok(QUEST_DEFS.roots.title.includes('Heart'));
assert.ok(QUEST_DEFS.tombs.title.includes('Seals'));
assert.ok(QUEST_DEFS.observatory.title.includes('Orrery'));

console.log('test-lobby-nav: ok');
