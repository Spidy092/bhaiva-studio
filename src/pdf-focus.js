export function selectionRect(a,b,source){
 const x=Math.max(source.x,Math.min(a.x,b.x)),y=Math.max(source.y,Math.min(a.y,b.y));
 const x2=Math.min(source.x+source.width,Math.max(a.x,b.x)),y2=Math.min(source.y+source.height,Math.max(a.y,b.y));
 if(![x,y,x2,y2].every(Number.isFinite)||x2-x<source.width*.005||y2-y<source.height*.005)return null;
 return {x,y,width:x2-x,height:y2-y};
}
export function clipToSelection(a,b,r){
 let u=0,v=1;const dx=b.x-a.x,dy=b.y-a.y;
 for(const [p,q] of [[-dx,a.x-r.x],[dx,r.x+r.width-a.x],[-dy,a.y-r.y],[dy,r.y+r.height-a.y]]){
  if(!p){if(q<0)return null;continue;}
  const t=q/p;if(p<0)u=Math.max(u,t);else v=Math.min(v,t);
  if(u>=v)return null;
 }
 return {a:{x:a.x+u*dx,y:a.y+u*dy},b:{x:a.x+v*dx,y:a.y+v*dy}};
}

export function focusedGuides(guides,region){
 return region?guides.flatMap((g,i)=>{const segment=clipToSelection(g.a,g.b,region);return segment?[{...g,...segment,sourceIndex:i}]:[];}):guides;
}
export function normalizeRegion(region,source){
 return {x:(region.x-source.x)/source.width,y:(region.y-source.y)/source.height,width:region.width/source.width,height:region.height/source.height};
}
export function denormalizeRegion(region,source){
 return {x:source.x+region.x*source.width,y:source.y+region.y*source.height,width:region.width*source.width,height:region.height*source.height};
}
