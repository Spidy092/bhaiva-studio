import {dimensionText} from './dimension-evidence.js';
import {dimensionScale} from './dxf-scale.js';
import DxfParser from 'dxf-parser';
import {meters,length} from './model.js';

const limit=5000;
const units={1:.0254,2:.3048,4:.001,5:.01,6:1,7:1000,9:.0000254,10:.9144,13:.000001,14:.1};
const dt={x:0,y:0,sx:1,sy:1,angle:0};
const transform=(p,t)=>({x:t.x+p.x*t.sx*Math.cos(t.angle)-p.y*t.sy*Math.sin(t.angle),y:t.y+p.x*t.sx*Math.sin(t.angle)+p.y*t.sy*Math.cos(t.angle)});
export function parseDxf(text){
 if(!text.trim())throw new Error('The DXF is empty.');
 const doc=new DxfParser().parseSync(text);const warnings=new Set(),lines=[];let visited=0;
 const factor=units[doc.header?.$INSUNITS]??1;
 const known=Object.hasOwn(units,doc.header?.$INSUNITS);
 function line(a,b,layer){if(lines.length>=limit||!a||!b||!Number.isFinite(a.x+a.y+b.x+b.y))return;if(length(a,b)>1e-7)lines.push({a,b,layer:String(layer??'0').slice(0,80)});}
 const wrap=(p,chain)=>chain.reduce((v,t)=>transform(v,t),p);
 function traverse(entities,chain=[],depth=0,override=null){
 if(depth>5){warnings.add('A nested block exceeded the supported depth.');return;}
 for(const e of entities??[]){
 if(++visited>75000)throw new Error('This DXF expands to too many CAD objects. Export just the architectural floor layers.');
 if(lines.length>=limit){warnings.add('Only the first 5,000 guide segments were retained.');break;}
 if(e.inPaperSpace)continue;
 const layer=e.layer==='0'&&override?override:e.layer;
 if(e.type==='INSERT'){
 const block=doc.blocks?.[e.name];
 if(!block?.entities){warnings.add('Missing block or external reference: '+String(e.name).slice(0,120));continue;}
 if(e.columnCount>1||e.rowCount>1)warnings.add('Repeated block arrays use only the first insertion.');
 const p=e.position??{x:0,y:0},base=block.position??{x:0,y:0};
 traverse(block.entities,[{...dt,x:-base.x,y:-base.y},{...dt,x:p.x,y:p.y,sx:e.xScale??1,sy:e.yScale??1,angle:(e.rotation??0)*Math.PI/180},...chain],depth+1,layer);
 }else if(['LINE','LWPOLYLINE','POLYLINE'].includes(e.type)){
 const p=e.vertices??[];if(p.some(v=>v.bulge))warnings.add('Bulged polylines are shown as chords; verify curved geometry.');
 for(let i=1;i<p.length;i++)line(wrap(p[i-1],chain),wrap(p[i],chain),layer);if(e.shape&&p.length>2)line(wrap(p.at(-1),chain),wrap(p[0],chain),layer);
 }else if((e.type==='ARC'||e.type==='CIRCLE')&&e.center){
 const a=e.startAngle??0;let b=e.endAngle??2*Math.PI;if(b<a)b+=2*Math.PI;
 for(let j=1;j<=20;j++){const point=i=>wrap({x:e.center.x+e.radius*Math.cos(a+(b-a)*i/20),y:e.center.y+e.radius*Math.sin(a+(b-a)*i/20)},chain);line(point(j-1),point(j),layer);}
 }else if(!['TEXT','MTEXT','DIMENSION','POINT','HATCH'].includes(e.type))warnings.add('Skipped DXF entity: '+e.type);
 }}
 traverse(doc.entities);
 if(!lines.length)throw new Error('No supported model-space linework was found. Export a clean ASCII DXF or PDF.');
 const all=lines.flatMap(w=>[w.a,w.b]),minX=Math.min(...all.map(p=>p.x)),maxY=Math.max(...all.map(p=>p.y));
 const rawExtent=Math.max(...all.map(p=>Math.max(p.x-minX,maxY-p.y)));
 const base=known?factor:Math.min(1,10/Math.max(1,rawExtent));
 const point=p=>({x:Number(((p.x-minX)*base).toFixed(6)),y:Number(((maxY-p.y)*base).toFixed(6))});
 const scaleEvidence=dimensionScale(doc,known?factor:null);
 if(scaleEvidence)warnings.add('Explicit drawing dimensions support a different scale than the import preview. Review the suggested scale before drafting.');
 if(!known)warnings.add('Unitless/unsupported DXF units. Calibrate to a known dimension before approval.');
 warnings.add('Guide lines are not verified wall centerlines. Openings, text dimensions and Xrefs need manual review.');
 return {type:'dxf',name:'',guides:lines.map(g=>({...g,a:point(g.a),b:point(g.b)})),warnings:[...warnings],knownUnits:known,scaleEvidence:scaleEvidence?{...scaleEvidence,adjustment:scaleEvidence.metresPerUnit/base}:null};
}

