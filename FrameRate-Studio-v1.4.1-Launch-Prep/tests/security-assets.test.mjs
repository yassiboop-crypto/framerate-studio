import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = file => fs.readFileSync(new URL('../'+file, import.meta.url),'utf8');
test('pages use only local executable scripts, with no inline handlers', () => {
  for (const page of ['index.html','taste-lab.html']) {
    const src = read(page);
    for (const match of src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const local = match[1].match(/\bsrc="([^"]+)"/);
      assert.ok(local && !/^(?:https?:|\/\/)/i.test(local[1]),page);
      assert.equal(match[2].trim(),'');
      assert.ok(fs.existsSync(new URL('../'+local[1].split('?')[0],import.meta.url)));
    }
    assert.doesNotMatch(src,/\son(?:click|input|change|keydown|mouseleave|error)\s*=/i);
    assert.match(src,/assets\/tmdb-logo\.svg/);
  }
  for (const file of ['js/app.js','js/api.js']) assert.doesNotMatch(read(file),/\son(?:click|input|change|keydown|mouseleave|error)\s*=\s*["']/i);
});
test('CSP allows local scripts only and every markup action is registered', () => {
  assert.match(read('_headers'),/script-src 'self';/);
  assert.match(read('_headers'),/frame-ancestors 'none'/);
  assert.match(read('css/styles.css'),/\.fr-auth-overlay\.hidden\s*\{\s*display:\s*none/);
  const actions = read('js/ui-actions.js');
  for (const file of ['index.html','js/app.js','js/api.js']) {
    for (const match of read(file).matchAll(/data-fr-(?:click|input|change|keydown|mouseleave|error)="([^"]+)"/g)) {
      assert.ok(actions.includes(JSON.stringify(match[1])+':'),file+': '+match[1]);
    }
  }
  assert.doesNotMatch(actions,/\beval\s*\(|new Function\s*\(/);
});
test('delegated UI dispatch accepts only registered actions', () => {
  const listeners = {}, calls = [];
  class Element {
    constructor(action, data = {}) {this.action=action;this.dataset=data;}
    closest(){return this;}
    getAttribute(){return this.action;}
    matches(){return true;}
  }
  vm.runInNewContext(read('js/ui-actions.js'), {
    Element, document:{addEventListener:(kind,fn)=>listeners[kind]=fn},
    window:{App:{quickSelectCurated:id=>calls.push(id),submitDirectorAnswer:i=>calls.push(i)}}
  });
  listeners.click({target:new Element('click-App-quickSelectCurated-parasite')});
  listeners.click({target:new Element('click-App-submitDirectorAnswer',{frIndex:'2'})});
  listeners.click({target:new Element('click-App-submitDirectorAnswer',{frIndex:'NaN'})});
  listeners.click({target:new Element('constructor')});
  assert.deepEqual(calls,['parasite',2]);
});
