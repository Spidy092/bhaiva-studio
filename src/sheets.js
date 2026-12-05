const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=10000&&Math.abs(p.y)<=10000;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const rounded=(n)=>Number(n.toFixed(6));
export function alignSheets(prior,revised){
 if(prior?.length<2||revised?.length<2||![prior[0],prior[1],revised[0],revised[1]].every(point))return null;
 const [a,b]=prior,[c,d]=revised,L=dist(a,b),R=dist(c,d);
 if(L<1e-5||R<1e-5)return null;
 const f=L/R,theta=Math.atan2(b.y-a.y,b.x-a.x)-Math.atan2(d.y-c.y,d.x-c.x),k=f*Math.cos(theta),j=f*Math.sin(theta);
 return {a:k,b:j,c:-j,d:k,e:a.x-k*c.x+j*c.y,f:a.y-j*c.x-k*c.y,scale:f,rotation:theta*180/Math.PI};
}
export const warp=(p,t)=>({x:p.x*t.a+p.y*t.c+t.e,y:p.x*t.b+p.y*t.d+t.f});
function offReference(p,a,b){
 const L=dist(a,b);return L?Math.abs((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))/L:0;
}
export function evaluateAlignment(job){
 if(!job?.prior?.source||!job?.revised?.source)return {state:'Missing sheets',transform:null};
 const A=job.prior.anchors??[],B=job.revised.anchors??[];
 const transform=alignSheets(A,B);
 if(!transform)return {state:'Pick two corresponding points on each sheet',transform:null};
 if(!point(A[2])||!point(B[2]))return {state:'Aligned, third point not checked',transform};
 if(offReference(A[2],A[0],A[1])<dist(A[0],A[1])*.035||offReference(B[2],B[0],B[1])<dist(B[0],B[1])*.035)return {state:'Pick an independent point away from the reference line',transform};
 const error=dist(warp(B[2],transform),A[2]),base=dist(A[0],A[1]);
 const enough=Number.isFinite(job.referenceMetres)&&job.referenceMetres>0&&Number.isFinite(job.toleranceMm)&&job.toleranceMm>=0;
 if(!enough)return {state:'Enter a written reference length and tolerance',transform,relative:rounded(error/base)};
 const errorMm=rounded(error/base*job.referenceMetres*1000);
 return {state:errorMm<=job.toleranceMm+1e-7?'Third point within tolerance':'Third point out of tolerance',transform,errorMm,relative:rounded(error/base),passed:errorMm<=job.toleranceMm+1e-7};
}
export function sheetBounds(source,transform){
 if(!source)return {x:0,y:0,w:10,h:7};
 let pts=source.image?[{x:source.x,y:source.y},{x:source.x+source.width,y:source.y},{x:source.x,y:source.y+source.height},{x:source.x+source.width,y:source.y+source.height}]:source.guides.flatMap(g=>[g.a,g.b]);
 if(transform)pts=pts.map(p=>warp(p,transform));
 if(!pts.length)return {x:0,y:0,w:10,h:7};
 const x=Math.min(...pts.map(p=>p.x)),y=Math.min(...pts.map(p=>p.y));
 return {x,y,w:Math.max(.05,Math.max(...pts.map(p=>p.x))-x),h:Math.max(.05,Math.max(...pts.map(p=>p.y))-y)};
}
export function sheetReviewValid(job){
 if(job===undefined||job===null)return true;
 if(!job||typeof job!=='object')return false;
 for(const key of ['prior','revised']){
 const row=job[key];if(!row)continue;
 if(!row.source||!Array.isArray(row.anchors)||row.anchors.length>3||!row.anchors.every(point))return false;
 const s=row.source;
 if(typeof s.name!=='string'||s.name.length>170||!Array.isArray(s.guides)||s.guides.length>5000||s.guides.some(g=>!point(g?.a)||!point(g?.b)))return false;
 if(s.hash&&(!/^[a-f0-9]{64}$/.test(s.hash)))return false;
 if(s.page!==undefined&&(!Number.isSafeInteger(s.page)||s.page<1||s.page>10000))return false;
 if(s.image&&(!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s.image)||s.image.length>4000000||!point(s)||!Number.isFinite(s.width)||!Number.isFinite(s.height)||s.width<=0||s.height<=0||s.width>10000||s.height>10000))return false;
 }
 return (job.referenceMetres==null||Number.isFinite(job.referenceMetres)&&job.referenceMetres>0&&job.referenceMetres<=10000)&&
 (job.toleranceMm==null||Number.isFinite(job.toleranceMm)&&job.toleranceMm>=0&&job.toleranceMm<=1000);
}
export function sheetSynthetic(){
 // Synthetic inputs differ in origin, scale and one opening; the third point is invariant.
 const poly=(a,b,shift=0)=>[[{x:a,y:b},{x:a+6,y:b}],[{x:a+6,y:b},{x:a+6,y:b+4}],[{x:a+6,y:b+4},{x:a,y:b+4}],[{x:a,y:b+4},{x:a,y:b}],[{x:a+2+shift,y:b+2},{x:a+4+shift,y:b+2}]].map(([a,b])=>({a,b,layer:'Synthetic outline'}));
 const prior={source:{name:'Synthetic original sheet',guides:poly(0,0)},anchors:[{x:0,y:0},{x:6,y:0},{x:0,y:4}]};
 const m=p=>({x:3+p.x*.7,y:2+p.y*.7});
 const revised={source:{name:'Synthetic revised sheet',guides:poly(0,0,.4).map(g=>({...g,a:m(g.a),b:m(g.b)}))},anchors:prior.anchors.map(m)};
 return {prior,revised,referenceMetres:6,toleranceMm:5};
}
