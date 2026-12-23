// Copy pinned browser distributions and accompanying upstream license texts.
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { cwd } from 'node:process';
import { join } from 'node:path';
const root = cwd();
mkdirSync(join(root, 'vendor'), { recursive: true });
for (const [src, name] of [
  ['node_modules/@supabase/supabase-js/dist/umd/supabase.js', 'supabase.js'],
  ['node_modules/@supabase/supabase-js/LICENSE', 'supabase.LICENSE.txt'],
  ['node_modules/jszip/dist/jszip.min.js', 'jszip.min.js'],
  ['node_modules/jszip/LICENSE.markdown', 'jszip.LICENSE.txt']
]) copyFileSync(join(root, src), join(root, 'vendor', name));

// Variable font subsets and the upstream OFL licenses; no Google Fonts CDN.
for (const family of ['manrope','alexandria']) {
  const pkg = join(root,'node_modules/@fontsource-variable',family);
  const all = readFileSync(join(pkg,'index.css'),'utf8');
  const subsets = family === 'manrope' ? ['latin','latin-ext','cyrillic','greek'] : ['arabic'];
  const css = all.split(/(?=\/\* [a-z])/).filter(block => subsets.some(s => block.includes(family+'-'+s+'-wght-normal.woff2'))).join('\n');
  for (const subset of subsets) {
    const name=family+'-'+subset+'-wght-normal.woff2';
    copyFileSync(join(pkg,'files',name),join(root,'vendor',name));
  }
  copyFileSync(join(pkg,'LICENSE'),join(root,'vendor',family+'.LICENSE.txt'));
  const out=join(root,'css','local-fonts.css');
  const adjusted=css.replaceAll('./files/','../vendor/');
  if(family==='manrope')writeFileSync(out,adjusted);else writeFileSync(out,readFileSync(out,'utf8')+'\n'+adjusted);
}
