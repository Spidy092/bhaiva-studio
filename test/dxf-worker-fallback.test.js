import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readDxf} from '../src/ingest.js';
const data=await fs.readFile(new URL('../public/samples/house-plan-layered.dxf',import.meta.url));
const blocked=()=>{throw new DOMException('Blocked by browser','SecurityError');};
test('a browser refusing to create a Worker still imports a supported DXF locally',async()=>{
 const result=await readDxf(new Blob([data]),{makeWorker:blocked});
 assert.equal(result.type,'dxf');
 assert.ok(result.guides.some(g=>g.layer==='WALL_CENTER'));
});
test('a Worker script load error falls back after stopping the original worker',async()=>{
 let stopped=false;
 const result=await readDxf(new Blob([data]),{makeWorker:()=>({
  terminate(){stopped=true;},postMessage(){queueMicrotask(()=>this.onerror({preventDefault(){}}));}
 })});
 assert.ok(stopped&&result.guides.length);
});
test('a parser rejection is preserved; emergency parsing is size- and format-bounded',async()=>{
 await assert.rejects(readDxf(new Blob([data]),{makeWorker:()=>({
  terminate(){},postMessage(){queueMicrotask(()=>this.onmessage({data:{error:'Parser rejected the drawing'}}));}
 })}),/Parser rejected the drawing/);
 await assert.rejects(readDxf(new Blob(['x'.repeat(2*1024*1024+1)]),{makeWorker:blocked}),/smaller than 2 MB/);
 await assert.rejects(readDxf(new Blob(['<html>GitHub preview</html>']),{makeWorker:blocked}),/incomplete or too complex/);
});
