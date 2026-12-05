import {area,demo,length,meters,openingsOf,toSnapshot,uid} from './model.js';

const rounded=(n,d=6)=>Number(n.toFixed(d));
export {parseDimension,dimensionText,checksFor} from './dimension-evidence.js';
const num=(x)=>Number.isFinite(x)&&x>0;
function subtractOpenings(m,w,h,L){
 const list=openingsOf(m,w.id);
 for(const o of list){
 if(o.offset-o.width/2<-.0000001||o.offset+o.width/2>L+1e-7||o.sill+o.height>h+1e-7){
 return {valid:false,why:'Opening exceeds its wall bounds'};
 }
 }
 for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
 const a=list[i],b=list[j];
 if(Math.abs(a.offset-b.offset)<(a.width+b.width)/2-1e-7&&a.sill<b.sill+b.height-1e-7&&b.sill<a.sill+a.height-1e-7)return {valid:false,why:'Opening areas overlap'};
 }
 return {valid:true,area:list.reduce((s,o)=>s+o.width*o.height,0)};
}
export function auditTakeoff(m){
 const rows=[];
 for(const l of m.levels){
 const w=m.walls.filter(w=>w.level===l.id),rooms=m.rooms.filter(r=>r.level===l.id);
 for(const [i,o] of w.entries()){
 const wallLength=length(o.a,o.b);
 const opening=num(l.height)&&wallLength>.059999?subtractOpenings(m,o,l.height,wallLength):{valid:false,why:'Wall height or length is incomplete'};
 const gross=opening.valid?wallLength*l.height:null;
 rows.push({id:o.id,level:l.name,levelId:l.id,kind:'Wall',name:'Wall '+(i+1),length:rounded(wallLength),height:l.height??null,thickness:o.thickness,
 gross:gross===null?null:rounded(gross),deduction:opening.valid?rounded(opening.area):null,net:opening.valid?rounded(gross-opening.area):null,
 source:o.provenance?.layer?'DXF/PDF guide: '+String(o.provenance.layer).slice(0,100):'Modeled wall',status:opening.valid?'Modeled one-face area':opening.why});
 }
 for(const r of rooms)rows.push({id:r.id,level:l.name,levelId:l.id,kind:'Room',name:r.name,net:m.roomsStale?null:rounded(area(r.polygon)),source:'Modeled room polygon',status:m.roomsStale?'Outline review needed':'Polygon area; no void deductions assumed'});
 }
 return rows;
}
export function summaries(rows){
 const result=new Map();
 for(const x of rows){
 if(!result.has(x.levelId))result.set(x.levelId,{level:x.level,wallLength:0,wallNet:0,roomNet:0,missingWall:0,missingRoom:0,walls:0,rooms:0});
 const a=result.get(x.levelId);
 if(x.kind==='Wall'){a.walls++;a.wallLength+=x.length;if(x.net===null)a.missingWall++;else a.wallNet+=x.net;}
 else {a.rooms++;if(x.net===null)a.missingRoom++;else a.roomNet+=x.net;}
 }
 return [...result.values()].map(a=>({...a,wallLength:rounded(a.wallLength),wallNet:rounded(a.wallNet),roomNet:rounded(a.roomNet)}));
}
const geometryKeys={levels:['z','height','slab'],walls:['level','a','b','thickness','color'],openings:['wall','kind','offset','width','height','sill','swing'],rooms:['level','polygon','name','type','color'],stairs:['level','x','y','w','d','h','angle','steps'],furniture:['level','sku','x','y','w','d','h','angle','color']};
function openingSegment(opening,model){
 if(!opening)return null;const w=model.walls.find(x=>x.id===opening.wall);
 if(!w)return null;const L=length(w.a,w.b);if(!L)return null;
 const point=d=>({x:w.a.x+(w.b.x-w.a.x)*d/L,y:w.a.y+(w.b.y-w.a.y)*d/L});
 return {a:point(opening.offset-opening.width/2),b:point(opening.offset+opening.width/2),level:w.level};
}
const stable=(v)=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(p=>[p,x[p]])):x);
function summaryDiff(before,after){
 const a=new Map(before.map(r=>[r.id,r])),b=new Map(after.map(r=>[r.id,r]));
 return [...new Set([...a.keys(),...b.keys()])].flatMap(id=>{
 const x=a.get(id),y=b.get(id),delta=x&&y&&x.net!==null&&y.net!==null?rounded(y.net-x.net):null;
 if(x&&y&&delta===0&&x.length===y.length&&x.gross===y.gross&&x.deduction===y.deduction&&x.status===y.status)return [];
 return [{id,before:x??null,after:y??null,delta}];
 });
}
export function revisionDelta(baseline,now){
 if(!baseline||baseline.id!==now.id||baseline.rev>=now.rev||baseline.approval?.rev!==baseline.rev)return null;
 const changes=[];
 for(const [kind,keys] of Object.entries(geometryKeys)){
 const b=new Map((baseline[kind]??[]).map(x=>[x.id,x])),n=new Map((now[kind]??[]).map(x=>[x.id,x]));
 for(const id of new Set([...b.keys(),...n.keys()])){
 const old=b.get(id),item=n.get(id);
 const fields=old&&item?keys.filter(k=>stable(old[k])!==stable(item[k])):[];
 const os=kind==='openings'?openingSegment(old,baseline):null,ns=kind==='openings'?openingSegment(item,now):null;
 if(!old||!item||fields.length)changes.push({kind,id,change:!old?'Added':!item?'Removed':'Changed',fields,level:ns?.level??os?.level??item?.level??old?.level??null,a:ns?.a??item?.a??null,b:ns?.b??item?.b??null,oldA:os?.a??old?.a??null,oldB:os?.b??old?.b??null,name:item?.name??old?.name??item?.kind??old?.kind??kind.slice(0,-1)});
 }}
 if(stable(baseline.facade)!==stable(now.facade)||baseline.front!==now.front)changes.push({kind:'facade',id:null,change:'Changed',fields:['Exterior settings'],name:'Façade or orientation'});
 return {from:baseline.rev,to:now.rev,changes,quantities:summaryDiff(auditTakeoff(baseline),auditTakeoff(now))};
}
export function civilExample(){
 const m=demo();m.name='Civil review sample';const old=toSnapshot(m);
 old.approval={rev:1,name:'Synthetic reference only',notes:'Demo baseline, not a real approval',at:new Date().toISOString()};
 m.history=[old];m.lastApproval=old.approval;m.rev=2;
 const win=m.openings.find(o=>o.kind==='window'&&o.wall===m.walls[0].id);
 win.width=meters(win.width+.3);
 m.dimensionChecks=[
 {id:uid(),wall:m.walls[0].id,label:'4.700 m',source:'Synthetic plan / north wall centerline',expected:4.7,toleranceMm:5},
 {id:uid(),wall:m.walls[1].id,label:'4.250 m',source:'Synthetic plan / independent written reference',expected:4.25,toleranceMm:5},
 ];
 m.audit=[{rev:2,label:'Synthetic revision: widened a window; one check intentionally fails',at:new Date().toISOString()}];
 return m;
}
export function csvEscape(value){
 let s=String(value??'');if(typeof value==='string'&&/^\s*[=+\-@\t\r\n]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function civilCsv(m){
 return [
 ['Project','Revision','Review state','Level','Type','Model ID','Item','Length (m)','Height (m)','Thickness (m)','Gross face area (m2)','Opening deduction (m2)','Net one-face or polygon area (m2)','Basis','Status'],
 ...auditTakeoff(m).map(x=>[m.name,m.rev,m.approval?.rev===m.rev?'Reviewed':'Draft',x.level,x.kind,x.id,x.name,x.length,x.height,x.thickness,x.gross,x.deduction,x.net,x.source,x.status]),
 ].map(r=>r.map(csvEscape).join(',')).join('\r\n');
}
export function changeCsv(m,d){
 const state=m.approval?.rev===m.rev?'Reviewed':'Draft';
 return [
 ['Project','From approved revision','To revision','Review state','Record','Change','Object type','Object ID','Changed fields','Before net area (m2)','After net area (m2)','Delta net area (m2)'],
 ...d.changes.map(c=>[m.name,d.from,d.to,state,'Object',c.change,c.kind,c.id,c.fields.join('; ')]),
 ...d.quantities.map(q=>[m.name,d.from,d.to,state,'Quantity',!q.before?'Added':!q.after?'Removed':'Changed',q.after?.kind??q.before?.kind,q.id,'',q.before?.net,q.after?.net,q.delta]),
 ].map(r=>r.map(csvEscape).join(',')).join('\r\n');
}
