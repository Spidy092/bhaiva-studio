import {test} from 'node:test';
import assert from 'node:assert/strict';
import {area,blank,demo,detectRooms,diagnostics,furnitureIssue,wallPieces,quantities,pathCheck,requireModel,uid} from '../src/model.js';
import {parseDxf,rasterGuides} from '../src/ingest.js';
import {elevationShapes,glb,sideOrder} from '../src/scene.js';
import {csv,elevationPdf,elevationSvg} from '../src/export.js';

test('synthetic reviewed dimensions produce four connected rooms',()=>{
 const m=demo();requireModel(m);const found=detectRooms(m.walls);assert.equal(found.length,4);
 assert.equal(found.reduce((s,p)=>s+area(p),0),63);assert.deepEqual(diagnostics(m).blocker,[]);
});
test('blank projects cannot be approved',()=>{
 const m=blank();assert.match(diagnostics(m).blocker.join(' '),/Confirm plan dimensions/);
});
test('openings are subtracted from real wall solids and quantities',()=>{
 const m=demo(),w=m.walls[0],o=m.openings.find(x=>x.wall===w.id),p=wallPieces(m,w);
 const wallArea=p.reduce((s,x)=>s+(x.b-x.a)*x.h,0);
 assert.ok(Math.abs(wallArea-(4.7*2.85-o.width*o.height))<.000001);
 const q=quantities(m).find(x=>x.key==='floor');assert.equal(q.quantity,63);assert.equal(q.rate,null);
 m.waste=10;assert.equal(quantities(m)[0].purchase,69.3);
 m.openings.push({...o,id:uid()});assert.ok(diagnostics(m).blocker.includes('Openings overlap.'));
});
test('invalid furniture and walking through a solid wall are rejected',()=>{
 const m=demo(),l=m.levels[0].id;
 const f=Object.assign({},m.furniture[0],{x:-99,y:-99});assert.match(furnitureIssue(m,f),/outside/);
 m.furniture=[];assert.match(pathCheck(m,[{x:1,y:1,level:l},{x:7,y:1,level:l}]),/wall/);
 assert.equal(pathCheck(m,[{x:1,y:1.75,level:l},{x:7,y:1.75,level:l}]),null);
 assert.match(pathCheck(m,[{x:1,y:1.75,level:l},{x:7,y:1.75,level:l}],2.2),/wall/);
});
test('DXF expands lines and normalizes real drawing units, flags unitless',()=>{
 const str=['0','SECTION','2','HEADER','9','$INSUNITS','70','4','0','ENDSEC','0','SECTION','2','ENTITIES','0','LINE','8','WALL_CENTER','10','0','20','0','11','3500','21','0','0','ENDSEC','0','EOF'].join('\n');
 const src=parseDxf(str);assert.equal(src.knownUnits,true);assert.equal(src.guides[0].b.x,3.5);assert.equal(src.guides[0].layer,'WALL_CENTER');
 assert.match(parseDxf(str.replace('70\n4','70\n0')).warnings.join(' '),/Unitless/);
});
test('raster extraction finds ink candidates without declaring architectural semantics',()=>{
 const W=140,H=100,data=new Uint8ClampedArray(W*H*4).fill(255);
 for(let y=18;y<20;y++)for(let x=10;x<95;x++){const i=(y*W+x)*4;data[i]=data[i+1]=data[i+2]=0;}
 assert.ok(rasterGuides(data,W,H,10).some(x=>x.layer==='Raster candidates'&&x.a.y===x.b.y));
});
test('orthographic shapes update when a wall changes; PDFs have four pages',async()=>{
 const m=demo(),first=elevationShapes(m,'South');assert.ok(first.faces.length>100);
 m.walls[0].a.x=-1;assert.ok(elevationShapes(m,'South').w>first.w);
 assert.equal(sideOrder(m).length,4);
 const pdf=elevationPdf(m),t=Buffer.from(await pdf.arrayBuffer()).toString('latin1');
 assert.ok(t.startsWith('%PDF'));assert.match(t,/\/Count 4/);
 m.name='A<script>B';assert.ok(!elevationSvg(m,'South','<img>').includes('<img>'));
});
test('GLB contains valid glTF binary structure',async()=>{
 if(typeof FileReader==='undefined')globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(b=>{this.result=b;queueMicrotask(()=>this.onloadend?.())})}};
 const b=Buffer.from(await glb(demo()));assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const len=b.readUInt32LE(12),data=JSON.parse(b.toString('utf8',20,20+len));assert.ok(data.meshes.length>15);
});
test('project import rejects malformed content and unsafe source URL',()=>{
 const m=demo();m.source.image='https://not-allowed.example/path';assert.throws(()=>requireModel(m),/Invalid source/);
 m.source.image=null;m.walls[0].thickness=-1;assert.throws(()=>requireModel(m),/Invalid walls/);
});
test('CSV preserves missing rates and neutralizes spreadsheet formula strings',()=>{
 const m=demo();m.rateCards.floor={value:1,currency:'INR',source:'=untrusted()',date:'2026-12-01'};
 assert.ok(csv(m).includes('"\'=untrusted()"'));
});
