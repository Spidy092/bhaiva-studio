import * as T from 'three';

export function softwareRenderer(){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 let scale=1,W=1,H=1,frame,zbuf,background,bgKey='',geometryScene=null,triangles=[],raf=null,alive=true;
 let win={w:0,h:0},rgb=new Uint8ClampedArray(4);
 const sun=new T.Vector3(.63,.84,.53).normalize();
 function resize(w,h){
 const limit=Math.min(1,1050/Math.max(w*scale,h*scale));
 W=Math.max(1,Math.round(w*scale*limit));H=Math.max(1,Math.round(h*scale*limit));
 win={w,h};canvas.width=W;canvas.height=H;frame=ctx.createImageData(W,H);zbuf=new Float32Array(W*H);background=new Uint8ClampedArray(W*H*4);bgKey='';
 }
 resize(1,1);
 function sceneTriangles(scene){
 scene.updateMatrixWorld(true);const arr=[];
 scene.traverse(o=>{
 if(!o.isMesh||!o.visible)return;
 const p=o.geometry.getAttribute('position'),ind=o.geometry.index,mat=Array.isArray(o.material)?o.material[0]:o.material;
 if(!p||!mat?.color)return;
 const vs=Array.from({length:p.count},(_,j)=>new T.Vector3().fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld));
 const count=ind?ind.count:p.count;
 for(let i=0;i<count;i+=3){
 const points=[0,1,2].map(j=>vs[ind?ind.getX(i+j):i+j]);
 const norm=new T.Vector3().subVectors(points[1],points[0]).cross(new T.Vector3().subVectors(points[2],points[0])).normalize();
 const lit=.71+Math.max(0,norm.dot(sun))*.23+Math.max(0,norm.y)*.06;
 const C=mat.color.clone().convertLinearToSRGB(),c=[C.r*255*lit,C.g*255*lit,C.b*255*lit];
 if(mat.transparent){c[0]=c[0]*.71+36;c[1]=c[1]*.71+40;c[2]=c[2]*.71+42;}
 arr.push({points,norm,c});
 }
 });
 return arr;
 }
 function fillBg(scene){
 const c=scene.background?.isColor?scene.background.clone().convertLinearToSRGB():new T.Color('#cedbd1').convertLinearToSRGB();
 const k=c.getHexString();if(k===bgKey)return;bgKey=k;
 for(let y=0;y<H;y++){
 const s=.98-.14*y/H;
 for(let x=0;x<W;x++){const i=(y*W+x)*4;background[i]=c.r*255*s;background[i+1]=c.g*255*s;background[i+2]=c.b*255*s;background[i+3]=255;}
 }
 }
 const mix=(a,b,t)=>a.clone().lerp(b,t);
 function clip(p,dist){
 const res=[];
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],da=dist(a),db=dist(b),ina=da>=0,inb=db>=0;if(ina)res.push(a);if(ina!==inb)res.push(mix(a,b,da/(da-db)));}
 return res;
 }
 function raster(a,b,c,tone){
 const edge=(a,b,x,y)=>(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
 const size=edge(a,b,c.x,c.y);if(Math.abs(size)<.00001)return;
 const l=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),r=Math.min(W-1,Math.ceil(Math.max(a.x,b.x,c.x))),t=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),d=Math.min(H-1,Math.ceil(Math.max(a.y,b.y,c.y)));
 if(l>r||t>d)return;
 let k=0;const data=frame.data;rgb[0]=tone[0];rgb[1]=tone[1];rgb[2]=tone[2];
 for(let y=t;y<=d;y++)for(let x=l;x<=r;x++){
 const u=edge(b,c,x+.5,y+.5)/size;if(u<0)continue;const v=edge(c,a,x+.5,y+.5)/size;if(v<0)continue;const w=1-u-v;if(w<0)continue;
 const z=a.z*u+b.z*v+c.z*w;k=y*W+x;if(z>=zbuf[k])continue;zbuf[k]=z;k*=4;data[k]=rgb[0];data[k+1]=rgb[1];data[k+2]=rgb[2];
 }
 }
 function render(scene,camera){
 if(geometryScene!==scene){geometryScene=scene;triangles=sceneTriangles(scene);}
 fillBg(scene);frame.data.set(background);zbuf.fill(Infinity);
 camera.updateMatrixWorld(true);const MVP=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 const at=()=>new T.Vector3().setFromMatrixPosition(camera.matrixWorld),eye=at(),planes=[v=>v.w+v.z,v=>v.w-v.z,v=>v.w+v.x,v=>v.w-v.x,v=>v.w+v.y,v=>v.w-v.y];
 const screen=v=>({x:(v.x/v.w+1)*W*.5,y:(1-v.y/v.w)*H*.5,z:v.z/v.w});
 for(const q of triangles){
 if(q.norm.dot(new T.Vector3().subVectors(eye,q.points[0]))<=0)continue;
 let p=q.points.map(v=>new T.Vector4(v.x,v.y,v.z,1).applyMatrix4(MVP));for(const plane of planes){p=clip(p,plane);if(p.length<3)break;}
 if(p.length<3)continue;
 const a=screen(p[0]);for(let i=1;i<p.length-1;i++)raster(a,screen(p[i]),screen(p[i+1]),q.c);
 }
 ctx.putImageData(frame,0,0);
 }
 return {software:true,domElement:canvas,setPixelRatio(v){scale=Math.min(1,v);},setSize:resize,render,
 dispose(){alive=false;if(raf)cancelAnimationFrame(raf);triangles=[];geometryScene=null;},forceContextLoss(){},
 setAnimationLoop(fn){if(raf)cancelAnimationFrame(raf);raf=null;if(fn){const tick=()=>{if(!alive)return;fn();raf=requestAnimationFrame(tick)};raf=requestAnimationFrame(tick);}},
 shadowMap:{enabled:false},getSize(){return win},context:ctx};
}
export function softwareOrbit(renderer,camera,target,draw,span){
 const el=renderer.domElement,pointers=new Map();let base=null;
 function coordinates(){const o=camera.position.clone().sub(target);return new T.Spherical().setFromVector3(o);}
 function shift(dx,dy){const ss=coordinates();camera.updateMatrixWorld();const right=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),up=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1);target.addScaledVector(right,-dx*ss.radius*.0015).addScaledVector(up,dy*ss.radius*.0015);camera.position.setFromSpherical(ss).add(target);camera.lookAt(target);draw();}
 function orbit(dx,dy){const s=coordinates();s.theta-=dx*.009;s.phi=Math.max(.09,Math.min(Math.PI*.49,s.phi-dy*.009));camera.position.setFromSpherical(s).add(target);camera.lookAt(target);draw();}
 const zoom=v=>{const s=coordinates();s.radius=Math.min(span*9,Math.max(.35,s.radius*v));camera.position.setFromSpherical(s).add(target);camera.lookAt(target);draw();};
 const down=e=>{el.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const p=[...pointers.values()];base=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);}};
 const move=e=>{const p=pointers.get(e.pointerId);if(!p)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===2){const [a,b]=pointers.values(),d=Math.hypot(a.x-b.x,a.y-b.y);if(base>0&&d>0)zoom(base/d);base=d;return;}
 (e.buttons===2||e.shiftKey?shift:orbit)(e.clientX-p.x,e.clientY-p.y);};
 const up=e=>{pointers.delete(e.pointerId);base=null;},wheel=e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.0015));},menu=e=>e.preventDefault();
 const keys=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-'].includes(e.key))return;e.preventDefault();if(e.key==='+')zoom(.83);else if(e.key==='-')zoom(1.2);else orbit(e.key==='ArrowLeft'?-15:e.key==='ArrowRight'?15:0,e.key==='ArrowUp'?-15:e.key==='ArrowDown'?15:0);};
 el.tabIndex=0;el.setAttribute('aria-label','3D preview; use arrow keys to orbit and plus or minus to zoom');
 const bag={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up,wheel,contextmenu:menu,keydown:keys};for(const [k,f] of Object.entries(bag))el.addEventListener(k,f,{passive:false});
 return {target,update(){camera.lookAt(target);draw();},dispose(){for(const [k,f] of Object.entries(bag))el.removeEventListener(k,f);}};
}
export async function softwarePanorama(renderer,scene,origin,span){
 const size=360;
 renderer.setSize(size,size);const cam=new T.PerspectiveCamera(90,1,.03,span*40);cam.position.copy(origin);
 const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map(p=>new T.Vector3(...p));
 const views=dirs.map((forward,i)=>{
 cam.up.set(0,1,0);if(i===2||i===3)cam.up.set(0,0,i===2?-1:1);
 cam.lookAt(origin.clone().add(forward));renderer.render(scene,cam);
 return {forward,right:new T.Vector3().setFromMatrixColumn(cam.matrixWorld,0),up:new T.Vector3().setFromMatrixColumn(cam.matrixWorld,1),image:renderer.context.getImageData(0,0,size,size).data};
 });
 const out=document.createElement('canvas');out.width=1200;out.height=600;
 const cc=out.getContext('2d'),img=cc.createImageData(out.width,out.height),d=new T.Vector3();
 for(let y=0;y<out.height;y++){
 const lat=(.5-(y+.5)/out.height)*Math.PI;
 for(let x=0;x<out.width;x++){
 const lon=((x+.5)/out.width-.5)*Math.PI*2;d.set(Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon));
 const abs=[Math.abs(d.x),Math.abs(d.y),Math.abs(d.z)];const a=abs.indexOf(Math.max(...abs)),face=views[a*2+(d.getComponent(a)<0?1:0)];
 const z=d.dot(face.forward),u=d.dot(face.right)/z,v=d.dot(face.up)/z;
 const sx=Math.min(size-1,Math.max(0,Math.floor((u+1)*.5*size))),sy=Math.min(size-1,Math.max(0,Math.floor((1-v)*.5*size)));
 const i=(sy*size+sx)*4,j=(y*out.width+x)*4;img.data[j]=face.image[i];img.data[j+1]=face.image[i+1];img.data[j+2]=face.image[i+2];img.data[j+3]=255;
 }}
 cc.putImageData(img,0,0);return new Promise(ok=>out.toBlob(ok,'image/png'));
}
