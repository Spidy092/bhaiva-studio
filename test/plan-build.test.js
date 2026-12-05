import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseDxf} from '../src/ingest.js';
import {blank,requireModel,diagnostics,autoFurnish,quantities} from '../src/model.js';
import {diagnoseBuild} from '../src/plan-build.js';
import {elevationShapes} from '../src/scene.js';

const settings={mode:'centers',wallLayer:'WALL_CENTER',doorLayer:'DOOR_SPAN',windowLayer:'WINDOW_SPAN',thickness:.23,doorH:2.1,windowH:1.2,windowSill:.9,hostTolerance:.02};
async function load(){
 const m=blank('Synthetic layered house'),l=m.levels[0];
 m.source={...parseDxf(await readFile(new URL('../public/samples/house-plan-layered.dxf',import.meta.url),'utf8')),name:'Synthetic DXF',level:l.id,hash:'a'.repeat(64)};
 m.calibration={verified:true,reference:8};m.confirmation=true;l.height=2.8;l.slab=.16;
 return [m,l.id];
}
test('layered DXF creates a canonical editable floor plan without inferring room purpose or height',async()=>{
 const [m,l]=await load(),d=diagnoseBuild(m,l,settings);
 assert.deepEqual([d.walls.length,d.openings.length,d.rooms.length,d.area],[6,7,4,52]);
 assert.ok(d.rooms.every(r=>r.type==='Other'));
 assert.ok(d.walls.every(w=>w.provenance.guideIndexes.length&&w.provenance.source===m.source.hash));
 assert.equal(d.openings.find(o=>o.kind==='door').swingConfirmed,false);
 Object.assign(m,{walls:d.walls,rooms:d.rooms,openings:d.openings,planBuild:{pending:true}});
 requireModel(m);assert.ok(diagnostics(m).blocker.some(s=>s.includes('generated draft')));
 m.planBuild.pending=false;assert.deepEqual(diagnostics(m).blocker,[]);
 assert.ok(elevationShapes(m,'South').faces.length>10);
 assert.equal(quantities(m).find(q=>q.key==='floor').quantity,52);
 const r=m.rooms.find(r=>r.polygon.every(p=>p.x<=4.35));
 r.type='Living';const furn=autoFurnish({...m,rooms:[r]},l);assert.ok(furn.items.length>0);
});
test('fails closed if scale, level dimensions, layer roles or geometry convention are unknown',async()=>{
 const [m,l]=await load();m.confirmation=false;assert.throws(()=>diagnoseBuild(m,l,settings),/scale/);
 m.confirmation=true;m.levels[0].height=null;assert.throws(()=>diagnoseBuild(m,l,settings),/height/);
 m.levels[0].height=2.8;assert.throws(()=>diagnoseBuild(m,l,{...settings,wallLayer:settings.doorLayer}),/distinct/);
 assert.throws(()=>diagnoseBuild(m,l,{...settings,doorH:100}),/height/);
 assert.throws(()=>diagnoseBuild(m,l,{...settings,mode:'unknown'}),/convention/);
});
test('unhosted and overlapping opening spans are withheld with explicit notes',async()=>{
 const [m,l]=await load(),g=m.source.guides.find(g=>g.layer==='DOOR_SPAN');
 m.source.guides.push({...g},{layer:'DOOR_SPAN',a:{x:14,y:14},b:{x:15,y:14}});
 const d=diagnoseBuild(m,l,settings);
 assert.equal(d.openings.length,6);
 assert.equal(d.noted.filter(n=>/Overlapping/.test(n.text)).length,2);
 assert.equal(d.noted.filter(n=>/no supported host/.test(n.text)).length,1);
 m.walls=d.walls;assert.throws(()=>diagnoseBuild(m,l,settings),/empty level/);
});
