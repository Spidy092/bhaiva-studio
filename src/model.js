import {sheetReviewValid} from './sheets.js';
import {checksFor,validateChecks} from './dimension-evidence.js';
export const uid=()=>globalThis.crypto.randomUUID();
export const clone=o=>structuredClone(o);
export const meters=n=>Math.round(n*1000)/1000;
export const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const close=(a,b,t=.0001)=>length(a,b)<t;
export const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-b.x*a.y},0))/2;
export const box=(x,y,w,d)=>[{x:x-w/2,y:y-d/2},{x:x+w/2,y:y-d/2},{x:x+w/2,y:y+d/2},{x:x-w/2,y:y+d/2}];
export const pointIn=(p,poly)=>poly.reduce((v,a,i)=>{const b=poly[(i+1)%poly.length];return (a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x?!v:v},false);
export const project=(p,a,b)=>{const l=length(a,b)||1;const along=((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/l;const offset=Math.max(0,Math.min(l,along));return {offset,distance:length(p,{x:a.x+(b.x-a.x)*offset/l,y:a.y+(b.y-a.y)*offset/l})}};
export const wallsOf=(m,id)=>m.walls.filter(w=>w.level===id);
export const openingsOf=(m,id)=>m.openings.filter(o=>o.wall===id).sort((a,b)=>a.offset-b.offset);
export const maxHeight=m=>Math.max(2,...m.levels.map(l=>l.z+(l.height??0)+.5));
export const segments=(p,closed=true)=>p.slice(0,closed?p.length:p.length-1).map((a,i)=>[a,p[(i+1)%p.length]]);
export function intersect(a,b,c,d){
 const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,k=rx*sy-ry*sx;
 if(Math.abs(k)<1e-9)return null;
 const t=((c.x-a.x)*sy-(c.y-a.y)*sx)/k,u=((c.x-a.x)*ry-(c.y-a.y)*rx)/k;
 return t>=-1e-8&&t<=1+1e-8&&u>=-1e-8&&u<=1+1e-8?{x:a.x+t*rx,y:a.y+t*ry}:null;
}
export function footprint(o,margin=0){
 const cs=Math.cos(o.angle*Math.PI/180),sn=Math.sin(o.angle*Math.PI/180);
 return box(0,0,o.w+margin*2,o.d+margin*2).map(p=>({x:o.x+p.x*cs-p.y*sn,y:o.y+p.x*sn+p.y*cs}));
}
export function overlaps(a,b){return a.some(p=>pointIn(p,b))||b.some(p=>pointIn(p,a))||segments(a).some(([p,q])=>segments(b).some(([u,v])=>intersect(p,q,u,v)));}
export function wallPolygon(w,thickness=w.thickness){const L=length(w.a,w.b)||1;const n={x:-(w.b.y-w.a.y)/L*thickness/2,y:(w.b.x-w.a.x)/L*thickness/2};return [{x:w.a.x+n.x,y:w.a.y+n.y},{x:w.b.x+n.x,y:w.b.y+n.y},{x:w.b.x-n.x,y:w.b.y-n.y},{x:w.a.x-n.x,y:w.a.y-n.y}];}
export const catalog=[
 ['sofa','Three-seat sofa',2.1,.88,.84,'#54736d'],['bed','Double bed',1.55,2.02,.66,'#ae8d69'],['table','Dining table',1.55,.84,.75,'#9e6f4b'],['chair','Dining chair',.46,.51,.82,'#c08761'],['wardrobe','Wardrobe',1.25,.62,2.15,'#9c765d'],['counter','Kitchen counter',1.8,.65,.9,'#7e9891'],['desk','Study desk',1.15,.58,.75,'#b18159'],['diwan','Diwan',1.8,.75,.55,'#b47759'],['puja','Puja unit',.6,.45,1.2,'#916047'],['bath','Bath vanity',.8,.49,.84,'#80a9a3']
].map(([sku,name,w,d,h,color])=>({sku,name,w,d,h,color}));
export const palettes={Linen:{wall:'#e4dbcc',floor:'#a48567',trim:'#193a34',accent:'#b66e4e'},Mineral:{wall:'#d8dddb',floor:'#a29a89',trim:'#39454b',accent:'#708773'},Clay:{wall:'#e6c6ad',floor:'#9d6347',trim:'#402d29',accent:'#771e24'}};
export function blank(name='Untitled project'){
 return {schema:1,id:uid(),name,rev:1,updatedAt:new Date().toISOString(),approval:null,lastApproval:null,history:[],audit:[],source:null,calibration:null,confirmation:false,units:'m',front:'South',levels:[{id:uid(),name:'Ground floor',z:0,height:null,slab:null}],walls:[],openings:[],rooms:[],furniture:[],stairs:[],paths:[],facade:{style:'Linen',parapet:0,roof:0,porch:0,balcony:0,screen:false},rateCards:{},waste:0};
}
export const toSnapshot=m=>{const {history,audit,lastApproval,sheetReview,...rest}=m;return clone(rest)};
export function demo(){
 const m=blank('Courtyard House');m.source={name:'Built-in synthetic fixture',type:'demo',guides:[],warnings:[]};m.calibration={factor:1,reference:9,second:7,verified:true,method:'Synthetic fixture'};m.confirmation=true;
 const l=m.levels[0];l.height=2.85;l.slab=.19;
 const pts=[[0,0],[4.7,0],[9,0],[9,3.4],[9,7],[4.7,7],[0,7],[0,3.4]].map(([x,y])=>({x,y}));
 const pairs=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0],[1,5],[7,3]];
 m.walls=pairs.map(([a,b],i)=>({id:uid(),level:l.id,a:pts[a],b:pts[b],thickness:i<8?.24:.13,color:null}));
 const add=(i,kind,offset,width,height,sill)=>m.openings.push({id:uid(),wall:m.walls[i].id,kind,offset,width,height,sill,swing:'in'});
 add(7,'door',1.3,1,2.1,0);add(0,'window',2.55,1.5,1.25,.85);add(1,'window',2.2,1.45,1.2,.9);add(3,'window',1.8,1.55,1.2,.9);add(5,'window',2.02,1.65,1.2,.9);add(8,'door',1.75,.9,2.1,0);add(8,'door',5.1,.9,2.1,0);add(9,'door',2.7,1,2.1,0);add(9,'door',6.5,.9,2.1,0);
 m.rooms=[
 ['Living','Living',[0,0,4.7,3.4]],['Dining','Dining',[4.7,0,9,3.4]],['Bedroom','Bedroom',[0,3.4,4.7,7]],['Kitchen','Kitchen',[4.7,3.4,9,7]]
 ].map(([name,type,[x,y,X,Y]])=>({id:uid(),name,type,level:l.id,polygon:[{x,y},{x:X,y},{x:X,y:Y},{x,y:Y}],color:null}));
 m.facade.parapet=.34;m.facade.porch=.72;m.facade.screen=true;
 m.furniture=autoFurnish(m,l.id).items;
 m.paths=[{id:uid(),level:l.id,x:1,y:2.7},{id:uid(),level:l.id,x:3.9,y:2.7}];
 return m;
}
export function bounds(m,level){
 const p=[...m.walls.filter(w=>!level||w.level===level).flatMap(w=>[w.a,w.b]),...m.rooms.filter(r=>!level||r.level===level).flatMap(r=>r.polygon)];
 if(!p.length)return {x:0,y:0,w:10,h:8};
 const x=Math.min(...p.map(p=>p.x)),y=Math.min(...p.map(p=>p.y));
 return {x,y,w:Math.max(1,Math.max(...p.map(p=>p.x))-x),h:Math.max(1,Math.max(...p.map(p=>p.y))-y)};
}
export function wallPieces(m,w){
 const l=m.levels.find(l=>l.id===w.level),h=l?.height??0,L=length(w.a,w.b);
 const cuts=openingsOf(m,w.id).filter(o=>o.offset-o.width/2>=-1e-8&&o.offset+o.width/2<=L+1e-8&&o.height+o.sill<=h+1e-8);
 const edge=[0,L,...cuts.flatMap(o=>[Math.max(0,o.offset-o.width/2),Math.min(L,o.offset+o.width/2)])].sort((a,b)=>a-b),out=[];
 for(let i=0;i<edge.length-1;i++){const a=edge[i],b=edge[i+1];if(b-a<.00001)continue;const os=cuts.filter(o=>Math.abs(o.offset-(a+b)/2)<o.width/2).sort((a,b)=>a.sill-b.sill);let z=0;for(const o of os){if(o.sill>z)out.push({a,b,z,h:o.sill-z});z=Math.max(z,o.sill+o.height);}if(h>z)out.push({a,b,z,h:h-z});}
 return out;
}
export function detectRooms(walls){
 if(walls.length>650)throw new Error('Room detection supports up to 650 walls per level; draw rooms manually above that size.');
 const key=p=>Math.round(p.x*1000)+','+Math.round(p.y*1000), nodes=new Map(), edges=new Map(),splits=walls.map(w=>[w.a,w.b]);
 walls.forEach((w,i)=>walls.slice(i+1).forEach((u,j)=>{const p=intersect(w.a,w.b,u.a,u.b);if(p){splits[i].push(p);splits[i+j+1].push(p);}}));
 const add=(a,b)=>{const A=key(a),B=key(b);if(A===B)return; nodes.set(A,a);nodes.set(B,b);if(!edges.has(A))edges.set(A,new Set());if(!edges.has(B))edges.set(B,new Set());edges.get(A).add(B);edges.get(B).add(A);};
 for(let i=0;i<walls.length;i++){const st=walls[i].a;splits[i].sort((a,b)=>length(st,a)-length(st,b));segments(splits[i],false).forEach(([a,b])=>add(a,b));}
 const outgoing=new Map([...edges].map(([A,set])=>{const a=nodes.get(A);return [A,[...set].sort((B,C)=>{const b=nodes.get(B),c=nodes.get(C);return Math.atan2(b.y-a.y,b.x-a.x)-Math.atan2(c.y-a.y,c.x-a.x)})]}));
 const seen=new Set(),result=[];
 for(const [A,neighbors] of outgoing)for(const B of neighbors){if(seen.has(A+'|'+B))continue;const path=[];let a=A,b=B,loop=false;
 for(let i=0;i<4000;i++){const k=a+'|'+b;if(seen.has(k)){loop=a===A&&b===B;break;}seen.add(k);path.push(nodes.get(a));const n=outgoing.get(b),next=n[(n.indexOf(a)+n.length-1)%n.length];a=b;b=next;}
 const signed=path.reduce((s,p,i)=>{const q=path[(i+1)%path.length];return s+p.x*q.y-p.y*q.x},0)/2;
 if(loop&&signed>.15&&new Set(path.map(key)).size===path.length)result.push(path);
 }
 return result;
}
export function doorZone(m,o){
 const w=m.walls.find(w=>w.id===o.wall);if(!w)return [];
 const L=length(w.a,w.b)||1,dx=(w.b.x-w.a.x)/L,dy=(w.b.y-w.a.y)/L;
 const p={x:w.a.x+dx*o.offset,y:w.a.y+dy*o.offset};
 return footprint({x:p.x,y:p.y,w:o.width+.12,d:2*(o.width+.12),angle:Math.atan2(dy,dx)*180/Math.PI});
}
export function furnitureIssue(m,o,all=m.furniture){
 const shape=footprint(o,.06),room=m.rooms.find(r=>r.level===o.level&&shape.every(p=>pointIn(p,r.polygon))&&!segments(shape).some(([a,b])=>segments(r.polygon).some(([c,d])=>intersect(a,b,c,d))));
 if(!room)return 'outside a room or too close to its edge';
 if(wallsOf(m,o.level).some(w=>overlaps(shape,wallPolygon(w))))return 'touches a wall';
 if(m.openings.filter(p=>p.kind==='door'&&wallsOf(m,o.level).some(w=>w.id===p.wall)).some(p=>overlaps(shape,doorZone(m,p))))return 'blocks a door clearance';
 if(all.some(p=>p.id!==o.id&&p.level===o.level&&overlaps(shape,footprint(p,.06))))return 'overlaps another item';
 if(m.stairs.some(p=>p.level===o.level&&overlaps(shape,footprint(p,.12))))return 'overlaps stairs';
 return null;
}
export function autoFurnish(m,level){
 const items=[],failed=[],rooms=m.rooms.filter(r=>r.level===level);const sets={Living:['sofa','diwan'],Bedroom:['bed','wardrobe'],Dining:['table','chair','chair'],Kitchen:['counter'],Study:['desk','chair'],Puja:['puja'],Bath:['bath']};
 for(const r of rooms)for(const sku of sets[r.type]??['desk']){
 const c=catalog.find(x=>x.sku===sku),xs=r.polygon.map(p=>p.x),ys=r.polygon.map(p=>p.y);const X=Math.min(...xs),Y=Math.min(...ys),W=Math.max(...xs)-X,H=Math.max(...ys)-Y;
 const dx=Math.max(.22,W/25),dy=Math.max(.22,H/25);let best=null,score=Infinity;
 for(let x=X+dx;x<X+W;x+=dx)for(let y=Y+dy;y<Y+H;y+=dy)for(const angle of [0,90]){
 const o={...c,id:'candidate',level,x,y,angle};if(furnitureIssue(m,o,[...m.furniture,...items]))continue;
 const center=Math.hypot(x-X-W/2,y-Y-H/2),s=(sku==='table'||sku==='chair')?center:Math.min(x-X,X+W-x,y-Y,Y+H-y)+.04*center;
 if(s<score){score=s;best=o;}
 }
 if(best)items.push({...best,id:uid()});else failed.push(r.name+': '+c.name);
 }
 return {items,failed};
}
const positive=v=>Number.isFinite(v)&&v>0&&v<=10000;
const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=10000&&Math.abs(p.y)<=10000;
const validPath=p=>Array.isArray(p)&&p.length<=1000&&p.every(validPoint);
export function requireModel(m){
 if(!m||m.schema!==1||typeof m.name!=='string'||m.name.length>100||!Number.isInteger(m.rev)||m.rev<1)throw new Error('Not a valid Bhaiva Studio project.');
 for(const k of ['levels','walls','openings','rooms','furniture','stairs','paths'])if(!Array.isArray(m[k])||m[k].length>1200)throw new Error('Invalid or oversized '+k+'.');
 if(!m.facade||!palettes[m.facade.style]||!['North','East','South','West'].includes(m.front)||!m.levels.length||m.levels.length>24)throw new Error('Missing design settings or levels.');
 for(const k of ['parapet','roof','porch','balcony'])if(!Number.isFinite(m.facade[k])||m.facade[k]<0||m.facade[k]>30)throw new Error('Invalid façade dimensions.');
 for(const k of ['levels','walls','openings','rooms','furniture','stairs'])if(m[k].some(x=>!x||typeof x.id!=='string')||new Set(m[k].map(x=>x.id)).size!==m[k].length)throw new Error('Invalid '+k+' IDs.');
 const lev=id=>m.levels.some(l=>l.id===id), color=c=>c==null||/^#[a-f\d]{6}$/i.test(c);
 if(m.levels.some(l=>!Number.isFinite(l.z)||Math.abs(l.z)>1000||!(l.height==null||positive(l.height))||!(l.slab==null||positive(l.slab))))throw new Error('Invalid level.');
 if(m.walls.some(w=>!lev(w.level)||!validPoint(w.a)||!validPoint(w.b)||!positive(w.thickness)||!color(w.color)))throw new Error('Invalid walls.');
 if(m.openings.some(o=>!m.walls.some(w=>w.id===o.wall)||!['door','window'].includes(o.kind)||!positive(o.width)||!positive(o.height)||!Number.isFinite(o.sill)||o.sill<0||!Number.isFinite(o.offset)))throw new Error('Invalid openings.');
 if(m.rooms.some(r=>!lev(r.level)||!validPath(r.polygon)||r.polygon.length<3||!color(r.color)))throw new Error('Invalid rooms.');
 if([...m.furniture,...m.stairs].some(o=>!lev(o.level)||!validPoint(o)||!positive(o.w)||!positive(o.d)||!positive(o.h)||!Number.isFinite(o.angle)||!color(o.color)))throw new Error('Invalid objects.');
 if(m.paths.some(p=>!p||typeof p.id!=='string'||!lev(p.level)||!validPoint(p)))throw new Error('Invalid walkthrough path.');
 if(!sheetReviewValid(m.sheetReview))throw new Error('Invalid sheet review data.');
 if(!validateChecks(m))throw new Error('Invalid dimension checks.');
 if(m.source?.dimensionLabels!==undefined&&(!Array.isArray(m.source.dimensionLabels)||m.source.dimensionLabels.length>200||m.source.dimensionLabels.some(x=>!x||typeof x.label!=='string'||x.label.length>75||!positive(x.value)||!validPoint(x))))throw new Error('Invalid source dimensions.');
 if(m.source&&(typeof m.source.name!=='string'||!Array.isArray(m.source.guides)||m.source.guides.length>5000||m.source.guides.some(g=>!g||!validPoint(g.a)||!validPoint(g.b))||m.source.image&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(m.source.image)))throw new Error('Invalid source image or guides.');
 return m;
}
export function diagnostics(m){
 const blocker=[],warning=[];if(!m.walls.length)blocker.push('Add walls to the plan.');
 if(!m.confirmation||!m.calibration?.verified)blocker.push('Confirm plan dimensions or calibrate the source.');
 if(m.calibration?.verified&&!m.calibration.second)warning.push('No second reference dimension recorded.');
 const active=m.levels.filter(l=>wallsOf(m,l.id).length||m.rooms.some(r=>r.level===l.id));
 if(active.some(l=>!positive(l.height)||!positive(l.slab)))blocker.push('Confirm wall height and slab thickness for every used level.');
 for(const w of m.walls){const L=length(w.a,w.b),l=m.levels.find(l=>l.id===w.level);if(L<.06)blocker.push('A wall is too short.');const attached=openingsOf(m,w.id);for(const o of attached){
 if(o.offset-o.width/2<-.0001||o.offset+o.width/2>L+.0001||!positive(l.height)||o.sill+o.height>l.height+.0001)blocker.push('An opening extends outside its wall.');
 if(attached.some(p=>p.id!==o.id&&Math.abs(p.offset-o.offset)<(p.width+o.width)/2&&o.sill<p.sill+p.height&&p.sill<o.sill+o.height))blocker.push('Openings overlap.');
 }}
 if(m.roomsStale&&m.rooms.length)blocker.push('Wall geometry changed. Re-detect or manually review the room outlines.');
 if(!m.rooms.length)warning.push('No rooms defined; floors, quantities and furnishings will be incomplete.');
 if(m.rooms.some(r=>area(r.polygon)<.01||segments(r.polygon).some(([a,b],i,es)=>es.some(([c,d],j)=>Math.abs(i-j)>1&&Math.abs(i-j)!==es.length-1&&intersect(a,b,c,d)))))blocker.push('A room is degenerate or self-intersecting.');
 if(m.openings.some(o=>o.kind==='door'&&o.swingConfirmed===false))warning.push('Some door swings are not confirmed; no swing direction is shown for those doors.');
 if(m.planBuild?.pending===true)blocker.push('Review the generated draft against its source before approval.');
 for(const check of checksFor(m))if(check.status!=='Within tolerance')blocker.push('Dimension check: '+check.label+' ('+check.status+').');
 for(const o of m.furniture){const issue=furnitureIssue(m,o);if(issue)blocker.push((o.name??'Furniture')+': '+issue+'.');}
 for(const s of m.stairs){const l=m.levels.find(l=>l.id===s.level),next=m.levels.filter(n=>n.z>l.z).sort((a,b)=>a.z-b.z)[0];if(next&&Math.abs(next.z-l.z-s.h)>.03)warning.push('A stair rise does not match the next level.');}
 return {blocker:[...new Set(blocker)],warning:[...new Set(warning)]};
}
export function quantities(m){
 const rows=[],floor=m.rooms.reduce((s,r)=>s+area(r.polygon),0);
 const faces=m.walls.reduce((s,w)=>s+Math.max(0,2*(length(w.a,w.b)*(m.levels.find(l=>l.id===w.level)?.height??0)-openingsOf(m,w.id).reduce((a,o)=>a+o.width*o.height,0))),0);
 const add=(key,name,unit,q,purchase=q)=>{const rate=m.rateCards?.[key]??{};rows.push({key,name,unit,quantity:meters(q),purchase:meters(purchase),rate:Number.isFinite(rate.value)?rate.value:null,currency:rate.currency??'',source:rate.source??'',date:rate.date??'',subtotal:Number.isFinite(rate.value)?Math.round(purchase*rate.value*100)/100:null});};
 add('floor','Room floor finish','m²',floor,floor*(1+(m.waste??0)/100));
 add('paint','Wall finish, both faces','m²',faces);
 for(const kind of ['door','window'])add(kind,kind==='door'?'Doors':'Windows','ea',m.openings.filter(o=>o.kind===kind).length);
 for(const sku of new Set(m.furniture.map(o=>o.sku))){const entries=m.furniture.filter(o=>o.sku===sku);add(sku,entries[0].name,'ea',entries.length);}
 if(m.stairs.length)add('stairs','Stair flights','ea',m.stairs.length);
 return rows;
}
export function pathCheck(m,path,eye=1.55){
 if(path.length<2)return 'Place at least two camera points in one floor.';
 const lev=path[0].level;
 if(path.some(p=>p.level!==lev))return 'A walkthrough must remain on one floor.';
 const rooms=m.rooms.filter(r=>r.level===lev),walls=wallsOf(m,lev);
 const doors=w=>openingsOf(m,w.id).filter(o=>o.kind==='door'&&o.sill<.04&&o.height>=eye+.1);
 for(const [a,b] of segments(path,false)){for(const w of walls){const hit=intersect(a,b,w.a,w.b);if(hit&&!doors(w).some(o=>Math.abs(o.offset-project(hit,w.a,w.b).offset)<=o.width/2-.12))return 'Camera path crosses a wall outside a clear door opening.';}
 const steps=Math.ceil(length(a,b)/.1);
 if(steps>2500)return 'Camera segment is too long.';
 for(let i=0;i<=steps;i++){const t=steps?i/steps:0,p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
 if(!rooms.some(r=>pointIn(p,r.polygon))&&!walls.some(w=>project(p,w.a,w.b).distance<.19&&doors(w).some(o=>Math.abs(o.offset-project(p,w.a,w.b).offset)<=o.width/2-.12)))return 'Camera path leaves the room footprint.';
 if(m.furniture.some(o=>o.level===lev&&pointIn(p,footprint(o,.12)))||m.stairs.some(o=>o.level===lev&&pointIn(p,footprint(o,.12))))return 'Camera path intersects furniture or stairs.';
 }}
 return null;
}
