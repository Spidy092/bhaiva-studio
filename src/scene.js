import * as T from 'three';
import {softwareRenderer,softwareOrbit,softwarePanorama} from './software3d.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {bounds,length,wallPieces,palettes,openingsOf,maxHeight,pathCheck} from './model.js';

const makeMat=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.77,...options});
const mesh=(g,m,name)=>{const o=new T.Mesh(g,m);o.name=name;o.castShadow=true;o.receiveShadow=true;return o};
const box=(w,h,d,m,x,y,z,name)=>{const o=mesh(new T.BoxGeometry(w,h,d),m,name);o.position.set(x,y,z);return o;};
function floorGeometry(p,h){
 const shape=new T.Shape(p.map(v=>new T.Vector2(v.x,-v.y)));const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);return g;
}
export function makeModel(m,{cut=false,level=null,elevation=false,openDoors=false}={}){
 const root=new T.Group();root.name=m.name;const p=palettes[m.facade.style]??palettes.Linen;
 const mm=new Map();const mat=(c,k=0)=>{const key=c+':'+k;if(!mm.has(key))mm.set(key,makeMat(c,k?{transparent:true,opacity:.46,depthWrite:false}:{}));return mm.get(key)};
 const ls=new Map(m.levels.map(l=>[l.id,l]));
 const active=id=>!level||id===level;
 const cutHeight=1.4;
 for(const r of m.rooms.filter(r=>active(r.level))){
 const z=ls.get(r.level)?.z??0;const slab=ls.get(r.level)?.slab;
 if(slab&&r.polygon.length>=3){const o=mesh(floorGeometry(r.polygon,slab),mat(r.color||p.floor),'Slab '+r.name);o.position.y=z-slab;root.add(o);}
 }
 for(const w of m.walls.filter(w=>active(w.level))){
 const l=ls.get(w.level),L=length(w.a,w.b);if(L<.001||!l)continue;
 const dx=(w.b.x-w.a.x)/L,dz=(w.b.y-w.a.y)/L;
 function at(a,b,z,h,d,color,name){
 if(h<=.0001)return;
 const o=box(b-a,h,d,color,w.a.x+dx*(a+b)/2,l.z+z+h/2,w.a.y+dz*(a+b)/2,name);o.rotation.y=-Math.atan2(dz,dx);root.add(o);
 }
 const parts=wallPieces(m,w);
 for(const s of parts){
 const h=cut?Math.min(s.h,cutHeight-s.z):s.h;if(h<=0)continue;
 at(s.a,s.b,s.z,h,w.thickness,mat(w.color||p.wall),'Wall '+w.id.slice(0,6));
 }
 if(!l.height&&!elevation)at(0,L,0,.045,w.thickness,mat('#b9a394'),'Unconfirmed wall height');
 for(const o of openingsOf(m,w.id)){
 if(o.offset-o.width/2<0||o.offset+o.width/2>L+.001||o.height+o.sill>(l.height??0)+.001)continue;
 const a=o.offset-o.width/2,b=o.offset+o.width/2;
 const h=cut?Math.min(o.height,cutHeight-o.sill):o.height;if(h<.02)continue;
 const f=Math.min(.055,o.width*.1,h*.2),c=mat(p.trim);
 at(a,a+f,o.sill,h,w.thickness,c,'Opening jamb');
 at(b-f,b,o.sill,h,w.thickness,c,'Opening jamb');
 if(!cut||o.height<=h+.01)at(a,b,o.sill+h-f,f,w.thickness,c,'Opening head');
 if(o.kind==='window'){at(a,b,o.sill,f,w.thickness+.045,c,'Sill');at(a+f,b-f,o.sill+f,Math.max(0,h-f*2),.025,mat('#8cc7cf',1),'Window glazing');}
 else if(!openDoors&&!cut)at(a+f,b-f,o.sill+.015,h-f-.015,.052,mat(p.accent),'Door leaf');
 }
 }
 if(!elevation)for(const f of m.furniture.filter(o=>active(o.level))){
 const z=ls.get(f.level)?.z??0;const g=new T.Group();g.name=f.name;g.position.set(f.x,z,f.y);g.rotation.y=-f.angle*Math.PI/180;const c=mat(f.color??p.accent),d=mat('#4b4036'),fabric=mat('#e7dfd1');
 const add=(w,h,dep,x,y,Z,color=c)=>g.add(box(w,h,dep,color,x,y,Z,f.name));
 if(f.sku==='sofa'||f.sku==='diwan'){
 add(f.w,f.h*.44,f.d,0,f.h*.32,0);add(f.w,f.h*.63,f.d*.22,0,f.h*.68,-f.d*.39);for(const s of [-1,1])add(f.w*.09,f.h*.57,f.d*.92,s*f.w*.452,f.h*.52,0);
 for(let i=0;i<3;i++)add(f.w*.255,.1,f.d*.68,(i-1)*f.w*.262,f.h*.58,f.d*.035);
 }else if(f.sku==='bed'){
 add(f.w,f.h*.52,f.d,0,f.h*.28,0);add(f.w*.96,f.h*.27,f.d*.96,0,f.h*.67,0,fabric);add(f.w,f.h,f.d*.055,0,f.h*.5,-f.d*.475);
 for(const x of [-.24,.24])add(f.w*.39,.09,f.d*.21,x*f.w,f.h*.89,-f.d*.27,mat('#fffaf3'));
 }else if(['table','desk','chair'].includes(f.sku)){
 const h=f.sku==='chair'?f.h*.52:f.h;
 add(f.w,h*.13,f.d,0,h*.94,0);
 for(const x of [-.4,.4])for(const q of [-.4,.4])add(f.w*.075,h*.83,f.d*.11,x*f.w,h*.42,q*f.d,d);
 if(f.sku==='chair')add(f.w*.9,f.h-h,f.d*.15,0,(f.h+h)/2,-f.d*.42);
 }else{
 add(f.w,f.h,f.d,0,f.h/2,0);add(f.w*1.025,.032,f.d*1.035,0,f.h+.016,0,mat('#e2dad0'));
 for(const x of [-.025,.025])add(.013,Math.min(.11,f.h*.13),.03,x,f.h*.56,f.d*.51,d);
 }
 root.add(g);
 }
 if(!elevation)for(const f of m.stairs.filter(o=>active(o.level))){
 const z=ls.get(f.level)?.z??0,g=new T.Group(),n=Math.max(3,Math.min(60,Number(f.steps)||12));g.name='Stair';g.position.set(f.x,z,f.y);g.rotation.y=-f.angle*Math.PI/180;
 for(let i=0;i<n;i++){const h=(i+1)*f.h/n;g.add(box(f.w,h,f.d/n,mat(p.floor),0,h/2,-f.d/2+(i+.5)*f.d/n,'Stair tread'));}root.add(g);
 }
 const hasShell=m.walls.length>0&&m.levels.some(l=>l.height>0);
 if(!cut&&!level&&hasShell){
 const b=bounds(m),top=Math.max(...m.levels.filter(l=>l.height>0&&m.walls.some(w=>w.level===l.id)).map(l=>l.z+l.height));
 const F=m.facade,dx=['East','West'].includes(m.front)?1:0,sgn=['North','West'].includes(m.front)?-1:1,dz=1-dx;
 const center=[b.x+b.w/2,b.y+b.h/2];
 if(F.parapet>0)for(const s of [-1,1]){
 root.add(box(b.w,F.parapet,.15,mat(p.wall),center[0],top+F.parapet/2,center[1]+s*b.h/2,'Parapet'));
 root.add(box(.15,F.parapet,b.h,mat(p.wall),center[0]+s*b.w/2,top+F.parapet/2,center[1],'Parapet'));
 }
 if(F.roof>0){
 const rr=mesh(floorGeometry([{x:-b.w/2,y:0},{x:b.w/2,y:0},{x:0,y:-F.roof}],b.h),mat(p.trim),'Proposed pitched roof');rr.rotation.x=Math.PI/2;rr.position.set(center[0],top,b.y);root.add(rr);
 }
 const detail=(extension,y,h,name)=>{
 const w=dx?extension:Math.min(4,b.w*.75),d=dx?Math.min(4,b.h*.75):extension;
 const x=center[0]+dx*sgn*(b.w/2+extension/2),z=center[1]+dz*sgn*(b.h/2+extension/2);
 root.add(box(w,h,d,mat(p.trim),x,y,z,name));
 if(name==='Balcony')root.add(box(dx?.06:w,.68,dz?.06:d,mat('#acc9ca',1),x+dx*sgn*w*.48,y+.42,z+dz*sgn*d*.48,'Balcony rail'));
 };
 if(F.porch>0)detail(F.porch,Math.min(top-.12,2.24),.17,'Canopy');
 if(F.balcony>0&&m.levels.length>1)detail(F.balcony,m.levels.slice().sort((a,b)=>a.z-b.z)[1].z-.09,.18,'Balcony');
 if(F.screen)for(let i=0;i<12;i++){
 const off=(i-5.5)*.083,along=(dx?b.h:b.w)*.32,low=Math.max(0,Math.min(1,top*.22)),height=Math.max(.3,Math.min(top-low,1.7));
 root.add(box(.038,height,.038,mat(p.accent),center[0]+dx*sgn*(b.w/2+.12)+dz*(along+off),low+height/2,center[1]+dz*sgn*(b.h/2+.12)+dx*(along+off),'Façade louver'));
 }
 }
 root.updateMatrixWorld(true);return root;
}
const release=root=>{const mats=new Set();root?.traverse(o=>{o.geometry?.dispose();if(o.material)mats.add(o.material)});mats.forEach(m=>m.dispose());};
let gpuAvailable;
function graphics(){
 let renderer;
 if(gpuAvailable===undefined){const probe=document.createElement('canvas');const gl=probe.getContext('webgl2');gpuAvailable=!!gl;gl?.getExtension('WEBGL_lose_context')?.loseContext();}
 if(gpuAvailable===false)return softwareRenderer();
 try{renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});}catch{gpuAvailable=false;return softwareRenderer();}
 renderer.setPixelRatio(Math.min(2,globalThis.devicePixelRatio||1));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;return renderer;
}
function stage(m,opt){
 const scene=new T.Scene();scene.background=new T.Color('#e5eae6');const root=makeModel(m,opt);scene.add(root);
 const b=bounds(m),c=new T.Vector3(b.x+b.w/2,0,b.y+b.h/2),span=Math.max(b.w,b.h,6);
 const env=new T.HemisphereLight('#f0f4fb','#827265',2.05);scene.add(env);
 const sun=new T.DirectionalLight('#fff4dd',3.15);sun.position.set(c.x+span*1.1,span*1.65,c.z+span*.85);sun.target.position.copy(c);scene.add(sun,sun.target);
 sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.1,far:span*5});sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.035;
 const ground=mesh(new T.PlaneGeometry(span*20,span*20),makeMat('#c6d2c8'),'Backdrop');ground.rotation.x=-Math.PI/2;ground.position.set(c.x,Math.min(...m.levels.map(l=>l.z-(l.slab??0)))-.025,c.z);ground.castShadow=false;scene.add(ground);
 return {scene,b,c,span,sun};
}
export function visible(canvasHost,m,opt={}){
 const render=graphics(),S=stage(m,opt),{scene,span,c}=S,camera=new T.PerspectiveCamera(41,1,.03,Math.max(100,span*35));
 canvasHost.replaceChildren(render.domElement);
 const target=c.clone();target.y=opt.level?(m.levels.find(l=>l.id===opt.level)?.z??0)+.6:Math.min(2,maxHeight(m)/3);
 const draw=()=>render.render(scene,camera);const controls=render.software?softwareOrbit(render,camera,target,draw,span):new OrbitControls(camera,render.domElement);
 controls.target.copy(target);
 camera.position.set(c.x+span*.92,target.y+span*.82,c.z+span*1.04);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.49;controls.minDistance=.5;controls.maxDistance=span*9;controls.update();
 const ro=new ResizeObserver(()=>{const w=canvasHost.clientWidth,h=canvasHost.clientHeight;if(w&&h){render.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(render.software)draw();}});ro.observe(canvasHost);
 if(!render.software)render.setAnimationLoop(()=>{controls.update();render.render(scene,camera)});
 let previewFrame=null;
 const stop=()=>{if(previewFrame!==null)cancelAnimationFrame(previewFrame);previewFrame=null;};
 return {play(path,eye,done){
 const issue=pathCheck(m,path,eye);if(issue)throw new Error(issue);
 stop();const floor=m.levels.find(l=>l.id===path[0].level),d=path.slice(1).reduce((v,p,i)=>v+length(path[i],p),0),t0=performance.now();
 if(d<.2)throw new Error('Camera path is too short.');
 const at=progress=>{let rest=d*Math.min(1,progress);for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],L=length(a,b);if(L>0&&rest<=L)return new T.Vector3(a.x+(b.x-a.x)*rest/L,floor.z+eye,a.y+(b.y-a.y)*rest/L);rest-=L;}return new T.Vector3(path.at(-1).x,floor.z+eye,path.at(-1).y);};
 const tick=()=>{const t=Math.min(1,(performance.now()-t0)/Math.max(3200,d*870));camera.position.copy(at(Math.min(t,.985)));controls.target.copy(at(Math.min(t+.04,1)));controls.update();if(t<1)previewFrame=requestAnimationFrame(tick);else{previewFrame=null;done?.();}};
 tick();
 },reset(){stop();const base=c.clone();base.y=opt.level?(m.levels.find(l=>l.id===opt.level)?.z??0)+.6:Math.min(2,maxHeight(m)/3);camera.position.set(c.x+span*.92,base.y+span*.82,c.z+span*1.04);controls.target.copy(base);controls.update()},dispose(){stop();ro.disconnect();controls.dispose();render.setAnimationLoop(null);S.sun.shadow.dispose();release(scene);render.dispose();render.forceContextLoss()}};
}
export async function glb(m){const root=makeModel(m);try{return await new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:true});}finally{release(root)}}
const sides={North:[0,0,-1],South:[0,0,1],East:[1,0,0],West:[-1,0,0]};
export const sideOrder=m=>{const order=['North','East','South','West'],i=order.indexOf(m.front);return [[order[i],'Front'],[order[(i+2)%4],'Rear'],[order[(i+3)%4],'Left'],[order[(i+1)%4],'Right']];};
export function elevationShapes(m,side){
 const root=makeModel(m,{elevation:true}),dir=new T.Vector3(...sides[side]),right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),dir),faces=[];
 root.traverse(o=>{
 if(!o.isMesh)return;
 const g=o.geometry,p=g.getAttribute('position'),n=g.index;const count=n?n.count:p.count;
 for(let i=0;i<count;i+=3){
 const vs=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,n?n.getX(i+j):i+j).applyMatrix4(o.matrixWorld));
 const normal=new T.Vector3().subVectors(vs[1],vs[0]).cross(new T.Vector3().subVectors(vs[2],vs[0])).normalize();
 if(normal.dot(dir)<=.0001)continue;
 const color=o.material.color.clone().lerp(new T.Color('#ffffff'),.09).getStyle();
 faces.push({p:vs.map(v=>[v.dot(right),-v.y]),depth:vs.reduce((s,v)=>s+v.dot(dir),0)/3,color:o.material.transparent?'#b7d5d7':color});
 }
 });
 release(root);faces.sort((a,b)=>a.depth-b.depth);
 const v=faces.flatMap(f=>f.p),x=v.length?Math.min(...v.map(p=>p[0])):0,y=v.length?Math.min(...v.map(p=>p[1])):-3;
 return {faces,x,y,w:v.length?Math.max(...v.map(p=>p[0]))-x:10,h:v.length?Math.max(...v.map(p=>p[1]))-y:3};
}
function withRender(m,opt,fn){
 const r=graphics();r.setPixelRatio(1);const S=stage(m,opt);
 const finish=()=>{S.sun.shadow.dispose();release(S.scene);r.dispose();r.forceContextLoss()};
 try{const val=fn(r,S);if(val&&typeof val.then==='function')return val.finally(finish);finish();return val;}catch(e){finish();throw e;}
}
export function still(m){
 return withRender(m,{},(r,{scene,c,span})=>{
 r.setSize(1500,950,false);const cam=new T.PerspectiveCamera(37,1500/950,.03,span*50);
 const front=new T.Vector3(...sides[m.front]),side=new T.Vector3(front.z,0,-front.x);
 cam.position.copy(c).addScaledVector(front,span*1.16).addScaledVector(side,span*.82);cam.position.y=span*.75;cam.lookAt(c.x,Math.min(2,maxHeight(m)/2),c.z);r.render(scene,cam);
 return new Promise(res=>r.domElement.toBlob(res,'image/png'));
 });
}
export function panorama(m,p,eye){
 return withRender(m,{openDoors:true},async(r,{scene,span})=>{
 const l=m.levels.find(l=>l.id===p.level);
 if(r.software)return softwarePanorama(r,scene,new T.Vector3(p.x,l.z+eye,p.y),span);
 const rt=new T.WebGLCubeRenderTarget(512),cube=new T.CubeCamera(.035,span*40,rt);cube.position.set(p.x,l.z+eye,p.y);cube.update(r,scene);
 const plane=new T.PlaneGeometry(2,2),material=new T.ShaderMaterial({uniforms:{cubeMap:{value:rt.texture}},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform samplerCube cubeMap;varying vec2 vUv;void main(){float a=(vUv.x-.5)*6.283185;float b=(vUv.y-.5)*3.141593;vec3 d=vec3(cos(b)*sin(a),sin(b),cos(b)*cos(a));gl_FragColor=textureCube(cubeMap,d);\n#include <colorspace_fragment>\n}'});
 const one=new T.Scene(),cam=new T.Camera();one.add(new T.Mesh(plane,material));r.setSize(1536,768,false);r.render(one,cam);const blob=await new Promise(res=>r.domElement.toBlob(res,'image/png'));rt.dispose();plane.dispose();material.dispose();return blob;
 });
}
export function recordWalk(m,path,eye,duration,signal,progress){
 const issue=pathCheck(m,path);if(issue)throw new Error(issue);
 if(typeof MediaRecorder==='undefined')throw new Error('This browser cannot record video.');
 return withRender(m,{openDoors:true},async(r,{scene,span})=>{
 r.setSize(r.software?720:960,r.software?405:540,false);
 const l=m.levels.find(l=>l.id===path[0].level),cam=new T.PerspectiveCamera(68,960/540,.04,span*40),y=l.z+eye;
 const total=path.slice(1).reduce((a,p,i)=>a+length(p,path[i]),0);
 if(total<.2)throw new Error('Camera path is too short.');
 const pos=t=>{let d=Math.max(0,Math.min(1,t))*total;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],L=length(a,b);if(L&&d<=L)return new T.Vector3(a.x+(b.x-a.x)*d/L,y,a.y+(b.y-a.y)*d/L);d-=L;}return new T.Vector3(path.at(-1).x,y,path.at(-1).y)};
 const candidates=['video/mp4;codecs=avc1.420034','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
 const mime=candidates.find(x=>MediaRecorder.isTypeSupported(x));if(!mime)throw new Error('No compatible video codec was found.');
 const stream=r.domElement.captureStream(30),rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4500000}),parts=[];
 const done=new Promise((res,rej)=>{rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};rec.onstop=()=>res(new Blob(parts,{type:mime.split(';')[0]}));rec.onerror=e=>rej(e.error??new Error('Video recording failed.'));});
 const first=performance.now();
 const frame=()=>{if(signal?.aborted){if(rec.state!=='inactive')rec.stop();return;}
 const t=Math.min(1,(performance.now()-first)/(duration*1000));cam.position.copy(pos(Math.min(t,.997)));cam.lookAt(pos(Math.min(1,t+.035)));r.render(scene,cam);progress?.(t);
 if(t>=1){if(rec.state!=='inactive')rec.stop();}else requestAnimationFrame(frame);};
 rec.start(200);frame();try{const b=await done;if(signal?.aborted)throw new DOMException('Cancelled','AbortError');if(!b.size)throw new Error('The video contained no frames.');return b;}finally{stream.getTracks().forEach(t=>t.stop());}
 });
}
