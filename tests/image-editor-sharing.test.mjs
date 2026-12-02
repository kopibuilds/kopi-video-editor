import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const template=readFileSync(new URL('../templates/image-editor.html',import.meta.url),'utf8');

test('saved HTML preserves current edits as safely embedded defaults',async()=>{
  const model={version:2,filename:'poster',photos:{portrait:{src:'data:image/png;base64,AAAA',zoom:1.7,panX:-.4,panY:.2}},texts:{headline:{text:'Edited </script><script>globalThis.UNSAFE=true</script> $&\nLiteral \\u2028 and separator \u2028'}}};
  const source=template.replace('__EDITOR_PROJECT__',JSON.stringify({filename:'original'})).replace('__STORAGE_KEY__','original-storage');
  const script={textContent:source.match(/<script>([\s\S]*?)<\/script>/)[1]};
  const undo={disabled:false};let optionsCleared=false,readyRemoved=false,downloaded,committed=false;
  const copy={
    querySelector:id=>id==='#layer'?{replaceChildren(){optionsCleared=true}}:undo,
    querySelectorAll:()=>[script],
    removeAttribute(name){readyRemoved=name==='data-ready'},
    get outerHTML(){return '<html><body><script>'+script.textContent+'</script></body></html>'}
  };
  const button={};
  const context=vm.createContext({model,document:{documentElement:{cloneNode:()=>copy}},$:()=>button,Blob,Date,Math,
    endEdit(){committed=true},download(blob,name){downloaded={blob,name}},status(){}});
  const handler=template.slice(template.indexOf("$('saveHtml').onclick="),template.indexOf("$('save').onclick="));
  vm.runInContext(handler,context);button.onclick();
  const html=await downloaded.blob.text();
  assert.equal(downloaded.name,'poster-edited.html');
  assert.ok(html.startsWith('<!doctype html>\n<html>'));
  assert.ok(committed&&optionsCleared&&readyRemoved&&undo.disabled);
  const savedScript=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(()=>new vm.Script(savedScript));
  assert.deepEqual(JSON.parse(savedScript.match(/^const SEED = (.*);$/m)[1]),model);
  assert.match(savedScript,/const STORAGE_KEY = 'shared-/);
  assert.doesNotMatch(savedScript,/const STORAGE_KEY = 'original-storage'/);
  assert.equal((html.match(/<script>/g)||[]).length,1,'edited text cannot break out of the data');
});
