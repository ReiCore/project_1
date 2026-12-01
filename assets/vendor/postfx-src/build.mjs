import { createRequire } from 'node:module';
import path from 'node:path';
const [nm, out] = process.argv.slice(2);
const esbuild = createRequire(path.join(nm, 'x.js'))('esbuild');
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const map = {
  'three': path.join(here, 'three-shim.cjs'),
  'three/examples/jsm/postprocessing/Pass.js': path.join(here, 'pass-shim.cjs'),
  'postprocessing': path.join(nm, 'postprocessing/build/index.js'),
  'n8ao': path.join(nm, 'n8ao/dist/N8AO.js')
};
await esbuild.build({
  entryPoints: [path.join(here, 'entry.js')], bundle: true, format: 'iife', minify: true, target: 'es2019',
  legalComments: 'eof', outfile: out, logLevel: 'warning',
  plugins: [{ name: 'globals', setup(b) { b.onResolve({ filter: /^(three|postprocessing|n8ao)(\/.*)?$/ }, a => { const p = map[a.path]; if (!p) throw new Error('chưa ánh xạ: ' + a.path); return { path: p }; }); } }]
});
console.log('built', out);
