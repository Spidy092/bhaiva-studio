// Review-only geometry. Nothing here assigns a type or modifies the model.
const d=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const add=(a,u,t)=>({x:a.x+u.x*t,y:a.y+u.y*t});
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
export function suggestPdfWalls(guides,pageWidth,verifiedScale=false){
 if(!Number.isFinite(pageWidth)||pageWidth<=0||guides.length>600)return [];
 const line=guides.map((g,i)=>({...g,i,len:d(g.a,g.b)})).filter(g=>g.len>pageWidth*.016);
 const candidates=[];
 for(let i=0;i<line.length;i++){
  const p=line[i],u={x:(p.b.x-p.a.x)/p.len,y:(p.b.y-p.a.y)/p.len},n={x:-u.y,y:u.x};
  for(const q of line.slice(i+1)){
   const [a,b]=[q.a,q.b].map(x=>sub(x,p.a)),side=[dot(a,n),dot(b,n)],axis=[dot(a,u),dot(b,u)].sort((a,b)=>a-b);
   const thickness=Math.abs((side[0]+side[1])/2);
   if(side[0]*side[1]<=0||thickness<(verifiedScale ? .045 :pageWidth*.0013)||thickness>(verifiedScale ? .55 :pageWidth*.010)||Math.abs(side[0]-side[1])>Math.max(pageWidth*.00022, q.len*.008))continue;
   const left=Math.max(0,axis[0]),right=Math.min(p.len,axis[1]), overlap=right-left;
   if(overlap<Math.max(pageWidth*.016,.85*Math.max(p.len,q.len))||Math.max(Math.abs(axis[0]),Math.abs(axis[1]-p.len))>Math.max(thickness*1.25,pageWidth*.0018))continue;
   const half=(side[0]+side[1])/4;
   candidates.push({a:add(add(p.a,u,left),n,half),b:add(add(p.a,u,right),n,half),thickness,source:[p.sourceIndex??p.i,q.sourceIndex??q.i],faces:[p,q],overlap});
  }
 }
 const uses=new Map();
 for(const p of candidates)for(const i of p.source)uses.set(i,(uses.get(i)??0)+1);
 return candidates.filter(p=>p.source.every(i=>uses.get(i)===1)).sort((a,b)=>b.overlap-a.overlap).slice(0,18);
}
export function suggestDoorSpan(a,b,walls,tolerance=.06){
 if(!Number.isFinite(tolerance)||tolerance<.005||tolerance>.25||d(a,b)<.35||d(a,b)>3)return null;
 const hosts=[];
 for(const w of walls){
  const L=d(w.a,w.b);if(L<.15)continue;
  const u={x:(w.b.x-w.a.x)/L,y:(w.b.y-w.a.y)/L},n={x:-u.y,y:u.x};
  const p=[a,b].map(x=>{const v=sub(x,w.a);return {axis:dot(v,u),side:dot(v,n)};});
  const width=Math.abs(p[0].axis-p[1].axis);
  if(p.some(x=>x.axis<0||x.axis>L||Math.abs(x.side)>w.thickness/2+tolerance)||Math.abs(p[0].side-p[1].side)>tolerance||width<.35||width>3)continue;
  hosts.push({wall:w,offset:(p[0].axis+p[1].axis)/2,width});
 }
 return hosts.length===1?hosts[0]:null;
}
