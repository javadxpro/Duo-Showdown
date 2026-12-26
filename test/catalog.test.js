'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync(require.resolve('../games.js'),'utf8');
test('catalog has 20 distinct, categorized minigames',()=>{const context={window:{}};vm.runInNewContext(code,context);const games=context.window.DUO_GAMES;assert.equal(games.length,20);assert.equal(new Set(games.map(g=>g.type)).size,20);assert.equal(new Set(games.map(g=>g.name)).size,20);assert.ok(games.every(g=>g.name&&g.category&&g.how&&g.color));assert.deepEqual([...new Set(games.map(g=>g.category))].sort(),['استراتژی','حافظه','دقت','سرعت'].sort())});
test('front-end and effects scripts parse and advanced UI hooks exist',()=>{const app=fs.readFileSync(require.resolve('../app.js'),'utf8');const effects=fs.readFileSync(require.resolve('../effects.js'),'utf8');const html=fs.readFileSync(require.resolve('../index.html'),'utf8');assert.doesNotThrow(()=>new vm.Script(app));assert.doesNotThrow(()=>new vm.Script(effects));for(const hook of ['fx-canvas','solo-game','theme-select','achievement-list','combo-badge','static-host-note'])assert.match(html,new RegExp(`id="${hook}"`));assert.match(app,/hostname\.endsWith\('github\.io'\)/);assert.match(app,/roundAdvanceTimer=setTimeout\(advance,5000\)/);assert.match(app,/canAdvance=soloMode\|\|state\.host===profile\.playerId/);assert.match(fs.readFileSync(require.resolve('../styles.css'),'utf8'),/sprite-fox\.svg/)});
