import {detectRooms, length, meters, uid, area} from './model.js';
import {wallFacePairs} from './wall-pairs.js';

const n=(x,min,max,label)=>{if(!Number.isFinite(x)||x<min||x>max)throw new Error(label+' must be between '+min+' and '+max+'.');return x};
const rounded=x=>Number(x.toFixed(6));
const layerGuides=(source,ids)=>source.guides.map((g,i)=>({...g,index:i})).filter(g=>ids.includes(g.layer));
export function diagnoseBuild(m,level,conf){
 const source=m.source;
 if(m.planBuild?.pending)throw new Error('Finish source review on the earlier generated level first.');
 if(!source||source.type!=='dxf')throw new Error('Layer-based drafting requires a supported ASCII DXF. For other sources, use calibrated tracing.');
 if(source.level&&source.level!==level)throw new Error('Select the level that owns this DXF source.');
 if(!m.confirmation||!m.calibration?.verified)throw new Error('Confirm the source scale before building.');
 const l=m.levels.find(l=>l.id===level);
 if(!l||!Number.isFinite(l.height)||!Number.isFinite(l.slab)||l.height<=0||l.slab<=0)throw new Error('Record the level height and slab depth first.');
 if(m.walls.some(w=>w.level===level)||m.rooms.some(w=>w.level===level)||m.furniture.some(w=>w.level===level)||m.stairs.some(w=>w.level===level))throw new Error('Draft generation only runs on an empty level to avoid replacing model geometry.');
 const roles=[conf.wallLayer,conf.doorLayer,conf.windowLayer].filter(Boolean);
 if(!conf.wallLayer||new Set(roles).size!==roles.length||roles.some(k=>!source.guides.some(g=>g.layer===k)))throw new Error('Choose distinct, existing layers. A wall layer is required.');
 const wallGuides=layerGuides(source,[conf.wallLayer]);
 if(wallGuides.length>550)throw new Error('The selected wall layer has more than 550 guides. Crop it or split it into smaller DXF files.');
 const noted=[];let geometry=[];
 if(conf.mode==='faces'){
 const results=wallFacePairs(wallGuides,conf.pair);
 geometry=results.accepted.map(p=>({...p,indexes:p.sourcePair.map(i=>wallGuides[i].index)}));
 if(results.ambiguous)noted.push({count:results.ambiguous,text:'Wall face segments have ambiguous pairings'});
 if(results.unmatched)noted.push({count:results.unmatched,text:'Wall face segments have no matching counterpart'});
 }else if(conf.mode==='centers'){
 const thickness=n(conf.thickness,.02,3,'Wall thickness'),seen=new Set();
 for(const g of wallGuides){
 if(length(g.a,g.b)<.06){noted.push({count:1,text:'Wall centerline shorter than 60 mm',index:g.index});continue;}
 const key=[g.a,g.b].map(p=>rounded(p.x)+','+rounded(p.y)).sort().join('/');
 if(seen.has(key)){noted.push({count:1,text:'Duplicate wall centerline skipped',index:g.index});continue;}
 seen.add(key);geometry.push({...g,thickness,indexes:[g.index]});
 }
 }else throw new Error('Choose the geometry convention of the wall layer.');
 if(!geometry.length)throw new Error('No wall candidates from this mapping. Check scale, layers and line convention.');
 const walls=geometry.map(p=>({id:uid(),level,a:p.a,b:p.b,thickness:p.thickness,color:null,provenance:{source:source.hash,layer:conf.wallLayer,guideIndexes:p.indexes,method:conf.mode==='faces'?'paired CAD wall faces':'declared CAD centerlines'}}));
 const openings=[];
 const getHost=(g,wall,tol)=>{
 const L=length(wall.a,wall.b),ux=(wall.b.x-wall.a.x)/L,uy=(wall.b.y-wall.a.y)/L;
 const p=[g.a,g.b].map(a=>{const x=a.x-wall.a.x,y=a.y-wall.a.y;return {axis:x*ux+y*uy,across:-x*uy+y*ux};});
 if(p.some(a=>Math.abs(a.across)>tol||a.axis<-.000001||a.axis>L+.000001))return null;
 const width=Math.abs(p[0].axis-p[1].axis);if(width<.12||width>12||Math.abs(p[0].across-p[1].across)>width*.022+0.001)return null;
 return {wall,offset:(p[0].axis+p[1].axis)/2,width};
 };
 if(conf.doorLayer||conf.windowLayer){
 const tol=n(conf.hostTolerance,.001,.25,'Opening association tolerance');
 for(const [kind,key,height,sill] of [['door',conf.doorLayer,conf.doorH,0],['window',conf.windowLayer,conf.windowH,conf.windowSill]]){
 if(!key)continue;
 n(height,.05,l.height,kind+' height');n(sill,0,l.height,kind+' sill');
 if(height+sill>l.height+.000001)throw new Error(kind+' height and sill exceed the level wall height.');
 const guides=layerGuides(source,[key]);if(guides.length>350)throw new Error('Opening layer is too large; isolate the opening spans.');
 for(const g of guides){
 const hosts=walls.map(w=>getHost(g,w,tol)).filter(Boolean);
 if(hosts.length!==1){noted.push({count:1,index:g.index,text:hosts.length?'Opening span matches multiple walls':'Opening span has no supported host'});continue;}
 const {wall,offset,width}=hosts[0];
 const item={id:uid(),wall:wall.id,kind,offset:rounded(offset),width:rounded(width),height,sill,swing:'in',swingConfirmed:kind!=='door',provenance:{source:source.hash,layer:key,guideIndexes:[g.index],method:'declared CAD opening spans'}};
 openings.push(item);
 }
 }
 }
 // Mark every overlapping proposed opening, rather than silently choosing the first one.
 const collided=new Set();
 openings.forEach((a,i)=>{
 for(const b of openings.slice(i+1))if(a.wall===b.wall&&Math.abs(a.offset-b.offset)<(a.width+b.width)/2-1e-7&&a.sill<b.sill+b.height-1e-7&&b.sill<a.sill+a.height-1e-7){collided.add(a.id);collided.add(b.id);}
 });
 for(const o of openings.filter(o=>collided.has(o.id)))noted.push({count:1,index:o.provenance.guideIndexes[0],text:'Overlapping opening candidate withheld'});
 const rooms=detectRooms(walls).map((polygon,i)=>({id:uid(),name:'Room '+(i+1),type:'Other',level,polygon,color:null}));
 if(!rooms.length)noted.push({count:1,text:'No enclosed room detected; review junctions or trace rooms manually'});
 return {walls,openings:openings.filter(o=>!collided.has(o.id)),rooms,noted,level,fromSource:source.hash??null,area:meters(rooms.reduce((s,r)=>s+area(r.polygon),0))};
}
