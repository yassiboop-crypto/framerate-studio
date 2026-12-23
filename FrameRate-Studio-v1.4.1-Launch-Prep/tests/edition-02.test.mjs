import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = file => fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('Edition 02 uses shared branding and local original film-shelf artwork',()=>{
 const index=read('index.html'),taste=read('taste-lab.html');
 for(const page of [index,taste]) {
  assert.match(page,/assets\/fr-mark\.svg/);
  assert.match(page,/css\/local-fonts\.css/);
 }
 assert.equal([...index.matchAll(/src="assets\/shelf\/[^"]+\.svg"/g)].length,5);
 for(const m of index.matchAll(/src="(assets\/shelf\/[^"]+\.svg)"/g)) assert.ok(read(m[1]).includes('<svg'));
 assert.match(index,/id="main-content"/);
 assert.match(index,/css\/edition.css/);
 assert.match(index,/neo-sidebar/);
 assert.match(taste,/neo-taste-sidebar/);
});
test('Every previously supported language has the new hero copy',()=>{
 const dictionary=read('js/i18n.js');
 for(const key of ['edition_label','edition_hero1','edition_hero2','edition_description','edition_start','edition_discover','edition_reel']){
  assert.equal([...dictionary.matchAll(new RegExp(key+':','g'))].length,7,key);
 }
});

test('modern studio uses a real navigation shell and locally hosted variable fonts',()=>{
 const index=read('index.html'), taste=read('taste-lab.html'), fonts=read('css/local-fonts.css');
 assert.match(index,/class="neo-shell"/); assert.match(index,/class="neo-sidebar-tools"/);
 assert.match(taste,/class="neo-taste-shell"/);
 for (const page of [index,taste]) assert.doesNotMatch(page,/fonts\.googleapis\.com/);
 for(const m of fonts.matchAll(/url\(\.\.\/vendor\/([^\)]+)\)/g)) {
   assert.ok(fs.existsSync(new URL('../vendor/'+m[1],import.meta.url)));
 }
 assert.match(fonts,/Manrope Variable/);
 assert.match(fonts,/Alexandria Variable/);
 assert.match(read('css/edition.css'),/studio-hero\.webp/);
});
