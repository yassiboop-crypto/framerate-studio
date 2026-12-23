import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = file => fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('Edition 02 uses shared branding and local original film-shelf artwork',()=>{
 const index=read('index.html'),taste=read('taste-lab.html');
 for(const page of [index,taste]) {
  assert.match(page,/assets\/fr-mark\.svg/);
  assert.match(page,/assets\/edition-projector\.svg/);
 }
 assert.equal([...index.matchAll(/src="assets\/shelf\/[^"]+\.svg"/g)].length,5);
 for(const m of index.matchAll(/src="(assets\/shelf\/[^"]+\.svg)"/g)) assert.ok(read(m[1]).includes('<svg'));
 assert.match(index,/id="main-content"/);
 assert.match(index,/css\/edition.css/);
});
test('Every previously supported language has the new hero copy',()=>{
 const dictionary=read('js/i18n.js');
 for(const key of ['edition_label','edition_hero1','edition_hero2','edition_description','edition_start','edition_discover','edition_reel']){
  assert.equal([...dictionary.matchAll(new RegExp(key+':','g'))].length,7,key);
 }
});
