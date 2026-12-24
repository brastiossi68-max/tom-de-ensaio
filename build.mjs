import { build } from 'esbuild';
import { readFileSync as read, writeFileSync, mkdirSync, cpSync } from 'node:fs';
const js = (await build({ entryPoints: ['src/app.ts'], bundle: true, format: 'esm', target: 'es2022', charset: 'utf8', write: false })).outputFiles[0].text;
const font = (family, file, weight) => `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${read(`node_modules/@fontsource/${file}-latin-${weight}-normal.woff2`).toString('base64')}) format("woff2")}\n`;
const css = font('Barlow Condensed', 'barlow-condensed/files/barlow-condensed', 600) + font('Barlow', 'barlow/files/barlow', 400) + read('src/style.css', 'utf8');
mkdirSync('dist', { recursive: true }); cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/index.html', read('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js.replaceAll('</script', '<\\/script')));
