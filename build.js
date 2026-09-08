/* Bundles index.html + css/ + js/ into one self-contained file in dist/ */
const fs = require('fs'), path = require('path');
const root = __dirname;
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

let html = read('index.html');

// inline the stylesheet
html = html.replace(/[ \t]*<link rel="stylesheet" href="css\/style\.css">\n?/,
  '<style>\n' + read('css/style.css') + '\n</style>\n');

// inline every script, in the order index.html declares them
const scripts = [...html.matchAll(/[ \t]*<script src="(js\/[^"]+)"><\/script>\n?/g)];
const bundle = scripts.map(m => '/* ===== ' + m[1] + ' ===== */\n' + read(m[1])).join('\n');
html = html.replace(scripts[0][0], '<script>\n' + bundle + '\n</script>\n');
for (let i = 1; i < scripts.length; i++) html = html.replace(scripts[i][0], '');

const out = path.join(root, 'dist', 'age-of-civilizations.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('built', out, (html.length / 1024).toFixed(0) + ' KB,',
  scripts.length, 'scripts inlined');
