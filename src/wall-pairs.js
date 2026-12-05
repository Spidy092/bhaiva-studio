// Deliberately conservative pairing for CAD faces of the same wall on a user-selected layer.
// It emits a suggestion only if both lines have exactly one admissible counterpart.
const P=Math.PI/180;
const size=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const difference=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const round=n=>Number(n.toFixed(5));
export function wallFacePairs(guides,strategy){
 const {minWidth,maxWidth,endTolerance,angleTolerance}=strategy;
 if(![minWidth,maxWidth,endTolerance,angleTolerance].every(Number.isFinite)||minWidth<.025||maxWidth<minWidth||maxWidth>2||endTolerance<.001||endTolerance>.5||angleTolerance<.01||angleTolerance>3)throw new Error('Pairing limits are invalid.');
 if(guides.length>550)throw new Error('Pick a more specific wall-face layer (550 segments maximum).');
 const lists=guides.map(()=>[]),pairMap=new Map();
 for(let i=0;i<guides.length;i++){
 const p=guides[i],L=size(p.a,p.b);if(L<.12)continue;
 const u={x:(p.b.x-p.a.x)/L,y:(p.b.y-p.a.y)/L},n={x:-u.y,y:u.x};
 for(let j=i+1;j<guides.length;j++){
 const q=guides[j];if(p.layer!==q.layer)continue;const R=size(q.a,q.b);
 if(R<.12||Math.abs(L-R)>2*endTolerance)continue;
 const x=difference(q.a,p.a),y=difference(q.b,p.a),ax=dot(x,u),ay=dot(y,u),aN=dot(x,n),bN=dot(y,n);
 if(Math.min(Math.abs(ax),Math.abs(ay))>endTolerance||Math.min(Math.abs(ax-L),Math.abs(ay-L))>endTolerance)continue;
 if(Math.abs(bN-aN)>Math.sin(angleTolerance*P)*R)continue;
 const thick=(aN+bN)/2;if(Math.sign(aN)!==Math.sign(bN)||Math.abs(thick)<minWidth-1e-8||Math.abs(thick)>maxWidth+1e-8)continue;
 if(Math.abs(Math.min(ax,ay)-0)>endTolerance||Math.abs(Math.max(ax,ay)-L)>endTolerance)continue;
 const [c,d]=ax<=ay?[q.a,q.b]:[q.b,q.a];
 const midpoint=(p,q)=>({x:round((p.x+q.x)/2),y:round((p.y+q.y)/2)});
 const item={a:midpoint(p.a,c),b:midpoint(p.b,d),thickness:round(Math.abs(thick)),layer:p.layer,sourcePair:[i,j]};
 lists[i].push(j);lists[j].push(i);pairMap.set(i+'|'+j,item);
 }}
 const accepted=[];
 for(const [i,choices] of lists.entries())if(choices.length===1&&choices[0]>i&&lists[choices[0]].length===1)accepted.push(pairMap.get(i+'|'+choices[0]));
 const used=new Set(accepted.flatMap(x=>x.sourcePair));
 return {accepted,ambiguous:lists.filter((x,i)=>x.length>0&&!used.has(i)).length,unmatched:lists.filter(x=>!x.length).length};
}
