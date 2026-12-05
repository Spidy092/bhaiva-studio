// DXF header units are defaults for inserts. Prefer reviewable, explicit dimensions
// when enough independently located spans agree. Never apply the suggestion silently.
export function feetInches(value) {
 if(typeof value!=='string')return null;
 const text=value.trim().replace(/^\\A[0-9];/,'').replace(/\\S(\d+)[/#^](\d+);/g,' $1/$2').replace(/[′’]/g,"'").replace(/[″“”]/g,'"');
 const m=/^(\d+)\s*'\s*-?\s*(?:(\d+)?(?:\s*(\d+)\/(\d+))?\s*")?$/.exec(text);
 if(!m||m[4]==='0')return null;
 const inches=+(m[2]||0)+(m[3]?+m[3]/+m[4]:0);
 return inches<12?+m[1]*12+inches:null;
}
export function dimensionScale(doc,headerFactor=null){
 const rows=[],seen=new Set();
 for(const e of doc.entities??[]){
  if(e.type!=='DIMENSION'||e.inPaperSpace||![0,1].includes((e.dimensionType??7)&7))continue;
  const a=e.linearOrAngularPoint1,b=e.linearOrAngularPoint2,angle=((e.dimensionType&7)===1?Math.atan2((b?.y??0)-(a?.y??0),(b?.x??0)-(a?.x??0)):(e.angle??0)*Math.PI/180);
  if(!a||!b||![a.x,a.y,b.x,b.y,angle].every(Number.isFinite))continue;
  const key=[a,b].map(p=>p.x.toFixed(3)+','+p.y.toFixed(3)).sort().join(':');
  if(seen.has(key))continue;
  const rendered=(doc.blocks?.[e.block]?.entities??[]).filter(x=>['TEXT','MTEXT'].includes(x.type)).map(x=>x.text);
  const labels=typeof e.text==='string'&&e.text.trim()&&e.text.trim()!=='<>'?[e.text]:rendered;
  const matches=labels.map(t=>[t,feetInches(t)]).filter(([,v])=>v!==null);
  const units=Math.abs((b.x-a.x)*Math.cos(angle)+(b.y-a.y)*Math.sin(angle));
  if(matches.length!==1||units<=0||matches[0][1]<=0)continue;
  if(Number.isFinite(e.actualMeasurement)&&Math.abs(units-e.actualMeasurement)>Math.max(.001,units*.001))continue;
  seen.add(key);
  rows.push({units,inch:matches[0][1],label:matches[0][0].replace(/^\\A[0-9];/,''),axis:(angle%Math.PI+Math.PI)%Math.PI,factor:matches[0][1]*.0254/units});
 }
 if(rows.length<4)return null;
 const factors=rows.map(r=>r.factor).sort((a,b)=>a-b),mid=factors[Math.floor(factors.length/2)];
 const expected=[.0254,.3048,.001,.01,1].find(f=>Math.abs(f-mid)/f<.002);
 if(!expected||rows.some(r=>Math.abs(r.factor-expected)/expected>.01))return null;
 if(new Set(rows.map(r=>r.inch.toFixed(2))).size<3||!rows.some(a=>rows.some(b=>Math.abs(Math.sin(a.axis-b.axis))>.5)))return null;
 if(headerFactor&&Math.abs(headerFactor-expected)/expected<.002)return null;
 const sample=[...rows].sort((a,b)=>b.inch-a.inch).filter((r,i,all)=>!all.slice(0,i).some(x=>x.inch===r.inch)).slice(0,3);
 return {metresPerUnit:expected,count:rows.length,examples:sample.map(({units,label,inch})=>({units:Number(units.toFixed(4)),label,metres:Number((inch*.0254).toFixed(4))}))};
}
