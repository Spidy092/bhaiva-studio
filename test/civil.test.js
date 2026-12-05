import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditTakeoff,changeCsv,civilCsv,civilExample,checksFor,parseDimension,revisionDelta} from '../src/civil.js';
import {dimensionText} from '../src/dimension-evidence.js';
import {diagnostics,requireModel,uid} from '../src/model.js';
import {civilReviewPdf} from '../src/export.js';
test('dimensions require explicit units, preserve literal evidence and reject ambiguity',()=>{
 assert.equal(parseDimension('4,700 mm'),4.7);assert.equal(parseDimension('212.4 cm'),2.124);
 assert.equal(parseDimension("12’ 6”"),3.81);assert.equal(parseDimension("12'-6\""),3.81);
 for(const x of ['4700','4,70 m','1200 × 800 mm',"12' 15\"",'-2 m','<img>','inch 2'])assert.equal(parseDimension(x),null,x);
 const view={width:100,height:100,convertToViewportPoint:(x,y)=>[x,100-y]};
 const rows=dimensionText([{str:'3500 mm',transform:[1,0,0,1,50,40]},{str:'3500',transform:[1,0,0,1,50,60]}],view,10,10);
 assert.deepEqual(rows,[{label:'3500 mm',value:3.5,x:5,y:6}]);
});
test('out of tolerance is an approval blocker; removing a linked wall does not silently pass',()=>{
 const m=requireModel(civilExample());
 assert.deepEqual(checksFor(m).map(x=>[x.status,x.differenceMm]),[['Within tolerance',0],['Out of tolerance',50]]);
 assert.ok(diagnostics(m).blocker.some(x=>x.includes('Dimension check')));
 const wall=m.dimensionChecks[0].wall;m.walls=m.walls.filter(w=>w.id!==wall);m.openings=m.openings.filter(o=>o.wall!==wall);
 assert.equal(checksFor(m)[0].status,'Missing wall');
 const bad={...m,dimensionChecks:[{...m.dimensionChecks[0],toleranceMm:-1}]};assert.throws(()=>requireModel(bad),/Invalid dimension/);
});
test('delta uses approved same-project baseline and shows quantity effect of an opening width edit',()=>{
 const m=civilExample(),d=revisionDelta(m.history[0],m);
 assert.equal(d.from,1);assert.equal(d.to,2);
 assert.deepEqual(d.changes.map(x=>[x.kind,x.fields]),[['openings',['width']]]);
 assert.ok(d.changes[0].oldA&&d.changes[0].a);
 assert.equal(d.quantities[0].delta,-.375);
 assert.equal(revisionDelta({...m.history[0],id:uid()},m),null);
 assert.equal(revisionDelta({...m.history[0],approval:null},m),null);
});
test('traceable takeoff preserves missing quantities and disallows double opening subtraction',()=>{
 const m=civilExample(),w=m.walls[0],o=m.openings.find(o=>o.wall===w.id);
 const row=auditTakeoff(m).find(r=>r.id===w.id);assert.equal(row.gross,13.395);assert.equal(row.deduction,2.25);assert.equal(row.net,11.145);
 m.openings.push({...o,id:uid()});const bad=auditTakeoff(m).find(r=>r.id===w.id);assert.equal(bad.net,null);assert.match(bad.status,/overlap/);
 m.roomsStale=true;assert.ok(auditTakeoff(m).filter(r=>r.kind==='Room').every(r=>r.net===null));
});
test('civil CSV and PDF identify draft, source and approved baseline',async()=>{
 const m=civilExample(),baseline=m.history[0],delta=revisionDelta(baseline,m);
 assert.match(civilCsv(m),/Draft/);assert.match(changeCsv(m,delta),/-0.375/);
 const bytes=Buffer.from(await (await civilReviewPdf(m,baseline)).arrayBuffer()).toString('latin1');
 assert.ok(bytes.startsWith('%PDF-'));assert.match(bytes,/DRAFT/);assert.match(bytes,/Synthetic plan/);
});
