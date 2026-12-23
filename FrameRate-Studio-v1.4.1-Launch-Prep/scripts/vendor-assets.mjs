// Copy pinned browser distributions and accompanying upstream license texts.
import { mkdirSync, copyFileSync } from 'node:fs';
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
