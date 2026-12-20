'use strict';
// Offline, deterministic preparation from an existing pinned dependency.
const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module'),{createHash}=require('node:crypto');
const fontkit=createRequire(require.resolve('pdfkit'))('fontkit'),root=path.resolve(__dirname,'../../..');
const fontRoot=path.dirname(require.resolve('dejavu-fonts-ttf/package.json')),out=path.join(root,'apps/web/public/generator-fonts');
const tables={};
for(const cut of ['Regular','Bold']) {
  const file=cut==='Regular'?'DejaVuSans.ttf':'DejaVuSans-Bold.ttf',bytes=fs.readFileSync(path.join(fontRoot,'ttf',file)),font=fontkit.create(bytes),widths={},kern={};
  const codes=font.characterSet.filter(c=>c===0x301||c>=0x20&&c<=0x24f||c>=0x400&&c<=0x52f||c>=0x1e00&&c<=0x1eff),chars=codes.map(c=>String.fromCodePoint(c));
  for(const c of codes)widths[c]=font.glyphForCodePoint(c).advanceWidth/font.unitsPerEm;
  for(const a of chars)for(const b of chars){const run=font.layout(a+b,{liga:false,clig:false}),delta=run.positions.reduce((sum,p)=>sum+p.xAdvance,0)/font.unitsPerEm-widths[a.codePointAt(0)]-widths[b.codePointAt(0)];if(Math.abs(delta)>0.000001)kern[a+b]=Math.round(delta*1e6)/1e6;}
  tables[cut]={font:file,sha256:createHash('sha256').update(bytes).digest('hex'),widths,kern};
  fs.copyFileSync(path.join(fontRoot,'ttf',file),path.join(out,file));
}
fs.writeFileSync(path.join(out,'DejaVu-LICENSE.txt'),fs.readFileSync(path.join(fontRoot,'LICENSE'),'utf8').replace(/[ \t]+$/gm,''));
fs.writeFileSync(path.join(root,'packages/promotion-renderer/svg-fallback-metrics.json'),JSON.stringify(tables)+'\n');
console.log(JSON.stringify({fonts:Object.keys(tables),glyphs:Object.keys(tables.Regular.widths).length}));
