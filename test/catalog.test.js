'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync(require.resolve('../games.js'),'utf8');
test('catalog has 20 distinct, categorized minigames',()=>{const context={window:{}};vm.runInNewContext(code,context);const games=context.window.DUO_GAMES;assert.equal(games.length,20);assert.equal(new Set(games.map(g=>g.type)).size,20);assert.equal(new Set(games.map(g=>g.name)).size,20);assert.ok(games.every(g=>g.name&&g.category&&g.how&&g.color));assert.deepEqual([...new Set(games.map(g=>g.category))].sort(),['استراتژی','حافظه','دقت','سرعت'].sort())});
test('front-end script parses',()=>{const app=fs.readFileSync(require.resolve('../app.js'),'utf8');assert.doesNotThrow(()=>new vm.Script(app))});
