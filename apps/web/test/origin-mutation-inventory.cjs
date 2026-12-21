'use strict';
// Enumerate every exported BFF mutation with TypeScript AST, including aliases.
const fs=require('fs'),path=require('path'),{createRequire}=require('module');
const root=path.resolve(__dirname,'../../..'),req=createRequire(path.join(root,'apps/web/package.json')),ts=req('typescript');
const unsafe=new Set(['POST','PUT','PATCH','DELETE']),cache=new Map();
function read(file){
 if(cache.has(file))return cache.get(file);
 const source=fs.readFileSync(file,'utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true),functions=new Map(),imports=new Map(),exports=[];
 const item={source,ast,functions,imports,exports};cache.set(file,item);
 for(const n of ast.statements){
  if(ts.isImportDeclaration(n)&&n.importClause?.namedBindings&&ts.isNamedImports(n.importClause.namedBindings)){
   const id=n.moduleSpecifier.text,p=id.startsWith('@/')?path.resolve(root,'apps/web',id.slice(2)):id.startsWith('.')?path.resolve(path.dirname(file),id):null;
   if(p)for(const e of n.importClause.namedBindings.elements)imports.set(e.name.text,{file:p+'.ts',name:e.propertyName?.text||e.name.text});
  }
  if(ts.isFunctionDeclaration(n)&&n.name){functions.set(n.name.text,n);if(n.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)&&unsafe.has(n.name.text))exports.push({method:n.name.text,name:n.name.text});}
  if(ts.isVariableStatement(n))for(const d of n.declarationList.declarations){if(!ts.isIdentifier(d.name))continue;functions.set(d.name.text,d.initializer);if(n.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)&&unsafe.has(d.name.text))exports.push({method:d.name.text,name:d.name.text});}
  if(ts.isExportDeclaration(n)&&n.exportClause&&ts.isNamedExports(n.exportClause))for(const e of n.exportClause.elements)if(unsafe.has(e.name.text))exports.push({method:e.name.text,name:e.propertyName?.text||e.name.text});
 }
 return item;
}
function guards(file,name,seen=new Set()){
 const key=file+':'+name;if(seen.has(key))return[];seen.add(key);
 if(file.endsWith(path.normalize('lib/request-origin.ts'))&&['invalidRequestOrigin','rejectInvalidRequestOrigin'].includes(name))return['canonical'];
 const unit=read(file),imported=unit.imports.get(name);if(imported&&fs.existsSync(imported.file))return guards(imported.file,imported.name,seen);
 const node=unit.functions.get(name);if(!node)return[];
 if(ts.isIdentifier(node))return guards(file,node.text,seen);
 const found=[];function visit(n){if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression))found.push(...guards(file,n.expression.text,seen));ts.forEachChild(n,visit)}visit(node);
 return [...new Set(found)];
}
function inventory(){
 const rows=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(e.name==='route.ts'){for(const ex of read(f).exports){const route='/api/'+path.relative(path.join(root,'apps/web/app/api'),path.dirname(f)).split(path.sep).join('/');rows.push({file:path.relative(root,f).split(path.sep).join('/'),route,method:ex.method,guards:guards(f,ex.name),retired:route==='/api/artist/subscription/checkout'});}}}}walk(path.join(root,'apps/web/app/api'));return rows;
}
module.exports={inventory};if(require.main===module)console.log(JSON.stringify(inventory(),null,2));