function compact(p){return {x:meters(p[0]),y:meters(p[1])};}
export function rasterGuides(data,W,H,physicalWidth){
 const out=[],sx=physicalWidth/W;
 const dark=(x,y)=>{const i=(y*W+x)*4;return data[i+3]>190&&(data[i]+data[i+1]+data[i+2])<330};
 for(const vertical of [false,true]){
 const n=vertical?W:H,len=vertical?H:W, threshold=Math.max(25,len*.075),step=Math.max(1,Math.round(n/360));
 let last=[];
 for(let i=0;i<n;i+=step){
 const next=[];let j=0;
 while(j<len){while(j<len&&!(vertical?dark(i,j):dark(j,i)))j++;const a=j;while(j<len&&(vertical?dark(i,j):dark(j,i)))j++;if(j-a<threshold)continue;
 const prev=last.find(s=>Math.abs(s.a-a)<5&&Math.abs(s.b-j)<5);
 if(prev){next.push(prev);continue;}if(out.length>=160)return out;
 const p=(x,y)=>compact([x*sx,y*sx]);out.push({a:vertical?p(i,a):p(a,i),b:vertical?p(i,j):p(j,i),layer:'Raster candidates'});next.push({a,b:j});
 }last=next;
 }}
 return out;
}
async function pdfModule(){
 const [pdf, worker]=await Promise.all([import('pdfjs-dist/build/pdf.mjs'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
 pdf.GlobalWorkerOptions.workerSrc=worker.default;return pdf;
}
export async function pdfPages(file){
 const pdf=await pdfModule();const task=pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true,maxImageSize:12000000});const doc=await task.promise;
 return {pages:doc.numPages,async close(){await doc.destroy()},async page(n){return await fromPdfPage(await doc.getPage(n),pdf)}};
}
async function fromPdfPage(page,pdf){
 const unscaled=page.getViewport({scale:1}),view=page.getViewport({scale:Math.min(2,1350/Math.max(unscaled.width,unscaled.height))});
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);const cx=canvas.getContext('2d');
 await page.render({canvasContext:cx,viewport:view}).promise;
 const width=10,height=10*view.height/view.width,operators=await page.getOperatorList(),O=pdf.OPS;
 const guides=[];let matrix=new DOMMatrix(),stack=[],last=null,start=null;
 const add=(a,b)=>{
 if(!a||!b||guides.length>=limit)return;const q=p=>{const y=matrix.transformPoint(new DOMPoint(p[0],p[1]));const k=view.convertToViewportPoint(y.x,y.y);return compact([k[0]/view.width*width,k[1]/view.height*height]);};
 const s=q(a),e=q(b);if(length(s,e)>.025&&[s,e].every(p=>p.x>=-.05&&p.y>=-.05&&p.x<width+.05&&p.y<height+.05))guides.push({a:s,b:e,layer:'PDF vectors'});
 };
 for(let i=0;i<operators.fnArray.length;i++){
 const fn=operators.fnArray[i],a=operators.argsArray[i];
 if(fn===O.save)stack.push(matrix);if(fn===O.restore)matrix=stack.pop()??new DOMMatrix();if(fn===O.transform&&a?.length===6)matrix=matrix.multiply(new DOMMatrix(a));
 if(fn===O.paintFormXObjectBegin){stack.push(matrix);if(a?.[0]?.length===6)matrix=matrix.multiply(new DOMMatrix([...a[0]]));}
 if(fn===O.paintFormXObjectEnd)matrix=stack.pop()??new DOMMatrix();
 if(fn!==O.constructPath||!a?.[0]?.length||!a?.[1]?.length)continue;
 let j=0;for(const op of a[0]){
 if(op===O.moveTo){last=[a[1][j++],a[1][j++]];start=last;}
 else if(op===O.lineTo){const p=[a[1][j++],a[1][j++]];add(last,p);last=p;}
 else if(op===O.rectangle){const x=a[1][j++],y=a[1][j++],w=a[1][j++],h=a[1][j++];const p=[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];p.slice(1).forEach((v,k)=>add(p[k],v));last=start=p[0];}
 else if(op===O.closePath){add(last,start);last=start;}
 else if(op===O.curveTo){j+=4;last=[a[1][j++],a[1][j++]];}else if(op===O.curveTo2||op===O.curveTo3){j+=2;last=[a[1][j++],a[1][j++]];}
 }
 }
 const source=makeCanvasSource(canvas,guides.length?'pdf-vector':'pdf-raster',guides);
 const text=await page.getTextContent();
 source.dimensionLabels=dimensionText(text.items,view,width,height);
 if(source.dimensionLabels.length)source.warnings.push('Printed dimensions with explicit units were extracted as review candidates. None is automatically assigned to a wall or treated as correct.');
 source.warnings.push('Verify that the selected page is an architectural floor plan. Printed dimensions and page scale are not assumed.');
 return source;
}
function makeCanvasSource(canvas,type,guides=[]){
 const width=10,height=10*canvas.height/canvas.width,cx=canvas.getContext('2d');
 return {type,name:'',image:canvas.toDataURL('image/jpeg',.86),x:0,y:0,width,height,knownUnits:false,guides:guides.length?guides:rasterGuides(cx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,width),
 warnings:[guides.length?'Vector paths are guides, not interpreted architectural objects.':'Raster suggestions detect long horizontal/vertical ink marks. They can include non-wall lines; trace or correct them.','The source has no verified scale. Calibrate before approval.']};
}
export async function imageSource(file){
 const bitmap=await createImageBitmap(file);
 if(bitmap.width*bitmap.height>34000000){bitmap.close();throw new Error('Image is too large; resize it below 34 megapixels.');}
 const canvas=document.createElement('canvas');const f=Math.min(1,1350/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*f));canvas.height=Math.max(1,Math.round(bitmap.height*f));const cx=canvas.getContext('2d');cx.fillStyle='#ffffff';cx.fillRect(0,0,canvas.width,canvas.height);cx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 return makeCanvasSource(canvas,'image');
}
export async function sourceHash(file){const a=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));return [...a].map(b=>b.toString(16).padStart(2,'0')).join('');}
const fallbackLimit=2*1024*1024;
class DxfWorkerUnavailable extends Error {}
function dxfWithWorker(text,makeWorker){
 return new Promise((resolve,reject)=>{
  let worker;
  try{worker=makeWorker();}
  catch{reject(new DxfWorkerUnavailable());return;}
  const done=()=>{clearTimeout(timer);worker.terminate();};
  const timer=setTimeout(()=>{done();reject(new Error('DXF parsing timed out. Simplify the drawing or import a vector PDF.'));},12000);
  worker.onmessage=e=>{done();if(e.data.error)reject(new Error(e.data.error));else resolve(e.data.value);};
  worker.onerror=e=>{e?.preventDefault?.();done();reject(new DxfWorkerUnavailable());};
  try{worker.postMessage(text);}catch{done();reject(new DxfWorkerUnavailable());}
 });
}
function checkFallbackDxf(text){
 const lines=text.split(/\r\n|\n|\r/);
 while(lines.at(-1)==='')lines.pop();
 if(lines.length>150000||lines.length<4||lines.length%2!==0||lines.at(-2)?.trim()!=='0'||lines.at(-1)?.trim()!=='EOF')
  throw new Error('This DXF is incomplete or too complex for in-page import. Export the architectural floor layers as a smaller ASCII DXF.');
 for(let i=0;i<lines.length;i+=2)if(!/^\s*\d{1,4}\s*$/.test(lines[i]))
  throw new Error('This file is not a supported ASCII DXF. Download the raw drawing rather than the GitHub preview page.');
}
export async function readDxf(file,{makeWorker=()=>new Worker(new URL('./dxf.worker.js',import.meta.url),{type:'module'})}={}){
 if(file.size>5*1024*1024)throw new Error('DXF is limited to 5 MB. Export just the architectural floor layers or use the PDF underlay.');
 const bytes=await file.arrayBuffer();if(new TextDecoder().decode(bytes.slice(0,32)).startsWith('AutoCAD Binary DXF'))throw new Error('Save this drawing as an ASCII DXF first.');
 const text=new TextDecoder().decode(bytes);
 try{return await dxfWithWorker(text,makeWorker);}
 catch(error){
  if(!(error instanceof DxfWorkerUnavailable))throw error;
  if(file.size>fallbackLimit)throw new Error('Your browser blocked the background DXF importer. On this browser, export the architectural floor layers as an ASCII DXF smaller than 2 MB.');
  checkFallbackDxf(text);
  await new Promise(resolve=>setTimeout(resolve,0));
  return parseDxf(text);
 }
}
