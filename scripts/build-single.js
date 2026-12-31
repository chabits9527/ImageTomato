#!/usr/bin/env node
'use strict';

/**
 * 将 index.html、styles.css、app.js 合并为单个离线可用的 HTML 文件。
 * 产物：dist/ImageTomato.html
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

let html = read('index.html');
const css = read('styles.css');
const js = read('app.js');

if (/<\/style/i.test(css) || /<\/script/i.test(js)) {
  throw new Error('CSS/JS 中包含会提前闭合内联标签的片段');
}

html = html.replace(
  /<link rel="stylesheet" href="(?:\.\/)?styles\.css"\s*\/?>/,
  () => `<style>\n${css}\n</style>`
);
html = html.replace(
  /<script src="(?:\.\/)?app\.js"(?:\s+defer)?\s*><\/script>/,
  () => `<script>\n${js}\n</script>`
);

if (/(?:href|src)="(?:\.\/)?(?:styles\.css|app\.js)"/.test(html)) {
  throw new Error('仍存在外部资源引用，合并失败');
}

const outDir = path.join(root, 'dist');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'ImageTomato.html');
fs.writeFileSync(outFile, html);
console.log(`已生成 ${path.relative(root, outFile)}（${Buffer.byteLength(html)} 字节）`);
