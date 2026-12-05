import {suggestPdfWalls,suggestDoorSpan} from './pdf-draft.js';
import {selectionRect,focusedGuides,normalizeRegion,denormalizeRegion} from './pdf-focus.js';
import {diagnoseBuild} from './plan-build.js';
import {wallFacePairs} from './wall-pairs.js';
import {evaluateAlignment,sheetBounds,sheetReviewValid,sheetSynthetic} from './sheets.js';
import {parseDimension,checksFor,auditTakeoff,summaries,revisionDelta,civilExample,civilCsv,changeCsv} from './civil.js';
import './style.css';
import {uid,clone,blank,demo,toSnapshot,requireModel,diagnostics,length,meters,wallsOf,openingsOf,project,bounds,area,pointIn,footprint,detectRooms,autoFurnish,furnitureIssue,catalog,palettes,quantities,pathCheck} from './model.js';
import {imageSource,pdfPages,readDxf,sourceHash} from './ingest.js';
import {visible,sideOrder,glb,still,panorama,recordWalk} from './scene.js';
import {esc,slug,download,elevationSvg,elevationPdf,csv,civilReviewPdf} from './export.js';
import {getProjects,saveProject} from './persist.js';

const app=document.querySelector('#app');
const tabs=['Build from plan','Plan','Compare','3D Model','Elevations','Furnish','Civil review','Quantities','Delivery'];
const roomTypes=['Living','Bedroom','Dining','Kitchen','Study','Puja','Bath','Other'];
const toolNames={select:'Select',wall:'Wall',door:'Door',window:'Window',room:'Room',stairs:'Stair',furniture:'Place item',path:'Camera point',calibrate:'Calibrate',focusPdf:'Focus area',pdfDoor:'Mark doorway'};
const hints={select:'Select an object to inspect or edit its dimensions.',wall:'Tap the start and end points. Endpoints snap if enabled.',door:'Tap a wall to place a door. Confirm its width and height.',window:'Tap a wall to place a window. Confirm the sill and height.',room:'Tap corners in order, then choose Finish room.',stairs:'Tap to mark the stair centre, then enter its dimensions.',furniture:'Tap inside a room to place an item from the catalogue.',path:'Tap camera points in order. A route must pass through clear openings.',calibrate:'Tap two ends of a dimension marked on the source.',focusPdf:'Tap one corner of the area, then tap the opposite corner.',pdfDoor:'Tap the two ends of a doorway symbol along a drafted wall.'};
const state={pdfFocus:null,pdfWallHints:null,pdfWallSelected:null,buildForm:null,buildPreview:null,buildFixture:false,sheetPdf:null,sheetSlot:null,baseline:null,reviewOverlay:false,civilPane:'Checks',remote:null,tags:new Map(),tab:'Plan',tool:'select',pending:[],selected:null,fit:null,snap:true,guide:true,side:0,cut:true,all:false,active:null,projects:[],saved:true,asset:'sofa',undos:[],redos:[],pdf:null,job:null,artifacts:[],busy:false};
let m, level, view, timer, saveTimer;
const svg=(tag,props={},child='')=>'<'+tag+Object.entries(props).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>'+child+'</'+tag+'>';
const opts=(arr,on)=>arr.map(o=>{const [v,label]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(v)+'"'+(v===on?' selected':'')+'>'+esc(label)+'</option>'}).join('');
const btn=(label,cmd,c='',extra='')=>'<button type="button" data-do="'+cmd+'" class="'+c+'" '+extra+'>'+esc(label)+'</button>';
const num=(label,name,value='',min='',step='0.01',required=true)=>'<label>'+esc(label)+'<input type="number" name="'+name+'" value="'+esc(value??'')+'" min="'+min+'" step="'+step+'" '+(required?'required':'')+'></label>';
const str=(label,name,value='',required=true)=>'<label>'+esc(label)+'<input name="'+name+'" value="'+esc(value)+'" maxlength="100" '+(required?'required':'')+'></label>';
const sel=(label,name,values,on)=>'<label>'+esc(label)+'<select name="'+name+'">'+opts(values,on)+'</select></label>';
const pretty=n=>Math.round(n*1000)/1000;
const fmt=n=>m.units==='ft'?(n*3.280839895).toFixed(2)+' ft':pretty(n)+' m';
const sections=x=>'<div class="stack">'+x+'</div>';
const active=()=>m.levels.find(l=>l.id===level)??m.levels[0];
const approved=()=>!!m.approval&&m.approval.rev===m.rev;
const note=(s,k='')=>'<div class="notice '+k+'">'+esc(s)+'</div>';
const checked=(on)=>on?' checked':'';
const title=(h,tail='')=>'<div class="panel-title"><h2>'+esc(h)+'</h2>'+tail+'</div>';
const section=(s)=>'<section class="group">'+s+'</section>';
const card=(h,content,tail='')=>'<aside class="panel">'+title(h,tail)+content+'</aside>';
const strip=(x)=>'<div class="row">'+x+'</div>';
const input=(name)=>document.querySelector('[name="'+name+'"]');
function notice(msg,danger=false){const n=document.querySelector('#toast');if(!n)return;n.textContent=msg;n.hidden=false;n.className='toast'+(danger?' error':'');clearTimeout(timer);timer=setTimeout(()=>{n.hidden=true},5100);}
function messageForSource(){return m.source&&(!m.source.level||m.source.level===level)?'Source: '+m.source.name:'No source attached. Draw from scratch or import a file.'}
function setSave(on){state.saved=on;const el=document.querySelector('#save');if(el)el.textContent=on?'Saved on this device':'Saving…';}
function persistence(){
 setSave(false);clearTimeout(saveTimer);const project=clone(m);
 saveTimer=setTimeout(async()=>{try{await saveProject(project);const i=state.projects.findIndex(p=>p.id===project.id);if(i>=0)state.projects[i]=project;else state.projects.push(project);if(m.id===project.id&&m.rev===project.rev)setSave(true);}
 catch(e){notice('Could not save to this device. Download a project backup.',true);const el=document.querySelector('#save');if(el)el.textContent='Not saved';}},130);
}
function use(p,tab='Plan'){m=p;state.pdfFocus=null;clearPdfHints();level=p.levels[0].id;state.tab=tab;state.tool='select';state.pending=[];state.fit=null;state.selected=null;state.undos=[];state.redos=[];state.side=0;state.baseline=null;state.reviewOverlay=false;state.buildForm=null;state.buildPreview=null;state.buildFixture=false;state.civilPane='Checks';state.artifacts=[];try{localStorage.setItem('bhaivaActive',p.id)}catch{}render();}
function commit(label,fn,{record=true}={}){
 const before=clone(m),next=clone(m);fn(next);
 if(next.rooms.length&&['Added wall','Edited wall','Deleted walls'].includes(label)||next.rooms.length&&label.startsWith('Converted source guides'))next.roomsStale=true;
 requireModel(next);
 if(record){state.undos.push(toSnapshot(before));if(state.undos.length>50)state.undos.shift();state.redos=[];}
 next.lastApproval=before.approval??before.lastApproval??null;next.approval=null;next.rev=before.rev+1;next.updatedAt=new Date().toISOString();
 next.audit=[{rev:next.rev,label,at:next.updatedAt},...(before.audit??[])].slice(0,80);
 m=next;persistence();render();
}
function changeHistory(src,dst,label){
 if(!src.length)return;
 const v=src.pop(),now=toSnapshot(m);dst.push(now);
 const history=m.history??[],audit=m.audit??[],a=m.approval??m.lastApproval;const rev=m.rev+1;
 m={...v,rev,history,audit:[{rev,label,at:new Date().toISOString()},...audit].slice(0,80),approval:null,lastApproval:a??null,updatedAt:new Date().toISOString()};
 level=active().id;state.selected=null;state.pending=[];state.fit=null;persistence();render();notice(label+' created revision '+rev+'.');
}
function dialog(name,html,act,submit='Apply'){
 const d=document.querySelector('#dialog');
 d.innerHTML='<div class="dialog-head"><h2>'+esc(name)+'</h2><button type="button" id="close-dialog" aria-label="Close dialog">×</button></div><form class="dialog-inner">'+html+'<div class="row"><span class="spacer"></span><button type="button" id="cancel-dialog">Cancel</button>'+(act?'<button type="submit" class="primary">'+esc(submit)+'</button>':'')+'</div></form>';
 d.querySelector('#close-dialog').onclick=d.querySelector('#cancel-dialog').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();if(!act)return;const b=e.submitter;b.disabled=true;try{const close=await act(Object.fromEntries(new FormData(e.currentTarget)));if(close!==false&&d.open)d.close();}catch(err){notice(err.message||'The operation failed.',true);}finally{b.disabled=false;}};
 if(!d.open)d.showModal();
}
function shell(){
 const brand='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 13 16 4l13 9v14H3z" fill="none" stroke="#e9bb84" stroke-width="2"/><path d="M11 27V15h10v12M3 13h26" fill="none" stroke="#e9bb84" stroke-width="1.4"/></svg>';
 app.innerHTML='<div class="toplevel"><header class="mast"><div class="brand">'+brand+'<div>Bhaiva Studio<small>Plan &amp; visualization</small></div></div><div class="local">Private browser workspace</div></header><div class="head"><div class="headtitle"><h1 id="projectname"></h1><small id="save">Saved on this device</small></div><div class="head-actions" id="head-actions"></div></div><nav class="tabs" role="tablist" aria-label="Workspace views" id="tabs"></nav><main class="workspace" id="view"></main><footer class="pagefoot">Concept visualization only. Verify dimensions and get professional review before any construction or permit use.</footer></div><dialog id="dialog"></dialog><div id="toast" class="toast" role="status" aria-live="polite" hidden></div><input type="file" id="fileinput" hidden accept=".dxf,.dwg,.pdf,.jpg,.jpeg,.png,.webp,.json"><input type="file" id="sheet-file" hidden accept=".dxf,.pdf,.jpg,.jpeg,.png,.webp">';
}
function render(){
 if(view){view.dispose();view=null;}
 const f=document.querySelector('#view');if(!f||!m)return;
 document.querySelector('#projectname').textContent=m.name;document.querySelector('#save').textContent=state.saved?'Saved on this device':'Saving…';
 document.querySelector('#head-actions').innerHTML='<span class="badge '+(approved()?'ok':'')+'">Rev '+m.rev+' · '+(approved()?'Approved':m.lastApproval?'Needs reapproval':'Draft')+'</span>'+btn('Projects','projects')+(state.remote?.available?btn('Server workspace','serverWorkspace'):'')+btn('Import plan','import','primary');
 document.querySelector('#tabs').innerHTML=tabs.map(t=>btn(t,'tab','',('data-tab="'+t+'" role="tab" aria-selected="'+(t===state.tab)+'"'))).join('');
 if(state.tab==='Build from plan')buildView(f);
 if(state.tab==='Plan')planView(f);
 if(state.tab==='Compare')compareView(f);
 if(state.tab==='3D Model')threeView(f);
 if(state.tab==='Elevations')elevView(f);
 if(state.tab==='Furnish')furnishView(f);
 if(state.tab==='Civil review')civilView(f);
 if(state.tab==='Quantities')quantityView(f);
 if(state.tab==='Delivery')deliveryView(f);
}
const coord=p=>p.x+','+p.y;
const levelPicker=()=>'<select id="level-choice" class="level-picker" aria-label="Active level">'+opts(m.levels.map(l=>[l.id,l.name]),level)+'</select>';
const sourceOnLevel=()=>m.source&&(!m.source.level||m.source.level===level)?m.source:null;
const pdfFocusSource=()=>{const s=sourceOnLevel();return s?.type?.startsWith('pdf-')&&s.image&&s.width>0&&s.height>0?s:null;};
function focusedRegion(){
 const s=pdfFocusSource(),f=state.pdfFocus;
 return s&&f&&f.project===m.id&&f.hash===s.hash&&f.page===s.page&&f.level===level?denormalizeRegion(f.region,s):null;
}
function currentGuides(){
 const s=sourceOnLevel();
 return focusedGuides(s?.guides??[],focusedRegion());
}
function fit(){
 const region=focusedRegion();
 if(region){const pad=Math.max(region.width,region.height)*.07;return {x:region.x-pad,y:region.y-pad,w:region.width+pad*2,h:region.height+pad*2};}
 const w=bounds(m,level),guides=m.source?.guides??[];
 if(m.source?.image)return {x:Math.min(w.x,m.source.x)-.6,y:Math.min(w.y,m.source.y)-.6,w:Math.max(w.x+w.w,m.source.x+m.source.width)-Math.min(w.x,m.source.x)+1.2,h:Math.max(w.y+w.h,m.source.y+m.source.height)-Math.min(w.y,m.source.y)+1.2};
 if(guides.length){const x=Math.min(w.x,...guides.flatMap(g=>[g.a.x,g.b.x])),y=Math.min(w.y,...guides.flatMap(g=>[g.a.y,g.b.y]));return {x:x-.6,y:y-.6,w:Math.max(w.x+w.w,...guides.flatMap(g=>[g.a.x,g.b.x]))-x+1.2,h:Math.max(w.y+w.h,...guides.flatMap(g=>[g.a.y,g.b.y]))-y+1.2};}
 return {x:w.x-.7,y:w.y-.7,w:w.w+1.4,h:w.h+1.4};
}
function diagram({compare=false}={}){
 const q=state.fit??fit(),l=active(),p=palettes[m.facade.style],g=Math.max(q.w,q.h),tiny=Math.max(.018,g*.0023),font=g*.017,shown=m.source?.image&&(state.guide||compare)&&(!m.source.level||m.source.level===level);
 const selected=id=>state.selected?.id===id;
 const line=(a,b,attrs)=>svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,...attrs});
 const text=(x,y,t,attrs={})=>svg('text',{x,y,'font-size':font,fill:'#234740','text-anchor':'middle',...attrs},esc(t));
 const polygon=(p,a)=>svg('polygon',{points:p.map(coord).join(' '),...a});
 const layer=state.layer??'';
 const parts=['<defs><pattern id="grid" width=".5" height=".5" patternUnits="userSpaceOnUse"><path d="M .5 0 L 0 0 0 .5" fill="none" stroke="#dce6df" stroke-width=".014"/></pattern></defs>',svg('rect',{x:-11000,y:-11000,width:22000,height:22000,fill:'url(#grid)'})];
 const focus=focusedRegion();
 if(focus)parts.push(svg('defs',{},svg('clipPath',{id:'pdf-region-clip'},svg('rect',{...focus}))));
 if(shown)parts.push(svg('image',{href:m.source.image,x:m.source.x,y:m.source.y,width:m.source.width,height:m.source.height,opacity:focus ? .84 : .66,...(focus?{'clip-path':'url(#pdf-region-clip)'}:{})}));
 if((state.guide||compare)&&(!m.source?.level||m.source.level===level))for(const [index,s] of currentGuides().entries())if(!layer||s.layer===layer){
 const i=s.sourceIndex??index;
 parts.push(line(s.a,s.b,{stroke:m.source.image?'#6b9e98':'#548d9b','stroke-opacity':m.source.image?.5:.82,'stroke-width':tiny,'data-k':'guide','data-i':i}));
 if(state.tool==='select')parts.push(line(s.a,s.b,{stroke:'transparent','stroke-width':tiny*6,'data-k':'guide','data-i':i}));
 }
 const hint=state.pdfWallHints?.[state.pdfWallSelected];
 if(hint)for(const face of hint.faces)parts.push(line(face.a,face.b,{stroke:'#b66312','stroke-width':tiny*2,'pointer-events':'none'}));
 if(hint)parts.push(line(hint.a,hint.b,{stroke:'#056c65','stroke-width':tiny*1.5,'stroke-dasharray':tiny*2,'pointer-events':'none'}));
 for(const r of m.rooms.filter(x=>x.level===l.id)){
 const C={x:r.polygon.reduce((a,b)=>a+b.x,0)/r.polygon.length,y:r.polygon.reduce((a,b)=>a+b.y,0)/r.polygon.length};
 parts.push(polygon(r.polygon,{fill:r.color??p.floor,'fill-opacity':selected(r.id)?.4:.12,stroke:selected(r.id)?'#aa5b33':'#9eb8ac','stroke-width':tiny,'data-k':'rooms','data-i':r.id}));
 parts.push(text(C.x,C.y,r.name,{'font-weight':700,'pointer-events':'none'}),text(C.x,C.y+font*1.19,pretty(area(r.polygon))+' m²',{'font-size':font*.72,'pointer-events':'none'}));
 }
 for(const w of wallsOf(m,l.id)){const L=length(w.a,w.b),dx=(w.b.x-w.a.x)/L,dy=(w.b.y-w.a.y)/L;
 parts.push(line(w.a,w.b,{stroke:selected(w.id)?'#ac5f35':'#234840','stroke-width':Math.max(tiny*2,w.thickness),'stroke-linecap':'square','data-k':'walls','data-i':w.id}));
 for(const o of openingsOf(m,w.id)){
 const a={x:w.a.x+dx*(o.offset-o.width/2),y:w.a.y+dy*(o.offset-o.width/2)},b={x:w.a.x+dx*(o.offset+o.width/2),y:w.a.y+dy*(o.offset+o.width/2)};
 parts.push(line(a,b,{stroke:selected(o.id)?'#edac73':o.kind==='door'?'#fcfbf5':'#90c8ce','stroke-width':Math.max(w.thickness*.9,tiny*3),'data-k':'openings','data-i':o.id}));
 if(o.kind==='door'&&o.swingConfirmed!==false){
 const sign=o.swing==='out'?-1:1,tip={x:a.x-dy*o.width*sign,y:a.y+dx*o.width*sign};parts.push(line(a,tip,{stroke:'#7f5340','stroke-width':tiny,'pointer-events':'none'}),svg('path',{d:'M '+coord(tip)+' A '+o.width+' '+o.width+' 0 0 '+(sign===1?'0':'1')+' '+coord(b),fill:'none',stroke:'#855843','stroke-width':tiny*.6,'stroke-dasharray':tiny*2,'pointer-events':'none'}));}
 else parts.push(line(a,b,{stroke:'#285a66','stroke-width':tiny*.8,'pointer-events':'none'}));
 }
 if(selected(w.id))parts.push(text((w.a.x+w.b.x)/2,(w.a.y+w.b.y)/2-font*.55,fmt(L),{'font-weight':800,'pointer-events':'none'}));
 }
 for(const k of ['furniture','stairs'])for(const o of m[k].filter(i=>i.level===l.id)){
 parts.push(polygon(footprint(o),{fill:o.color??'#b9a583','fill-opacity':.73,stroke:selected(o.id)?'#a6542c':'#6f6355','stroke-width':tiny*(selected(o.id)?2.3:1),'data-k':k,'data-i':o.id}));parts.push(text(o.x,o.y,o.sku??'Stair',{'font-size':font*.7,'pointer-events':'none'}));
 }
 if(state.reviewOverlay){
 const prior=civilBaseline();
 const changed=revisionDelta(prior,m)?.changes.filter(c=>['walls','openings'].includes(c.kind)&&c.level===l.id)??[];
 for(const c of changed){
 if(c.oldA&&c.oldB)parts.push(line(c.oldA,c.oldB,{stroke:'#9c3a2e','stroke-width':tiny*4,'stroke-dasharray':tiny*4,'pointer-events':'none'}));
 if(c.change!=='Removed'&&c.a&&c.b)parts.push(line(c.a,c.b,{stroke:'#147c70','stroke-width':tiny*2.3,'pointer-events':'none'}));
 }
 }
 const path=m.paths.filter(p=>p.level===l.id);
 if(path.length)parts.push(svg('polyline',{points:path.map(coord).join(' '),fill:'none',stroke:'#a04c2c','stroke-dasharray':tiny*3,'stroke-width':tiny*1.45,'pointer-events':'none'}));
 for(const [i,o] of path.entries()){parts.push(svg('circle',{cx:o.x,cy:o.y,r:font*.29,fill:'#b7552f',stroke:'white','stroke-width':tiny,'data-k':'paths','data-i':o.id}),text(o.x,o.y-font*.41,i+1,{'pointer-events':'none'}));}
 if(state.pending.length){parts.push(svg('polyline',{points:state.pending.map(coord).join(' '),fill:'none',stroke:'#ca712d','stroke-width':tiny*1.8,'pointer-events':'none'}));for(const p of state.pending)parts.push(svg('circle',{cx:p.x,cy:p.y,r:tiny*3.2,fill:'#bd6b35','pointer-events':'none'}));}
 return svg('svg',{id:compare?'compare-plan':'plan-drawing',viewBox:[q.x,q.y,q.w,q.h].join(' '),role:'img','aria-label':compare?'Original drawing and model outline':'Editable architectural plan canvas',tabindex:0},parts.join(''));
}
function controls(type='plan'){
 const names=type==='furnish'?['select','furniture','path']:['select','wall','door','window','room','stairs','calibrate','path'];
 return '<div class="toolstrip" aria-label="Drawing tools">'+names.map(k=>btn(toolNames[k],'tool','',('data-tool="'+k+'" aria-pressed="'+(k===state.tool)+'"'))).join('')+'<span class="spacer"></span>'+btn('Undo','undo','',state.undos.length?'':'disabled')+btn('Redo','redo','',state.redos.length?'':'disabled')+'</div>';
}
function drawing(type='plan'){return '<article class="panel"><div class="canvas-head"><div><h2>'+esc(type==='furnish'?'Furniture layout':'Floor plan')+'</h2><small>'+esc(messageForSource())+'</small></div>'+levelPicker()+'</div>'+controls(type)+'<div class="plan-canvas '+(state.tool==='select'?'is-select':'')+'">'+diagram()+'</div><div class="canvas-foot"><small class="hint">'+esc(state.reviewOverlay?'Revision overlay: dashed red is prior geometry; teal is current. Only wall and opening changes are overlaid.':hints[state.tool]??hints.select)+'</small><div class="navhelp">'+btn('−','zoomout','icon','aria-label="Zoom out"')+btn('+','zoomin','icon','aria-label="Zoom in"')+btn('Fit','fit')+'</div></div></article>';}
function inspect(){
 const s=state.selected;if(!s)return section('<h3>Inspector</h3><small>Select a wall, opening, room or item to edit it. You can also select from the list below.</small>');
 const r=s.k==='guide'?(focusedRegion()?currentGuides().find(g=>g.sourceIndex===Number(s.id)):m.source?.guides[Number(s.id)]):m[s.k]?.find(o=>o.id===s.id);
 if(!r)return '';
 const rows={walls:['Wall',fmt(length(r.a??{x:0,y:0},r.b??{x:0,y:0}))+(r.thickness?' · '+fmt(r.thickness)+' thick':'')],openings:[r.kind==='door'?'Door':'Window',r.width?fmt(r.width)+' × '+fmt(r.height):''],rooms:[r.name,r.polygon?pretty(area(r.polygon))+' m²':''],furniture:[r.name,r.w?fmt(r.w)+' × '+fmt(r.d):''],stairs:['Stair',r.h?fmt(r.h)+' rise':''],paths:['Camera point',''],guide:['Source guide',r.layer??'']};
 const [name,desc]=rows[s.k];
 return section('<h3>'+esc(name)+'</h3><small>'+esc(desc)+'</small>'+strip(s.k==='guide'?(focusedRegion()?'':btn('Convert guide to wall','guideone','primary')):btn('Edit','edit','primary')+btn('Delete','delete','danger')));
}
function entityList(){
 const l=active(),walls=wallsOf(m,l.id),data=[...m.rooms.filter(r=>r.level===l.id).map(r=>['rooms',r.id,r.name]),...walls.map((w,i)=>['walls',w.id,'Wall '+(i+1)+' · '+fmt(length(w.a,w.b))]),...m.openings.filter(o=>walls.some(w=>w.id===o.wall)).map((o,i)=>['openings',o.id,(o.kind==='door'?'Door':'Window')+' '+(i+1)]),...m.furniture.filter(o=>o.level===l.id).map(o=>['furniture',o.id,o.name]),...m.stairs.filter(o=>o.level===l.id).map(o=>['stairs',o.id,'Stair'])];
 return data.length?'<div class="mini-list">'+data.map(([k,id,name])=>btn(name,'pick',state.selected?.id===id?'current':'','data-k="'+k+'" data-id="'+esc(id)+'"')).join('')+'</div>':'<small>No geometry on this level yet.</small>';
}
function focusControls(){
 if(!pdfFocusSource())return '';
 const focus=focusedRegion(),p=state.pending.length;
 return strip(btn(state.tool==='focusPdf'?'Cancel area selection':focus?'Change focused area':'Focus on one area',state.tool==='focusPdf'?'pdfFocusCancel':'pdfFocusStart','primary')+(focus?btn('Show whole page','pdfFocusClear'):''))+
 (state.tool==='focusPdf'?note(p?'First corner set. Click the opposite corner.':'Click the first corner of the area you want to trace.'):focus?note('Only the selected area is shown. Your original PDF page is unchanged.','good'):'');
}
function clearPdfHints(){state.pdfWallHints=null;state.pdfWallSelected=null;}
function pdfSuggestionPanel(){
 if(!pdfFocusSource())return '';
 const hints=state.pdfWallHints,h=hints?.[state.pdfWallSelected],count=hints?.length??0;
 const ready=m.confirmation&&m.calibration?.verified;
 const height=active().height>0&&active().slab>0;
 return section('<h3>Draft from PDF lines</h3>'+
 '<small>Focus on a small area, then let Bhaiva look for pairs of lines that could be walls.</small>'+
 strip(btn('Suggest walls','pdfSuggestWalls')+btn('Mark doorway','pdfDoorStart','','title="Use two marked endpoints on a drafted wall"'))+
 (state.tool==='pdfDoor'?note(state.pending.length?'Now tap the other side of the doorway.':'Tap the first side of the doorway on the drawing.'):'')+
 (!ready?note('You can preview suggestions now. Calibrate and confirm the scale before adding geometry.'):!height?note('Enter the wall height and slab depth before adding suggestions.'):'')+
 (hints?(count===0?note('No unambiguous wall pairs found here. Try a smaller area or trace the wall.'):'<small>'+count+' possible wall'+(count===1?'':'s')+'. Orange lines show the drawing evidence; the dashed line is the proposed wall.</small>'+
 '<div class="pillbar">'+hints.map((x,i)=>btn(String(i+1),'pdfHintSelect',i===state.pdfWallSelected?'current':'','data-choice="'+i+'" aria-label="Wall suggestion '+(i+1)+'"')).join('')+'</div>'+
 (h?strip(btn('Add selected wall','pdfHintAdd','primary',ready&&height?'':'disabled')+btn('Dismiss suggestion','pdfHintDismiss')):'')+strip(btn('Clear suggestions','pdfHintClear'))):''));
}
function compareView(f){
 const s=sourceOnLevel(),wallCount=wallsOf(m,level).length;
 f.innerHTML='<div class="compare-flow">'+card('Compare the drawing and the 3D model',section('<small>Original linework on the left. Only accepted or manually drawn objects appear in 3D.</small>'+strip(btn('Edit in Plan','tab','primary','data-tab="Plan"')+btn('See elevations','tab','','data-tab="Elevations"')+levelPicker())))+
 '<div class="compare-grid">'+card('Source drawing',section(s?'<div class="compare-preview">'+diagram({compare:true})+'</div>':'<div class="empty">Import a plan to see its drawing here.</div>'))+
 card('Editable 3D draft',section(wallCount?'<div class="compare-preview viewport" id="compare-3d"></div>':'<div class="compare-preview empty">No modeled walls yet. Draft or add a wall to see it here.</div>'))+'</div></div>';
 if(wallCount)try{view=visible(document.querySelector('#compare-3d'),m,{cut:state.cut,level});}catch{document.querySelector('#compare-3d').textContent='3D is unavailable on this browser.';}
}
function planView(f){
 const src=m.source&&(!m.source.level||m.source.level===level)?m.source:null,d=diagnostics(m),layers=[...new Set((src?.guides??[]).map(s=>s.layer))].slice(0,100),l=active();
 const importUI=src?section('<h3>Source review</h3>'+focusControls()+'<label class="inline"><input id="guides" type="checkbox"'+checked(state.guide)+'>Show source overlay</label>'+(layers.length?sel('Guide layer','layer',[['','All layers'],...layers],state.layer??'')+(focusedRegion()?'':btn('Convert visible guides','guidemany')+btn('Find paired wall faces','civilGuessWalls')):'')+(src.warnings?.length?'<details><summary class="hint">Import notes ('+src.warnings.length+')</summary>'+src.warnings.map(s=>note(s)).join('')+'</details>':'')+strip(btn('Calibrate','tool','','data-tool="calibrate"')+btn('Confirm scale','confirmScale'))):section('<h3>Scale confirmation</h3><small>Draw using metres. Confirm the source or the measurements before approval.</small>'+btn('Confirm dimensions','confirmScale'));
 const right=card('Plan review',section('<h3>'+esc(l.name)+'</h3><small>'+esc(l.height?fmt(l.height)+' wall height':'Wall height not confirmed')+' · '+esc(l.slab?fmt(l.slab)+' slab':'Slab not confirmed')+'</small>'+strip(btn('Level settings','level')+btn('Add level','addLevel'))+sel('Display units','units',[['m','Metres'],['ft','Feet']],m.units)+'<label class="inline"><input id="snap" type="checkbox"'+checked(state.snap)+'>Snap to nearby points</label>')+importUI+pdfSuggestionPanel()+inspect()+section('<h3>Objects</h3>'+entityList()+strip(btn('Find rooms','detect')+(m.roomsStale?btn('Confirm room outlines','confirmOutlines'):'')+(state.tool==='room'?btn('Finish room','finishRoom','primary'):'')))+section('<h3>Approval</h3>'+note(d.blocker.length?d.blocker.length+' item(s) must be resolved.':approved()?'This exact revision is approved.':'Geometry is ready for your review.',d.blocker.length?'':'good')+(m.planBuild?.pending?btn('Finish source review','tab','','data-tab="Build from plan"'):'')+btn('Review and approve','review','primary')));
 f.innerHTML='<div class="layout">'+drawing()+right+'</div>';
}
function threeView(f){
 f.innerHTML='<div class="layout"><article class="panel"><div class="canvas-head"><div><h2>Interactive model</h2><small>Geometry from revision '+m.rev+'</small></div>'+levelPicker()+'</div><div class="viewport" id="webgl"></div><div class="canvas-foot"><small>Drag to orbit · pinch or scroll to zoom · right-drag to pan</small>'+strip(btn('Reset camera','reset')+btn('Preview walk','walkPreview'))+'</div></article>'+card('Model controls',section('<label class="inline"><input id="cut" type="checkbox"'+checked(state.cut)+'>Dollhouse cutaway</label><label class="inline"><input id="all" type="checkbox"'+checked(state.all)+'>Show all levels</label>'+note(m.walls.length?'Unconfirmed heights display as low guide walls.': 'Add or import plan geometry to see the model.')+btn('Open delivery','tab','primary','data-tab="Delivery"'))+section('<h3>Material palette</h3>'+paletteButtons()))+'</div>';
 try{view=visible(document.querySelector('#webgl'),m,{cut:state.cut,level:state.all?null:level});}
 catch(_){document.querySelector('#webgl').innerHTML='<div class="empty">WebGL 2 is unavailable on this browser. The plan, elevations and schedules still work.</div>';}
}
function paletteButtons(){return '<div class="pillbar">'+Object.keys(palettes).map(s=>btn(s,'palette',s===m.facade.style?'current':'','data-style="'+s+'"')).join('')+'</div>';}
function elevView(f){
 const [side,label]=sideOrder(m)[state.side]??sideOrder(m)[0];const F=m.facade;
 f.innerHTML='<div class="layout"><article class="panel"><div class="canvas-head"><div><h2>Orthographic elevations</h2><small>Projected from the same model as the plan</small></div></div><div class="toolstrip pane-tabs">'+sideOrder(m).map(([s,l],i)=>btn(l+' · '+s,'side',i===state.side?'current':'','data-side="'+i+'"')).join('')+'</div><div class="viewelevation">'+elevationSvg(m,side,label)+'</div><div class="canvas-foot"><small>Concept sheet · material and façade choices do not move any opening.</small>'+btn('View in 3D','tab','','data-tab="3D Model"')+'</div></article>'+card('Exterior design',section(sel('Front faces','front',['North','East','South','West'],m.front)+paletteButtons()+note('Façade additions are proposed design choices. They are not inferred from the plan.'))+section('<form class="group" id="facade-form"><div class="grid2">'+num('Parapet (m)','parapet',F.parapet,0)+num('Roof rise (m)','roof',F.roof,0)+num('Canopy depth (m)','porch',F.porch,0)+num('Balcony depth (m)','balcony',F.balcony,0)+'</div><label class="inline"><input type="checkbox" name="screen"'+checked(F.screen)+'>Add entry screen</label><button class="primary">Apply façade</button></form>')+section(btn('SVG elevation','export','','data-fmt="svg"')+btn('Four-elevation PDF','export','','data-fmt="pdf"')))+'</div>';
}
function furnishView(f){
 f.innerHTML='<div class="layout">'+drawing('furnish')+card('Furniture catalogue',section(sel('Item to place','asset',catalog.map(x=>[x.sku,x.name]),state.asset)+strip(btn('Place selected item','tool','primary','data-tool="furniture"')+btn('Suggest layout','auto'))+note('Suggestions use modeled room boundaries and check wall, door, furniture and stair clearances. Review remaining circulation yourself.'))+inspect()+section('<h3>Objects</h3>'+entityList()))+'</div>';
}
function quantityView(f){
 const q=quantities(m),currency={};for(const r of q)if(r.subtotal!==null&&r.currency)currency[r.currency]=(currency[r.currency]??0)+r.subtotal;
 f.innerHTML='<div class="layout"><article class="panel">'+title('Model-derived schedule',btn('Download CSV','export','','data-fmt="csv"'))+'<div class="table-wrap"><table><thead><tr><th>Item</th><th>Modeled</th><th>Purchase</th><th>Rate</th><th>Subtotal</th><th></th></tr></thead><tbody>'+q.map(r=>'<tr><td><strong>'+esc(r.name)+'</strong>'+(r.source?'<br><small>'+esc(r.source+' · '+r.date)+'</small>':'')+'</td><td>'+r.quantity+' '+esc(r.unit)+'</td><td>'+r.purchase+' '+esc(r.unit)+'</td><td>'+esc(r.rate===null?'Not provided':r.currency+' '+r.rate)+'</td><td>'+esc(r.subtotal===null?'—':r.currency+' '+r.subtotal.toFixed(2))+'</td><td>'+btn('Set rate','rate','','data-key="'+esc(r.key)+'"')+'</td></tr>').join('')+'</tbody></table></div></article>'+card('Indicative quantities',section(note('Modeled quantities are not construction estimates. Rates remain blank until supplied. Labour and tax are excluded.')+btn('Set flooring wastage','waste')+'<small>Flooring wastage: '+(m.waste??0)+'%</small>')+section('<h3>Subtotal by currency</h3>'+((Object.keys(currency).length)?Object.entries(currency).map(([c,v])=>'<p>'+esc(c)+' '+v.toFixed(2)+'</p>').join(''):'<small>No dated rates yet.</small>')))+'</div>';
}
function deliveryView(f){
 const formats=[['GLB model','glb'],['Front elevation SVG','svg'],['Four-elevation PDF','pdf'],['Quantity schedule CSV','csv'],['Exterior still PNG','still'],['360° panorama','panorama'],['Walkthrough video','video']];
 const d=diagnostics(m),path=m.paths.filter(p=>p.level===level);const j=state.job;
 const items=state.artifacts.filter(a=>a.project===m.id);
 f.innerHTML='<div class="layout"><div class="stack">'+card('Deliverables',section('<div class="pillbar">'+formats.map(([a,b])=>btn(a,'export','','data-fmt="'+b+'" '+(approved()&&!j?'':'disabled'))+btn('Project backup','backup')).join('')+'</div>'+note(approved()?'Exports use revision '+m.rev+'. Downloads do not upload your drawings.':'Approve the exact revision before exporting deliverables. Project backups are always available.',approved()?'good':'')+(j?'<div class="group"><strong id="job-status">'+esc(j.label)+'</strong><progress id="job-progress" max="1" '+(j.progress===null?'':'value="'+j.progress+'"')+'></progress>'+btn('Cancel job','cancelJob','danger')+'</div>':'')))+card('Generated this session',section(items.length?items.map(a=>'<div class="artifact"><strong>'+esc(a.label)+'</strong><small>Rev '+a.rev+(a.rev!==m.rev?' · older revision':'')+'</small><span class="spacer"></span>'+btn('Download','artifact','','data-art="'+a.id+'"')+'</div>').join(''):'<small>No exports generated in this session.</small>'))+'</div>'+card('Review and history',section('<h3>Revision '+m.rev+'</h3>'+note(approved()?'Approved by '+m.approval.name:d.blocker.length?'There are '+d.blocker.length+' approval blocker(s).':'Ready for review.',approved()?'good':'')+btn('Review and approve','review','primary')+btn('Revision history','history'))+section('<h3>Walkthrough and panorama</h3><small>'+esc(active().name)+' · '+path.length+' camera points</small>'+levelPicker()+strip(btn('Set camera points','camera','primary')+btn('Clear path','clearPath'))+note(pathCheck(m,path)??'Route passes modeled wall and object checks.',pathCheck(m,path)?'':'good'))+section('<h3>Local storage</h3><small>Projects are saved to this browser. Download a JSON backup for another device or user. Hosted files, team access and external rendering are not enabled here.</small>'))+'</div>';
}
function numeric(v,lo=0,hi=1000,label='Number'){
 const n=Number(v);if(v===''||v==null||!Number.isFinite(n)||n<lo||n>hi)throw new Error(label+' must be between '+lo+' and '+hi+'.');return n;
}
function where(e){
 const el=e.currentTarget,pt=el.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const p=pt.matrixTransform(el.getScreenCTM().inverse());return {x:p.x,y:p.y};
}
function snapPoint(pt){
 if(!state.snap||state.tool==='calibrate')return {x:meters(pt.x),y:meters(pt.y)};
 const target=wallsOf(m,level).flatMap(w=>[w.a,w.b]).concat(currentGuides().filter(w=>!state.layer||w.layer===state.layer).flatMap(w=>[w.a,w.b]));
 let d=.12,best=null;for(const t of target){const l=length(t,pt);if(l<d){d=l;best=t;}}
 const g=.05;
 return best?{...best}:{x:meters(Math.round(pt.x/g)*g),y:meters(Math.round(pt.y/g)*g)};
}
function select(k,id){state.selected={k,id};render();}
function pClick(e){
 if(e.button!==0)return;
 const pt=snapPoint(where(e)),target=e.target.closest('[data-k]'),tool=state.tool;
 if(tool==='focusPdf'){
 const s=pdfFocusSource();if(!s)return;
 const p=where(e);
 if(p.x<s.x||p.x>s.x+s.width||p.y<s.y||p.y>s.y+s.height){notice('Click inside the PDF page.',true);return;}
 if(!state.pending.length){state.pending=[p];render();return;}
 const region=selectionRect(state.pending[0],p,s);
 if(!region){notice('Select a larger rectangle by clicking a different corner.',true);return;}
 clearPdfHints();state.pdfFocus={project:m.id,hash:s.hash,page:s.page,level,region:normalizeRegion(region,s)};state.fit=null;
 setTool('select');notice('Area isolated for tracing. The original page is unchanged.');return;
 }
 if(tool==='select'){
 if(target){select(target.dataset.k,target.dataset.i);return;}
 state.selected=null;render();return;
 }
 if(tool==='pdfDoor'){
 const src=pdfFocusSource();
 if(!src||!m.confirmation||!m.calibration?.verified)throw new Error('Confirm the drawing scale first.');
 const point=where(e);
 if(!state.pending.length){state.pending=[point];render();return;}
 const a=state.pending[0],result=suggestDoorSpan(a,point,wallsOf(m,level));
 if(!result){state.pending=[];render();notice('Could not match both marks to one drafted wall. Trace the continuous host wall or try again.',true);return;}
 state.pending=[];
 openingDialog(null,result.wall,'door',result.offset,{width:meters(result.width),source:src.hash,points:[a,point]});return;
 }
 if(tool==='wall'){
 if(!state.pending.length){state.pending=[pt];render();return;}
 const a=state.pending[0];if(length(a,pt)<.06){notice('Choose a wall longer than 60 mm.',true);return;}
 dialog('New wall','<small>Enter the wall thickness from your plan. Endpoints use metre coordinates.</small>'+num('Wall thickness (m)','thickness',state.wallThickness??'',.02),v=>{
 const thickness=numeric(v.thickness,.02,4,'Wall thickness'),id=uid();state.wallThickness=thickness;state.pending=[];state.selected={k:'walls',id};
 commit('Added wall',n=>n.walls.push({id,level,a,b:pt,thickness,color:null}));},'Add wall');return;
 }
 if(tool==='door'||tool==='window'){
 const nearest=wallsOf(m,level).map(w=>({w,...project(pt,w.a,w.b)})).sort((a,b)=>a.distance-b.distance)[0];
 if(!nearest||nearest.distance>Math.max(.32,nearest.w.thickness/2+.08)){notice('Choose a point on a wall.',true);return;}
 openingDialog(null,nearest.w,tool,nearest.offset);return;
 }
 if(tool==='room'){
 if(state.pending.length>=100){notice('Finish this room before adding more points.',true);return;}state.pending=[...state.pending,pt];render();return;
 }
 if(tool==='stairs'){objectDialog('stairs',null,pt);return;}
 if(tool==='furniture'){objectDialog('furniture',null,pt);return;}
 if(tool==='path'){const id=uid();commit('Added camera point',n=>n.paths.push({id,level,...pt}));return;}
 if(tool==='calibrate'){
 if(!m.source){notice('Import a source before using two-point calibration.',true);return;}
 if(!state.pending.length){state.pending=[pt];render();return;}
 const a=state.pending[0],L=length(a,pt);
 if(L<.01){notice('Choose a different point.',true);return;}
 const second=state.calStep===2;
 dialog(second?'Independent scale check':'Calibrate the source','<small>Current on-screen span: '+fmt(L)+'. Enter the actual dimension shown in your source.</small><div class="grid2">'+num('Known length','value','',.001,'0.001')+sel('Unit','unit',['m','mm','ft'],m.units)+'</div>',v=>{
 const real=numeric(v.value,.001,10000,'Known dimension')*({m:1,mm:.001,ft:.3048}[v.unit]);
 if(second){
 state.pending=[];state.calStep=0;const difference=Math.abs(real-L);
 commit('Recorded independent reference dimension',q=>{q.calibration={...q.calibration,second:real,secondMeasured:L,secondDifference:difference};q.confirmation=false;});
 notice('Cross-check recorded: '+pretty(difference)+' m difference. Review it in Confirm scale.');return;
 }
 const f=real/L;if(f<.000001||f>10000)throw new Error('The scale change is too large. Check the points and units.');
 if(m.walls.length||m.rooms.length||m.furniture.length||m.stairs.length){
 dialog('Rescale traced geometry?','<small>This changes the source overlay and the horizontal positions, thicknesses, and opening widths on the active level. Furniture sizes and vertical dimensions do not change.</small>',()=>applyScale(f,real),'Rescale');
 return false;
 }
 applyScale(f,real);
 },'Save measurement');return;
 }
}
function applyScale(f,real){
 clearPdfHints();const pos=p=>({x:meters(p.x*f),y:meters(p.y*f)});state.pending=[];state.fit=null;state.calStep=0;
 commit('Calibrated plan source',q=>{
 const s=q.source;s.guides=s.guides.map(g=>({...g,a:pos(g.a),b:pos(g.b)}));if(s.dimensionLabels)s.dimensionLabels=s.dimensionLabels.map(g=>({...g,...pos(g)}));if(s.image){s.x*=f;s.y*=f;s.width*=f;s.height*=f;}
 for(const w of q.walls.filter(w=>w.level===level)){w.a=pos(w.a);w.b=pos(w.b);w.thickness=meters(w.thickness*f);for(const o of q.openings.filter(o=>o.wall===w.id)){o.offset*=f;o.width*=f;}}
 for(const r of q.rooms.filter(r=>r.level===level))r.polygon=r.polygon.map(pos);
 for(const p of [...q.furniture,...q.stairs,...q.paths].filter(o=>o.level===level))Object.assign(p,pos(p));
 q.calibration={verified:true,reference:real,factor:(q.calibration?.factor??1)*f,second:null,level,method:'Two-point source calibration'};q.confirmation=false;
 });notice('Scale set. Add a second check or confirm the scale.');
}
function openingDialog(existing,w,kind,offset,proposal=null){
 const l=length(w.a,w.b),id=existing?.id??uid();
 dialog(existing?'Edit '+kind:'Add '+kind,'<small>Host wall is '+fmt(l)+' long. Offset is measured from the wall start to the opening centre.</small><div class="grid2">'+num('Offset (m)','offset',pretty(offset),0,'.001')+num('Width (m)','width',existing?.width??proposal?.width??'',.01,'.001')+num('Height (m)','height',existing?.height??'',.01,'.001')+num('Sill (m)','sill',existing?.sill??(kind==='door'?0:''),0,'.001')+'</div>'+(kind==='door'?sel('Door swing','swing',[['','Not specified'],['in','Inside'],['out','Outside']],existing?.swingConfirmed===false?'':existing?.swing??''):''),v=>{
 const o={...existing,...(proposal?{provenance:{source:proposal.source,method:'marked PDF jambs',points:proposal.points}}:{}),id,wall:w.id,kind,offset:numeric(v.offset,0,l,'Offset'),width:numeric(v.width,.01,20,'Opening width'),height:numeric(v.height,.01,20,'Opening height'),sill:numeric(v.sill,0,20,'Sill'),swing:v.swing??'',swingConfirmed:kind==='window'||!!v.swing};
 if(o.offset-o.width/2<-.00001||o.offset+o.width/2>l+.00001)throw new Error('The opening extends beyond its wall.');
 const lev=m.levels.find(p=>p.id===w.level);if(lev.height&&o.sill+o.height>lev.height+.00001)throw new Error('The opening is taller than the wall.');
 if(openingsOf(m,w.id).some(p=>p.id!==id&&Math.abs(p.offset-o.offset)<(p.width+o.width)/2&&p.sill+ p.height>o.sill&&o.sill+o.height>p.sill))throw new Error('This overlaps an existing opening.');
 state.selected={k:'openings',id};commit(existing?'Edited '+kind:'Added '+kind,q=>{q.openings=q.openings.filter(p=>p.id!==id).concat(o)});
 },existing?'Save opening':'Add opening');
}
function objectDialog(k,existing,pt){
 const furniture=k==='furniture';const c=furniture?(catalog.find(p=>p.sku===(existing?.sku??state.asset))??catalog[0]):{name:'Stair',w:'',d:'',h:'',color:'#9b826e'};const r=existing??{...c,...pt,angle:0};
 dialog(existing?'Edit '+r.name:'Place '+c.name,'<div class="grid2">'+num('X (m)','x',pretty(r.x),-10000)+num('Y (m)','y',pretty(r.y),-10000)+num('Width (m)','w',r.w,.01)+num('Depth (m)','d',r.d,.01)+num(furniture?'Height (m)':'Total rise (m)','h',r.h,.01)+num('Rotation (°)','angle',r.angle,-360,1)+(furniture?'<label>Finish color<input name="color" type="color" value="'+esc(r.color??c.color)+'"></label>':num('Treads','steps',r.steps??'',3,1))+'</div>'+(furniture?'<small>Catalogue dimensions are example visual assets. Replace with verified product dimensions for purchasing.</small>':''),v=>{
 const id=existing?.id??uid(),o={...c,id,level:existing?.level??level,x:numeric(v.x,-10000,10000,'X'),y:numeric(v.y,-10000,10000,'Y'),w:numeric(v.w,.01,30,'Width'),d:numeric(v.d,.01,30,'Depth'),h:numeric(v.h,.01,30,'Height'),angle:numeric(v.angle,-360,360,'Angle'),color:v.color??c.color};
 if(!furniture)o.steps=numeric(v.steps,3,60,'Treads');
 if(furniture){const err=furnitureIssue(m,o);if(err)throw new Error('Cannot place '+c.name+': '+err+'.');}
 state.selected={k,id};commit(existing?'Edited '+c.name:'Placed '+c.name,q=>{q[k]=q[k].filter(p=>p.id!==id).concat(o)});
 },'Save item');
}
function levelDialog(isNew){
 const l=isNew?{name:'',z:'',height:null,slab:null}:active();
 dialog(isNew?'Add level':'Level settings',str('Level name','name',l.name)+'<div class="grid3">'+num('Elevation (m)','z',l.z,-200)+num('Wall height (m)','height',l.height,.1)+num('Slab depth (m)','slab',l.slab,.01)+'</div>'+note('Enter values from your plan or design brief. Nothing is assumed.'),v=>{
 const name=v.name.trim();if(!name)throw new Error('Enter a level name.');
 const id=isNew?uid():l.id,obj={id,name,z:numeric(v.z,-200,300,'Elevation'),height:numeric(v.height,.1,30,'Wall height'),slab:numeric(v.slab,.01,5,'Slab depth')};
 if(m.levels.some(x=>x.id!==id&&Math.abs(x.z-obj.z)<.005))throw new Error('Another level has the same elevation.');
 level=id;state.fit=null;state.selected=null;
 commit(isNew?'Added level':'Edited level settings',q=>{q.levels=q.levels.filter(z=>z.id!==id).concat(obj).sort((a,b)=>a.z-b.z)});
 },'Save level');
}
function roomDialog(existing,poly){
 const id=existing?.id??uid();
 if(poly.length<3||area(poly)<.01){notice('A room needs at least three corners and a measurable area.',true);return;}
 dialog(existing?'Edit room':'Name room',str('Room name','name',existing?.name??'')+sel('Room type','type',roomTypes,existing?.type??'Other')+'<label>Floor finish color<input type="color" name="color" value="'+esc(existing?.color??palettes[m.facade.style].floor)+'"></label><small>Modeled area: '+pretty(area(poly))+' m² (to wall centerlines unless traced to faces).</small>'+(existing?'<label>Room vertices (X, Y in metres)<textarea name="vertices" rows="5" required>'+esc(poly.map(p=>p.x+', '+p.y).join('\n'))+'</textarea></label>':''),v=>{
 const name=v.name.trim();if(!name)throw new Error('Enter a room name.');
 const polygon=existing?v.vertices.split('\n').filter(x=>x.trim()).map(line=>{const xy=line.trim().split(/[ ,]+/);if(xy.length!==2)throw new Error('Enter one X, Y pair per line.');return {x:numeric(xy[0],-10000,10000,'X'),y:numeric(xy[1],-10000,10000,'Y')};}):poly;
 if(polygon.length<3||area(polygon)<.01)throw new Error('A usable room requires three or more corners.');
 const r={id,level:existing?.level??level,name,type:v.type,polygon,color:v.color};
 state.pending=[];state.selected={k:'rooms',id};commit(existing?'Edited room':'Added room',q=>{q.rooms=q.rooms.filter(x=>x.id!==id).concat(r)});
 },'Save room');
}
function selectedObject(){
 const s=state.selected;return [s,s?m[s.k]?.find?.(x=>x.id===s.id):null];
}
function editSelected(){
 const [s,r]=selectedObject();if(!r)return;
 if(s.k==='openings'){openingDialog(r,m.walls.find(w=>w.id===r.wall),r.kind,r.offset);return;}
 if(s.k==='furniture'||s.k==='stairs'){objectDialog(s.k,r,r);return;}
 if(s.k==='rooms'){roomDialog(r,r.polygon);return;}
 if(s.k==='paths'){
 dialog('Camera point','<div class="grid2">'+num('X (m)','x',r.x,-10000)+num('Y (m)','y',r.y,-10000)+'</div>',v=>commit('Edited camera point',q=>Object.assign(q.paths.find(p=>p.id===r.id),{x:numeric(v.x,-10000,10000,'X'),y:numeric(v.y,-10000,10000,'Y')})));return;
 }
 if(s.k==='walls'){
 dialog('Edit wall','<div class="grid2">'+num('Start X (m)','ax',r.a.x,-10000)+num('Start Y (m)','ay',r.a.y,-10000)+num('End X (m)','bx',r.b.x,-10000)+num('End Y (m)','by',r.b.y,-10000)+num('Thickness (m)','t',r.thickness,.02)+'<label>Wall finish<input type="color" name="color" value="'+esc(r.color??palettes[m.facade.style].wall)+'"></label></div>'+note('Attached openings retain their offset from the start. Recheck them if you change the wall length.'),v=>{
 const a={x:numeric(v.ax,-10000,10000,'X'),y:numeric(v.ay,-10000,10000,'Y')},b={x:numeric(v.bx,-10000,10000,'X'),y:numeric(v.by,-10000,10000,'Y')};
 if(length(a,b)<.06)throw new Error('A wall must be at least 60 mm long.');
 commit('Edited wall',q=>Object.assign(q.walls.find(w=>w.id===r.id),{a,b,thickness:numeric(v.t,.02,4,'Thickness'),color:v.color}));
 });}
}
function deleteSelected(){
 const [s,r]=selectedObject();if(!r)return;const suffix=s.k==='walls'?' Its attached openings will also be removed.':'';
 dialog('Delete selected object?',note('This creates a new revision. You can undo it.'+suffix),()=>{
 state.selected=null;
 commit('Deleted '+s.k,q=>{q[s.k]=q[s.k].filter(x=>x.id!==s.id);if(s.k==='walls')q.openings=q.openings.filter(x=>x.wall!==s.id);});},'Delete');
}
function guidesDialog(many){
 const src=m.source;
 const g=many?(src?.guides??[]).filter(g=>!state.layer||g.layer===state.layer):[src?.guides?.[Number(state.selected?.id)]].filter(Boolean);
 if(!g.length){notice('Select a guide first.',true);return;}
 if(g.length>550){notice('Select one smaller layer or trace the plan. Bulk import is capped at 550 guides.',true);return;}
 dialog(many?'Convert guide layer to walls':'Convert guide to wall',note('Use only verified wall centre lines. Do not convert both lines of a double-line wall or dimensions/furniture marks.')+num('Wall thickness (m)','t',state.wallThickness??'',.02)+'<label class="inline"><input type="checkbox" name="verify" required>I checked these '+g.length+' guide segment(s).</label>',v=>{
 const t=numeric(v.t,.02,4,'Thickness');state.wallThickness=t;const valid=g.filter(p=>length(p.a,p.b)>=.06);if(!valid.length)throw new Error('Selected guides are too short.');
 state.selected=null;
 commit('Converted source guides to '+valid.length+' wall(s)',q=>q.walls.push(...valid.map(p=>({id:uid(),level,a:p.a,b:p.b,thickness:t,color:null,provenance:{source:q.source.hash,layer:p.layer}}))));
 },'Convert guides');
}
function sourceScaleEvidence(){
 const s=m.source,e=s?.scaleEvidence;
 if(s?.type!=='dxf'||(s.level&&s.level!==level)||m.calibration?.verified||
 !e||!Number.isFinite(e.adjustment)||e.adjustment<.000001||e.adjustment>10000||
 !Number.isInteger(e.count)||e.count<4||!Array.isArray(e.examples)||!e.examples.length||
 !e.examples.slice(0,3).every(x=>typeof x?.label==='string'&&x.label.length<32&&Number.isFinite(x.metres)&&x.metres>0))return null;
 return e;
}
function drawScaleEvidence(e){
 return note(e.count+' written dimensions agree with this suggested scale. For example, '+e.examples.slice(0,3).map(x=>x.label+' = '+pretty(x.metres)+' m').join(', ')+'. Check them against the drawing before using it.');
}
function useSourceScaleEvidence(){
 const e=sourceScaleEvidence();if(!e)throw new Error('No drawing-based scale suggestion is available.');
 if(m.walls.some(x=>x.level===level)||m.rooms.some(x=>x.level===level)||m.furniture.some(x=>x.level===level)||m.stairs.some(x=>x.level===level)||m.paths.some(x=>x.level===level)){
 dialog('Calibrate an occupied level',note('Use two-point calibration to review the effect of changing dimensions on existing geometry.')+btn('Start two-point calibration','calFromDialog'));return;
 }
 dialog('Check the suggested scale',drawScaleEvidence(e)+'<label class="inline"><input type="checkbox" name="confirmed" required>I checked the drawing and accept these dimensions for this draft.</label>',()=>{
 const f=e.adjustment,pos=p=>({x:meters(p.x*f),y:meters(p.y*f)});
 state.pending=[];state.fit=null;state.calStep=0;state.buildPreview=null;
 commit('Confirmed scale from dimensions printed on the DXF',q=>{q.source.guides=q.source.guides.map(g=>({...g,a:pos(g.a),b:pos(g.b)}));q.calibration={verified:true,reference:e.examples[0].metres,factor:f,level,method:'Reviewed written DXF dimensions',evidenceCount:e.count};q.confirmation=true;});
 notice('Scale confirmed from written drawing dimensions.');
 },'Use suggested scale');
}
function scaleDialog(){
 const current=m.calibration,need=!!m.source&&!['demo'].includes(m.source.type),second=current?.secondDifference;
 const evidence=sourceScaleEvidence();
 if(evidence){dialog('The drawing suggests a different scale',drawScaleEvidence(evidence)+strip(btn('Review suggested scale','sourceScaleEvidence','primary')+btn('Calibrate manually','calFromDialog')));return;}
 const extra=need&&current?.verified?btn('Measure second reference','second'):'';const html=note(need?(current?.verified?'Scale is calibrated. Check the independent reference before confirming.':m.source.knownUnits?'DXF units are available; verify against your source.':'Calibrate this source with a known dimension first.'):'Confirm your manually entered dimensions. This is not a professional certification.')+(typeof second==='number'?note('Second reference differs by '+pretty(second)+' m. Confirm only if acceptable for this project.'):'')+extra;
 if(need&&!current?.verified&&!m.source.knownUnits){dialog('Scale confirmation',html+btn('Start calibration','calFromDialog'));return;}
 dialog('Confirm dimensions',html+num('Known reference (m)','reference',current?.reference??'',.001,'0.001')+'<label class="inline"><input type="checkbox" name="confirmed" required>I checked the source dimension and accept this scale for concept work.</label>',v=>{
 const a=numeric(v.reference,.001,10000,'Reference dimension');
 commit('Confirmed plan dimensions',q=>{q.calibration={...q.calibration,verified:true,reference:a,factor:q.calibration?.factor??1,method:q.calibration?.method??(need?'DXF unit review':'Manual dimensions')};q.confirmation=true;});},'Confirm scale');
}
function modalClose(){const d=document.querySelector('#dialog');if(d.open)d.close();}
function review(){
 const d=diagnostics(m),ap=approved();
 const html='<p class="hint">Approval applies only to revision '+m.rev+'. An edit creates a new revision and requires a new approval.</p>'+
 (d.blocker.length?'<div class="notice error"><strong>Before approval</strong><ul>'+d.blocker.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></div>':note(ap?'This revision is already approved.':'No automated blockers found.','good'))+
 (d.warning.length?'<div class="notice"><strong>Review notes</strong><ul>'+d.warning.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></div>':'')+
 (!ap&&!d.blocker.length?str('Reviewer name','reviewer')+str('Review notes (optional)','notes','',false)+'<label class="inline"><input required type="checkbox" name="approve">I reviewed the source, scale, walls, openings and proposed details for concept visualization.</label>':'');
 dialog('Review revision '+m.rev,html,ap||d.blocker.length?null:v=>{
 const name=v.reviewer.trim();if(!name)throw new Error('Enter a reviewer name.');
 m.approval={name,notes:v.notes.trim(),rev:m.rev,at:new Date().toISOString()};
 const stamp=toSnapshot(m);m.history=[stamp,...(m.history??[]).filter(x=>x.rev!==m.rev)].slice(0,12);
 m.audit=[{rev:m.rev,label:'Approved by '+name,at:m.approval.at},...(m.audit??[])].slice(0,80);
 persistence();render();notice('Revision '+m.rev+' approved.');
 },'Approve revision');
}
function history(){
 const a=m.audit??[],h=m.history??[];
 dialog('Revision history',(h.length?'<h3>Approved snapshots</h3>'+h.map(p=>strip('<small>Revision '+p.rev+' · '+esc(p.approval?.name??'Approved')+'</small><span class="spacer"></span>'+btn('Download','snapshot','','data-rev="'+p.rev+'"')+btn('Restore as draft','restore','','data-rev="'+p.rev+'"'))).join(''):'<small>No approved snapshots yet.</small>')+(a.length?'<h3>Audit trail</h3><div class="mini-list">'+a.map(x=>'<small>Rev '+esc(x.rev)+' · '+esc(x.label)+' · '+esc(new Date(x.at).toLocaleString())+'</small>').join('')+'</div>':''));
}
function projectDialog(){
 const people=[...state.projects.filter(x=>x.id!==m.id),m].sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
 dialog('Projects',note('Project data is private to this browser unless you export it. Use a backup to move devices.')+'<div class="mini-list">'+people.map(p=>btn(p.name+' · Rev '+p.rev,'openProject',p.id===m.id?'current':'','data-project="'+esc(p.id)+'"')).join('')+'</div>'+strip(btn('New project','new','primary')+btn('Rename project','rename')+btn('Open sample house','demo')+btn('Civil review sample','civilSample')+btn('Try sample PDF','samplePDF')+btn('Try sample DXF','sampleDXF')+btn('Try wall-face DXF','sampleWalls')+btn('Download backup','backup')));
}
async function filePicked(f){
 if(!f)return;
 if(f.size>25*1024*1024)throw new Error('Files are limited to 25 MB in this workspace.');
 const ext=f.name.split('.').at(-1)?.toLowerCase()??'';
 if(ext==='dwg')throw new Error('Native DWG import is not enabled. Export an ASCII DXF or vector PDF, or trace a PNG/JPG plan.');
 if(ext==='json'){
 const b=JSON.parse(await f.text());requireModel(b);
 const q={...toSnapshot(b),id:uid(),name:b.name,history:[],audit:[],approval:null,lastApproval:null,updatedAt:new Date().toISOString()};
 for(const k of ['source','facade','rateCards','calibration'])if(q[k]===undefined)q[k]=k==='rateCards'?{}:null;
 q.rateCards=q.rateCards&&typeof q.rateCards==='object'?q.rateCards:{};
 use(q);persistence();notice('Project imported as an unapproved copy.');return;
 }
 if(!['dxf','pdf','jpg','jpeg','png','webp'].includes(ext))throw new Error('Choose a DXF, PDF, JPG, PNG, WebP or a Bhaiva JSON backup.');
 const attached=m.source&&m.source.type!=='demo'||m.walls.length||m.rooms.length;
 const askPlace=async src=>{
 Object.assign(src,{name:f.name.slice(0,160),hash:await sourceHash(f),level});
 const finish=(separate)=>{
 if(separate){const p=blank(f.name.replace(/\.[^.]+$/,'').slice(0,85)||'Imported plan');use(p);src.level=level;}
 state.pdfFocus=null;clearPdfHints();state.fit=null;state.layer='';state.tab=state.buildChoosing?'Build from plan':'Plan';state.buildChoosing=false;state.buildPreview=null;state.buildForm=null;state.tool='select';state.guide=true;state.pending=[];state.selected=null;
 commit('Imported '+src.type.toUpperCase()+' source',q=>{q.source=src;q.calibration=null;q.confirmation=false;});
 notice('Source loaded. Confirm scale and review its guides before approval.');
 };
 if(attached){dialog('Attach plan source',note('Start a new project to keep your existing geometry untouched, or replace only the underlay in the current project.')+sel('Destination','destination',[['new','New project'],['this','Current project, replace underlay only']],'new'),v=>finish(v.destination==='new'),'Attach source');}
 else finish(false);
 };
 if(ext==='pdf'){
 let p;
 try{p=await pdfPages(f);
 if(p.pages===1){const src=await p.page(1);src.page=1;await p.close();await askPlace(src);return;}
 if(state.pdf)await state.pdf.close();state.pdf=p;
 dialog('Choose PDF page','<small>This file has '+p.pages+' pages. Choose the architectural floor-plan page.</small>'+num('Page number','page',1,1,1),async v=>{
 const i=numeric(v.page,1,p.pages,'Page');
 try{const src=await p.page(i);src.page=i;await p.close();state.pdf=null;modalClose();await askPlace(src);return false;}catch(e){state.pdf=null;await p.close().catch(()=>{});throw e;}
 },'Load page');
 }catch(e){await p?.close().catch(()=>{});throw e;}
 }else if(ext==='dxf'){
 await askPlace(await readDxf(f));
 }else await askPlace(await imageSource(f));
}
function exportName(ext,desc=''){return slug(m.name)+'-r'+m.rev+(desc?'-'+slug(desc):'')+'.'+ext;}
function downloadProject(p){download(JSON.stringify(p,null,2),slug(p.name)+'-r'+p.rev+'.bhaiva.json','application/json');}
function retain(blob,label,file,mime){
 const artifact={id:uid(),blob,label,file,mime,project:m.id,rev:m.rev};
 state.artifacts=[artifact,...state.artifacts].slice(0,16);
 download(blob,file,mime);return artifact;
}
const nextFrame=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
async function mediaJob(kind,options){
 if(state.job)throw new Error('Another media export is running.');
 const project=m.id,revision=m.rev,model=clone(m),name=m.name,ctl=new AbortController();
 const job={controller:ctl,progress:null,label:kind==='still'?'Rendering exterior still':kind==='panorama'?'Rendering panorama':'Recording walkthrough'};state.job=job;state.tab='Delivery';render();
 await nextFrame();
 const progress=t=>{job.progress=t;const p=document.querySelector('#job-progress');if(p)p.value=t;};
 try{
 let b,ext,label;
 if(kind==='still'){b=await still(model);ext='png';label='Exterior still';}
 if(kind==='panorama'){b=await panorama(model,options.path[0],options.eye);ext='png';label='360 panorama';}
 if(kind==='video'){b=await recordWalk(model,options.path,options.eye,options.duration,ctl.signal,progress);ext=b.type==='video/mp4'?'mp4':'webm';label='Walkthrough';}
 if(!b?.size)throw new Error('The renderer produced an empty file.');
 if(ctl.signal.aborted)return;
 const file=slug(name)+'-r'+revision+'-'+slug(label)+'.'+ext;
 state.artifacts=[{id:uid(),blob:b,label,file,mime:b.type,project,rev:revision},...state.artifacts].slice(0,16);
 download(b,file,b.type);
 notice(label+' exported as '+ext.toUpperCase()+'.');
 }catch(e){if(e.name!=='AbortError')notice(e.message??'Media export failed.',true);else notice('Export cancelled.');}
 finally{state.job=null;render();}
}
async function exportOutput(fmt){
 if(!approved()){notice('Approve this exact revision before generating deliverables.',true);return;}
 if(fmt==='csv'){retain(csv(m),'Quantity schedule',exportName('csv','schedule'),'text/csv;charset=utf-8');notice('Quantity schedule exported.');return;}
 if(fmt==='svg'){const [s,l]=sideOrder(m)[state.tab==='Elevations'?state.side:0];retain(elevationSvg(m,s,l),l+' elevation',exportName('svg',l),'image/svg+xml');notice(l+' elevation exported.');return;}
 if(fmt==='pdf'){retain(elevationPdf(m),'Elevation sheet',exportName('pdf','elevations'),'application/pdf');notice('Four-page elevation PDF exported.');return;}
 if(fmt==='glb'){const p=m.id,rev=m.rev,model=m,b=await glb(model);if(p!==m.id||rev!==m.rev)throw new Error('The revision changed during export. Try again.');retain(b,'GLB model',exportName('glb','house'),'model/gltf-binary');notice('GLB model exported.');return;}
 if(fmt==='still'){await mediaJob('still',{});return;}
 const l=active(),path=m.paths.filter(p=>p.level===l.id);
 if(fmt==='video'&&pathCheck(m,path))throw new Error(pathCheck(m,path));
 if(fmt==='panorama'&&(!path.length||!m.rooms.some(r=>r.level===l.id&&pointIn(path[0],r.polygon))))throw new Error('Set the first camera point inside a room for a panorama.');
 const hh=l.height??0;
 dialog(fmt==='video'?'Walkthrough export':'Panorama export','<small>'+esc(fmt==='video'?'The camera follows the reviewed path. Recording runs in real time; keep this tab open.':'The 360° view uses the first camera point of the active level.')+'</small>'+num('Eye height (m)','eye','',.1)+(fmt==='video'?num('Duration (seconds)','duration','',3,1):''),v=>{
 const eye=numeric(v.eye,.1,Math.min(2.4,hh-.03),'Eye height'),duration=fmt==='video'?numeric(v.duration,3,45,'Duration'):0;
 if(fmt==='video'&&pathCheck(m,path,eye))throw new Error(pathCheck(m,path,eye));
 modalClose();void mediaJob(fmt,{eye,duration,path});
 },'Generate '+(fmt==='video'?'video':'panorama'));
}

function setTool(tool){if(!toolNames[tool])return;state.tool=tool;state.pending=[];state.selected=null;if(tool!=='calibrate')state.calStep=0;render();}
function changeTab(t){if(!tabs.includes(t))return;state.tab=t;state.pending=[];state.selected=null;state.tool='select';render();}
async function command(name,b){
 if(name.startsWith('build')){await buildCommand(name,b);return;}
 if(name.startsWith('civil')){await civilCommand(name,b);return;}
 if(name.startsWith('server')){await serverCommand(name,b);return;}
 if(name==='tab'){changeTab(b.dataset.tab);return;}
 if(name==='tool'){setTool(b.dataset.tool);return;}
 if(name==='projects'){projectDialog();return;}
 if(name==='openProject'){
 const p=b.dataset.project===m.id?m:state.projects.find(x=>x.id===b.dataset.project);if(p){modalClose();use(clone(p));}return;
 }
 if(name==='new'||name==='rename'){
 dialog(name==='new'?'New project':'Rename project',str('Project name','name',name==='new'?'':m.name),v=>{
 const title=v.name.trim();if(!title)throw new Error('Enter a project name.');
 if(name==='new'){use(blank(title),'Build from plan');persistence();}else commit('Renamed project',q=>{q.name=title});
 },name==='new'?'Create project':'Save name');return;
 }
 if(['samplePDF','sampleDXF','sampleWalls','sampleReviewPDF'].includes(name)){
 modalClose();const file=name==='sampleReviewPDF'?'pdf-review-demo.pdf':name==='samplePDF'?'courtyard-vector.pdf':name==='sampleWalls'?'wall-faces.dxf':'courtyard-guides.dxf';
 const resp=await fetch('/samples/'+file);if(!resp.ok)throw new Error('Sample file could not load.');
 await filePicked(new File([await resp.blob()],file));return;
 }
 if(name==='demo'){modalClose();use(demo());persistence();return;}
 if(name==='import'){state.buildChoosing=false;modalClose();document.querySelector('#fileinput').click();return;}
 if(name==='level'||name==='addLevel'){levelDialog(name==='addLevel');return;}
 if(name==='confirmScale'){scaleDialog();return;}
 if(name==='sourceScaleEvidence'){modalClose();useSourceScaleEvidence();return;}
 if(name==='calFromDialog'||name==='second'){modalClose();state.tab='Plan';setTool('calibrate');state.calStep=name==='second'?2:1;notice(name==='second'?'Click two ends of a different reference dimension.':'Click two ends of the known dimension.');return;}
 if(name==='undo'){changeHistory(state.undos,state.redos,'Undo');return;}
 if(name==='redo'){changeHistory(state.redos,state.undos,'Redo');return;}
 if(name==='pdfSuggestWalls'){
 const src=pdfFocusSource();if(!src)return;
 const guides=currentGuides();if(guides.length>600){notice('Focus on a smaller part of the PDF before asking for suggestions.',true);return;}
 state.pdfWallHints=suggestPdfWalls(guides,src.width,!!m.confirmation&&!!m.calibration?.verified).filter(x=>!wallsOf(m,level).some(w=>w.provenance?.source===src.hash&&w.provenance?.guideIndexes?.join(',')===x.source.join(',')));
 state.pdfWallSelected=state.pdfWallHints.length?0:null;state.guide=true;setTool('select');return;
 }
 if(name==='pdfHintSelect'){const i=Number(b.dataset.choice);if(state.pdfWallHints?.[i]){state.pdfWallSelected=i;render();}return;}
 if(name==='pdfHintDismiss'){state.pdfWallHints?.splice(state.pdfWallSelected,1);state.pdfWallSelected=state.pdfWallHints?.length?0:null;render();return;}
 if(name==='pdfHintClear'){clearPdfHints();render();return;}
 if(name==='pdfHintAdd'){
 const src=pdfFocusSource(),h=state.pdfWallHints?.[state.pdfWallSelected],l=active();
 if(!src||!h||!m.confirmation||!m.calibration?.verified||!l.height||!l.slab)throw new Error('Confirm scale and enter the level dimensions first.');
 const i=state.pdfWallSelected;
 dialog('Review suggested wall',note('The two orange lines were matched by shape. Confirm that they are opposite faces of the same wall on the source drawing.')+
 num('Wall thickness (m)','thickness',meters(h.thickness),.02,'.001')+'<label class="inline"><input type="checkbox" name="checkedWall" required>I checked these lines on the original drawing.</label>',v=>{
 const thickness=numeric(v.thickness,.02,3,'Wall thickness'),id=uid();
 state.pdfWallHints.splice(i,1);state.pdfWallSelected=state.pdfWallHints.length?0:null;state.selected={k:'walls',id};
 commit('Added a reviewed PDF wall',q=>q.walls.push({id,level,a:h.a,b:h.b,thickness,color:null,provenance:{source:src.hash,page:src.page,guideIndexes:h.source,method:'reviewed PDF parallel faces'}}));
 },'Add wall');return;
 }
 if(name==='pdfDoorStart'){
 if(!pdfFocusSource())return;
 if(!m.confirmation||!m.calibration?.verified||!wallsOf(m,level).length){notice('Confirm the scale and draft the wall before marking a doorway.',true);return;}
 setTool('pdfDoor');document.querySelector('#plan-drawing')?.scrollIntoView({block:'nearest'});return;
 }
 if(name==='pdfFocusStart'){if(!pdfFocusSource())return;state.pdfFocus=null;clearPdfHints();state.fit=null;state.guide=true;state.tab='Plan';setTool('focusPdf');document.querySelector('#plan-drawing')?.scrollIntoView({block:'nearest'});return;}
 if(name==='pdfFocusClear'||name==='pdfFocusCancel'){state.pdfFocus=null;clearPdfHints();state.fit=null;setTool('select');return;}
 if(name==='fit'){state.fit=null;render();return;}
 if(name==='zoomout'||name==='zoomin'){const a=state.fit??fit(),s=name==='zoomin'?.72:1.38;if(a.w*s<.35||a.w*s>3000)return;state.fit={x:a.x+a.w*(1-s)/2,y:a.y+a.h*(1-s)/2,w:a.w*s,h:a.h*s};render();return;}
 if(name==='pick'){select(b.dataset.k,b.dataset.id);return;}
 if(name==='edit'){editSelected();return;}
 if(name==='delete'){deleteSelected();return;}
 if(name==='guideone'||name==='guidemany'){guidesDialog(name==='guidemany');return;}
 if(name==='finishRoom'){roomDialog(null,state.pending.slice());return;}
 if(name==='confirmOutlines'){dialog('Confirm room outlines',note('Compare every room outline to the updated walls. If the shape changed, redraw the room or use Find rooms instead.'),()=>commit('Reviewed room outlines',q=>q.roomsStale=false),'Confirm outlines');return;}
 if(name==='detect'){
 const p=detectRooms(wallsOf(m,level));if(!p.length){notice('No enclosed room found. Close wall gaps or draw a room polygon.',true);return;}
 const was=m.rooms.some(x=>x.level===level);
 dialog('Apply room detection?',note(p.length+' room polygon(s) found. Review their boundaries, labels and floor areas.'+(was?' Existing room labels and finishes on this level will be replaced.':'')),()=>commit('Detected '+p.length+' rooms',q=>{q.rooms=q.rooms.filter(x=>x.level!==level).concat(p.map((polygon,i)=>({id:uid(),level,polygon,type:'Other',name:'Room '+(i+1),color:null})));q.roomsStale=false;}),'Apply rooms');return;
 }
 if(name==='auto'){
 if(!m.rooms.some(x=>x.level===level)){notice('Draw or find rooms first.',true);return;}
 const a=autoFurnish(m,level);
 if(!a.items.length){notice('No clear placements are available. Review the room shapes and door clearances.',true);return;}
 dialog('Review suggested placement',note(a.items.length+' item(s) can be placed without the modeled overlaps.')+a.items.map(o=>'<small>'+esc(o.name)+'</small>').join('')+(a.failed.length?note('No clear placement: '+a.failed.join(', ')):''),()=>commit('Applied furniture suggestion',q=>q.furniture.push(...a.items)),'Apply placement');return;
 }
 if(name==='reset'){view?.reset();return;}
 if(name==='walkPreview'){const path=m.paths.filter(p=>p.level===level),issue=pathCheck(m,path);if(issue)throw new Error(issue);dialog('Preview walkthrough',num('Eye height (m)','eye','',.1),v=>{const eye=numeric(v.eye,.1,Math.min(2.4,(active().height??0)-.03),'Eye height');if(!view)throw new Error('3D view unavailable.');view.play(path,eye,()=>notice('Walkthrough preview ended.'));},'Play');return;}
 if(name==='side'){state.side=Number(b.dataset.side);render();return;}
 if(name==='palette'){if(b.dataset.style!==m.facade.style)commit('Changed material palette',q=>{q.facade.style=b.dataset.style});return;}
 if(name==='review'){review();return;}
 if(name==='history'){history();return;}
 if(name==='snapshot'||name==='restore'){
 const p=m.history?.find(x=>x.rev===Number(b.dataset.rev));if(!p)return;
 if(name==='snapshot'){downloadProject(p);return;}
 modalClose();dialog('Restore revision '+p.rev+'?',note('This creates a new unapproved draft and keeps the previous approved snapshots.'),()=>{
 state.fit=null;state.selected=null;state.pending=[];level=p.levels[0].id;
 commit('Restored snapshot '+p.rev,q=>{const keep={history:q.history,audit:q.audit,lastApproval:q.lastApproval};Object.assign(q,clone(p),keep);});
 },'Restore as draft');return;
 }
 if(name==='rate'){
 const key=b.dataset.key,r=(m.rateCards??{})[key]??{},p=quantities(m).find(o=>o.key===key);
 if(!p)return;
 dialog('Rate for '+p.name,'<div class="grid2">'+num('Unit rate','value',r.value??'',0)+str('Currency code','currency',r.currency??'')+str('Rate source','source',r.source??'')+'<label>Rate date<input name="date" type="date" value="'+esc(r.date??'')+'" required></label></div>'+note('Use a verified rate. This remains an indicative material subtotal.'),v=>{
 const currency=v.currency.toUpperCase().trim();if(!/^[A-Z]{3}$/.test(currency))throw new Error('Use a three-letter currency code, such as INR.');
 if(!v.source.trim())throw new Error('Enter the source of the rate.');
 commit('Set dated rate for '+p.name,q=>{q.rateCards={...q.rateCards,[key]:{value:numeric(v.value,0,1e9,'Rate'),source:v.source.trim(),currency,date:v.date}}});
 },'Save rate');return;
 }
 if(name==='waste'){dialog('Flooring wastage',num('Wastage (%)','value',m.waste??0,0)+note('Applies to purchase quantity, not modeled area.'),v=>commit('Set flooring wastage',q=>q.waste=numeric(v.value,0,100,'Wastage')),'Save wastage');return;}
 if(name==='backup'){downloadProject(m);notice('Project backup exported.');return;}
 if(name==='camera'){state.tab='Plan';setTool('path');return;}
 if(name==='clearPath'){dialog('Clear the route on '+active().name+'?',note('The model and routes on other levels will not change.'),()=>commit('Cleared camera route',q=>q.paths=q.paths.filter(p=>p.level!==level)),'Clear route');return;}
 if(name==='cancelJob'){state.job?.controller.abort();notice('Cancel requested.');return;}
 if(name==='artifact'){const a=state.artifacts.find(x=>x.id===b.dataset.art&&x.project===m.id);if(a)download(a.blob,a.file,a.mime);return;}
 if(name==='export'){await exportOutput(b.dataset.fmt);return;}
}
function bind(){
 app.addEventListener('click',e=>{
 const b=e.target.closest('button[data-do]');
 if(b){e.preventDefault();void command(b.dataset.do,b).catch(err=>notice(err.message??'Action failed.',true));return;}
 const sheet=e.target.closest('svg[data-sheet]');if(sheet){try{sheetPoint(sheet,e);}catch(err){notice(err.message??'Unable to place point.',true);}return;}
 const art=e.target.closest('#plan-drawing');if(art){try{pClick({button:e.button,currentTarget:art,target:e.target,clientX:e.clientX,clientY:e.clientY});}catch(err){notice(err.message??'Unable to edit.',true);}}
 });
 app.addEventListener('change',e=>{
 const t=e.target;
 if(t.id==='sheet-file'){const f=t.files[0],slot=state.sheetSlot;t.value='';if(f&&slot)void civilSheetFile(slot,f).catch(e=>notice(e.message??'Sheet could not load.',true));return;}
 if(t.id==='fileinput'){const f=t.files[0];t.value='';if(f){notice('Reading '+f.name+'…');void filePicked(f).catch(err=>notice(err.message??'Import failed.',true));}return;}
 if(t.id==='level-choice'){level=t.value;clearPdfHints();state.buildPreview=null;state.fit=null;state.pending=[];state.selected=null;render();return;}
 if(['snap','guides','cut','all'].includes(t.id)){state[t.id==='guides'?'guide':t.id]=t.checked;render();return;}
 if(t.name==='units'&&['m','ft'].includes(t.value)){m.units=t.value;persistence();render();return;}
 if(t.name==='front'&&['North','East','South','West'].includes(t.value)){commit('Changed front orientation',q=>q.front=t.value);return;}
 if(t.name==='civilBaseline'){state.baseline=Number(t.value)||null;render();return;}
 if(t.name==='layer'){state.layer=t.value;render();return;}
 if(t.name==='asset'){state.asset=t.value;return;}
 });
 app.addEventListener('submit',e=>{
 if(e.target.id==='plan-build-form'){e.preventDefault();const v=Object.fromEntries(new FormData(e.target));try{planBuildSubmit(v);}catch(err){notice(err.message,true);}return;}
 if(e.target.id==='plan-room-types'){e.preventDefault();const vals=Object.fromEntries(new FormData(e.target));try{saveBuildRoomTypes(vals);}catch(err){notice(err.message,true);}return;}
 if(e.target.id==='sheet-review-form'){e.preventDefault();const v=Object.fromEntries(new FormData(e.target));try{saveSheetJob({...m.sheetReview,referenceMetres:numeric(v.reference,.001,10000,'Reference length'),toleranceMm:numeric(v.tolerance,0,1000,'Tolerance')});notice('Alignment reference and tolerance saved.');}catch(err){notice(err.message,true);}return;}
 if(e.target.id!=='facade-form')return;e.preventDefault();
 const v=Object.fromEntries(new FormData(e.target));try{commit('Updated proposed façade',q=>{for(const k of ['parapet','roof','porch','balcony'])q.facade[k]=numeric(v[k],0,30,k);q.facade.screen=v.screen==='on';});notice('Façade saved for review.');}catch(err){notice(err.message,true);}
 });
 document.addEventListener('keydown',e=>{
 if(e.target.matches('input,select,textarea')||document.querySelector('#dialog').open)return;
 if(e.key==='Escape'){state.pending=[];state.selected=null;state.tool='select';render();return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)changeHistory(state.redos,state.undos,'Redo');else changeHistory(state.undos,state.redos,'Undo');}
 if(e.key==='Delete')deleteSelected();
 });
 app.addEventListener('close',e=>{if(e.target.id==='dialog'&&state.pdf){void state.pdf.close();state.pdf=null;}if(e.target.id==='dialog'&&state.sheetPdf){void state.sheetPdf.close();state.sheetPdf=null;}},true);
}
async function init(){
 shell();bind();
 void remote('/status').then(r=>{if(r.available){state.remote=r;render();}}).catch(()=>{});
 try{
 state.projects=(await getProjects()).flatMap(p=>{try{return [requireModel(p)]}catch{return []}});
 const id=localStorage.getItem('bhaivaActive');
 use(state.projects.find(p=>p.id===id)??state.projects[0]??blank(),'Build from plan');
 if(!state.projects.length)persistence();
 }catch(e){use(demo());notice('Browser storage is unavailable. Work will not persist without a backup.',true);}
}
void init();
async function remote(p,method='GET',body,extra={}){
 const response=await fetch('/api'+p,{method,credentials:'same-origin',cache:'no-store',headers:{...extra,...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 if(!String(response.headers.get('content-type')).includes('application/json'))throw new Error('The self-hosted API is not available here.');
 const x=await response.json();
 if(!response.ok)throw new Error(x.error??'Server request failed.');
 return x;
}
async function serverCommand(name,b){
 if(name==='serverWorkspace'){
 if(!state.remote?.user){
 dialog('Sign in to server workspace',str('Workspace name','name')+'<label>Access key<input type="password" name="key" autocomplete="current-password" minlength="24" required></label>'+note('Sign-in does not upload local projects.'),async v=>{
 const r=await remote('/session','POST',v);state.remote={available:true,user:r.user};modalClose();render();await serverCommand('serverWorkspace');return false;
 },'Sign in');return;
 }
 const projects=await remote('/projects');
 for(const p of projects)if(!state.tags.has(p.id))state.tags.set(p.id,null);
 dialog('Server workspace',note('Signed in as '+state.remote.user+'. Your private browser copy is not uploaded unless you choose Save to server.')+strip(btn('Save to server','serverSave','primary')+btn('Create download link','serverShare','',''+(approved()?'':'disabled'))+btn('Sign out','serverOut'))+'<h3>Server projects</h3>'+(projects.length?'<div class="mini-list">'+projects.map(p=>btn(p.name+' · Rev '+p.rev,'serverOpen','','data-project="'+esc(p.id)+'"')).join('')+'</div>':'<small>No projects saved to the server.</small>'));return;
 }
 if(name==='serverSave'){
 const x=state.tags.get(m.id);if(x===null)throw new Error('A server copy already exists. Open it before saving changes, or create a separate project.');
 const r=await remote('/projects/'+m.id,'PUT',m,x?{'If-Match':'"'+x+'"'}:{'If-None-Match':'*'});
 state.tags.set(m.id,r.version);notice('Revision '+r.revision+' saved to the server.');return;
 }
 if(name==='serverOpen'){
 const r=await remote('/projects/'+b.dataset.project);requireModel(r.model);state.tags.set(b.dataset.project,r.tag);
 dialog('Open the server copy?',note('This will replace the browser copy of this same project. Download a backup first if it has unsaved differences.')+btn('Download current backup','backup'),()=>{
 modalClose();use(r.model);persistence();notice('Opened server revision '+r.model.rev+'.');
 },'Open server copy');return;
 }
 if(name==='serverOut'){await remote('/session','DELETE');state.remote={available:true,user:null};state.tags.clear();modalClose();render();notice('Signed out of the server. Browser projects remain on this device.');return;}
 if(name==='serverShare'){
 if(!approved())throw new Error('Approve the revision before sharing.');
 dialog('Create a time-limited download link',note('Anyone with the link can download this concept model until it expires. The original upload and audit history are excluded. No message is sent.')+num('Expiry (hours)','hours','',1,1),async v=>{
 const r=await remote('/projects/'+m.id+'/share','POST',{rev:m.rev,hours:numeric(v.hours,1,168,'Expiry')});const u=new URL(r.url);
 if(!['https:','http:'].includes(u.protocol)||u.origin!==location.origin)throw new Error('The server returned an unexpected share origin.');
 dialog('Download link ready',str('Copy this link','url',u.toString(),false)+note('Expires '+new Date(r.expires).toLocaleString()+'.'));
 return false;
 },'Create link');return;
 }
}

function civilBaseline(){
 const choices=(m.history??[]).filter(p=>p.id===m.id&&p.rev<m.rev&&p.approval?.rev===p.rev).sort((a,b)=>b.rev-a.rev);
 return choices.find(p=>p.rev===state.baseline)??choices[0]??null;
}
const civilNumber=n=>Number.isFinite(n)?String(Math.round(n*1000)/1000):'—';
function civilView(f){
 const checks=checksFor(m),rows=auditTakeoff(m),baselines=(m.history??[]).filter(p=>p.id===m.id&&p.rev<m.rev&&p.approval?.rev===p.rev).sort((a,b)=>b.rev-a.rev);
 const baseline=civilBaseline(),delta=revisionDelta(baseline,m),draft=!approved(), pane=state.civilPane;
 const risky=checks.filter(c=>c.status!=='Within tolerance').length;
 const countBar='<div class="civil-summary"><div><small>Dimension checks</small><strong>'+checks.length+'</strong></div><div><small>Need attention</small><strong class="'+(risky?'error-text':'')+'">'+risky+'</strong></div><div><small>Takeoff rows</small><strong>'+rows.length+'</strong></div><div><small>Changed objects</small><strong>'+(delta?.changes.length??'—')+'</strong></div></div>';
 const panes='<div class="toolstrip" aria-label="Civil review sections">'+['Checks','Takeoff','Changes','Sheet overlay'].map(t=>btn(t,'civilPane',t===pane?'current':'','data-pane="'+t+'" aria-pressed="'+(t===pane)+'"')).join('')+'</div>';
 const d=m.source?.dimensionLabels??[];
 const checkContent=section('<div class="row"><div><h3>Wall dimension checks</h3><small>Compare a written centerline distance with the current modeled wall. Checks follow wall edits.</small></div><span class="spacer"></span>'+btn('Add dimension check','civilCheck','primary')+'</div>'+
 (d.length?'<details><summary class="hint">Printed PDF candidates ('+d.length+')</summary><div class="civil-inline">'+d.slice(0,18).map((k,i)=>btn(k.label,'civilCheck','','data-candidate="'+i+'"')).join('')+'</div><small>Confirm the label and wall yourself. The app does not infer which wall a label belongs to.</small></details>':'')+
 (!checks.length?note('No checks recorded. Add a written dimension from the plan. Scanned or unitless labels need manual entry.'):''))
 +(checks.length?'<div class="table-wrap"><table><thead><tr><th>Source evidence</th><th>Written</th><th>Modeled</th><th>Delta</th><th>Review</th><th>Actions</th></tr></thead><tbody>'+checks.map(c=>'<tr><td><strong>'+esc(c.label)+'</strong><br><small>'+esc(c.source)+'</small></td><td>'+civilNumber(c.expected)+' m</td><td>'+civilNumber(c.modeled)+(c.modeled!==null?' m':'')+'</td><td>'+civilNumber(c.differenceMm)+(c.differenceMm!==null?' mm':'')+'<br><small>±'+civilNumber(c.toleranceMm)+' mm</small></td><td>'+pill(c.status,c.status==='Within tolerance')+'</td><td>'+btn('Edit','civilCheck','','data-check="'+esc(c.id)+'"')+(c.modeled!==null?btn('Show wall','civilLocate','','data-wall="'+esc(c.wall)+'"'):'')+'</td></tr>').join('')+'</tbody></table></div>':'');
 const takeoff=section('<div class="row"><div><h3>Element takeoff</h3><small>Gross wall face less modeled openings. Room areas follow modeled polygons.</small></div><span class="spacer"></span>'+btn('Download takeoff CSV','civilTakeoff','primary')+'</div>'+
 summaries(rows).map(r=>note(r.level+': '+civilNumber(r.wallLength)+' m walls · '+civilNumber(r.wallNet)+' m² known wall face · '+civilNumber(r.roomNet)+' m² known room polygons'+(r.missingWall||r.missingRoom?' (partial: '+(r.missingWall+r.missingRoom)+' row(s) incomplete)':''),r.missingWall||r.missingRoom?'':'good')).join('')+
 (!rows.length?note('No modeled walls or rooms yet.'):''))
 +(rows.length?'<div class="table-wrap"><table><thead><tr><th>Element</th><th>Length</th><th>Gross</th><th>Openings</th><th>Net area</th><th>Basis</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+(r.kind==='Wall'?btn(r.name,'civilLocate','','data-wall="'+esc(r.id)+'"'):esc(r.name))+'<br><small>'+esc(r.level)+'</small></td><td>'+civilNumber(r.length)+'</td><td>'+civilNumber(r.gross)+'</td><td>'+civilNumber(r.deduction)+'</td><td>'+civilNumber(r.net)+'</td><td><small>'+esc(r.source)+'<br>'+esc(r.status)+'</small></td></tr>').join('')+'</tbody></table></div>':'');
 const changes=section('<div class="row"><div><h3>Compare modeled revisions</h3><small>Stable object IDs only. This is not automatic alignment of two independently imported PDFs.</small></div><span class="spacer"></span>'+(delta?btn('Show plan overlay','civilOverlay')+btn('Download change CSV','civilChangeCsv','primary'):'')+'</div>'+
 (delta?sel('Compare against','civilBaseline',baselines.map(p=>[p.rev,'Approved revision '+p.rev]),baseline.rev)+note(delta.changes.length+' object change(s) and '+delta.quantities.length+' changed quantity row(s) from revision '+delta.from+' to '+delta.to+'.',delta.changes.length?'':'good'):note('Approve a baseline, then make an edit to compare revisions. The civil sample includes a synthetic baseline.')))
 +(delta?.changes.length?'<div class="table-wrap"><table><thead><tr><th>Object</th><th>Change</th><th>Fields</th></tr></thead><tbody>'+delta.changes.map(c=>'<tr><td>'+esc(c.name)+(c.id?' <small>'+esc(c.id.slice(0,7))+'</small>':'')+'</td><td>'+esc(c.change)+'</td><td>'+esc(c.fields.join(', ')||'—')+'</td></tr>').join('')+'</tbody></table></div>':'')
 +(delta?.quantities.length?'<div class="table-wrap"><table><thead><tr><th>Quantity row</th><th>Before m²</th><th>Now m²</th><th>Delta m²</th></tr></thead><tbody>'+delta.quantities.map(q=>'<tr><td>'+esc(q.after?.name??q.before?.name)+'</td><td>'+civilNumber(q.before?.net)+'</td><td>'+civilNumber(q.after?.net)+'</td><td>'+civilNumber(q.delta)+'</td></tr>').join('')+'</tbody></table></div>':'');
 f.innerHTML='<div class="layout"><article class="panel">'+title('Civil review',pill(draft?'Draft quantities':'Reviewed revision',!draft))+countBar+panes+(pane==='Takeoff'?takeoff:pane==='Changes'?changes:pane==='Sheet overlay'?sheetView():checkContent)+'</article>'+
 card('Review packet',section(btn('Download review PDF','civilPdf','primary')+btn('IFC handoff','civilIFC')+btn('Review and approve','review')+note(draft?'This revision is a draft. Unresolved or out-of-tolerance wall checks block approval.':'Approval applies to this exact modeled revision, not to construction. ',draft?'':'good'))+
 section('<h3>Measurement scope</h3><small>Wall centerline lengths are in metres; takeoff areas are in m². Net wall quantity is for <strong>one face</strong>. No junction deductions, wall layers, voids, local measurement rules, rates, or waste are inferred.</small>')+
 section('<h3>Try a revision</h3><small>The synthetic sample widens one window and includes a 50 mm discrepancy. No client file is used.</small>'+btn('Open civil review sample','civilSample')))+'</div>';
}
function pill(txt,ok){return '<span class="badge '+(ok?'ok':'')+'">'+esc(txt)+'</span>';}
async function civilCommand(name,b){
 if(name.startsWith('civilSheet')){await civilSheetCommand(name,b);return;}
 if(name==='civilGuessWalls'){
 const src=m.source,layer=state.layer;if(!src||!layer)throw new Error('Choose one layer containing wall faces first.');
 const guides=src.guides.filter(g=>g.layer===layer);
 if(guides.length<2)throw new Error('This layer has fewer than two guide segments.');
 dialog('Find matching wall faces',note('Preview pairs on a single, verified wall-face layer. Only unique, near-parallel, endpoint-aligned pairs are proposed. Do not use this on a dimension, hatch or symbols layer.')+
 '<div class="grid2">'+num('Minimum wall width (m)','min','',.025,'0.001')+num('Maximum wall width (m)','max','',.025,'0.001')+num('Max endpoint offset (m)','end','',.001,'0.001')+num('Max angular deviation (degrees)','angle','',.01)+'</div>',v=>{
 const match=wallFacePairs(guides,{minWidth:numeric(v.min,.025,2,'Minimum width'),maxWidth:numeric(v.max,.025,2,'Maximum width'),endTolerance:numeric(v.end,.001,.5,'Endpoint offset'),angleTolerance:numeric(v.angle,.01,3,'Angular deviation')});
 dialog('Review CAD wall candidates',note(match.accepted.length+' unique pair(s); '+match.ambiguous+' ambiguous segments and '+match.unmatched+' unmatched segments remain as guides.')+(match.accepted.length?'<div class="mini-list">'+match.accepted.map((x,i)=>'<small>Wall '+(i+1)+' · '+civilNumber(length(x.a,x.b))+' m · '+civilNumber(x.thickness)+' m face separation</small>').join('')+'</div><label class="inline"><input type="checkbox" required name="verify">I verified this layer contains wall faces and will review the drafted centerlines.</label>':''),match.accepted.length?()=>{
 const target=active().id;
 commit('Converted source guides to paired-face walls',q=>q.walls.push(...match.accepted.map(x=>({...x,id:uid(),level:target,color:null,provenance:{source:src.hash,layer,method:'Unique paired wall faces'}}))));
 }:null,'Add as draft walls');
 return false;
 },'Analyze layer');
 return;
 }
 if(name==='civilPane'){state.civilPane=b.dataset.pane;render();return;}
 if(name==='civilSample'){modalClose();use(civilExample(),'Civil review');persistence();return;}
 if(name==='civilLocate'){
 const w=m.walls.find(w=>w.id===b.dataset.wall);if(!w)throw new Error('Wall not found on this revision.');
 state.reviewOverlay=false;level=w.level;state.tab='Plan';state.fit=null;state.tool='select';select('walls',w.id);return;
 }
 if(name==='civilOverlay'){
 const diff=revisionDelta(civilBaseline(),m);
 if(!diff?.changes.some(c=>['walls','openings'].includes(c.kind))){notice('No walls or openings changed. Check the object and quantity tables for other changes.');return;}
 const first=diff.changes.find(c=>['walls','openings'].includes(c.kind)&&m.levels.some(l=>l.id===c.level));if(first)level=first.level;
 state.reviewOverlay=true;state.fit=null;state.tab='Plan';state.pending=[];state.selected=null;state.tool='select';render();return;
 }
 if(name==='civilCheck'){
 const cur=(m.dimensionChecks??[]).find(x=>x.id===b.dataset.check);
 const candidate=m.source?.dimensionLabels?.[Number(b.dataset.candidate)];
 if(!m.walls.length)throw new Error('Add or import a wall before recording a check.');
 const choices=m.levels.flatMap(l=>m.walls.filter(w=>w.level===l.id).map((w,i)=>[w.id,l.name+' / Wall '+(i+1)+' ('+civilNumber(length(w.a,w.b))+' m)']));
 if(cur&&!choices.some(x=>x[0]===cur.wall))choices.push([cur.wall,'Missing wall']);
 const evidence=cur?.source??(candidate?m.source.name+(m.source.page?' / Page '+m.source.page:'')+' / Printed label':'');
 dialog(cur?'Edit dimension check':'Add dimension check',
 sel('Modeled wall','wall',choices,cur?.wall??state.selected?.id??choices[0][0])+str('Written centerline dimension (with unit)','label',cur?.label??candidate?.label??'')+
 str('Source / page / detail','evidence',evidence)+num('Allowed difference (mm)','tolerance',cur?.toleranceMm??'',0,'0.001')+
 note("Examples: 3500 mm, 3.50 m, 12 ft, or 12’ 6”. Unitless or compound dimensions are not guessed. Use the same centerline basis.")+
 (cur?btn('Remove this check','civilRemove','danger','data-check="'+esc(cur.id)+'"'):''),
 v=>{
 const expected=parseDimension(v.label),source=v.evidence.trim();if(expected===null||expected<=.001)throw new Error('Enter a positive dimension with an explicit unit.');
 if(!source)throw new Error('Provide a source reference for this check.');
 if(!m.walls.some(w=>w.id===v.wall))throw new Error('Select a wall currently in the model.');
 const c={id:cur?.id??uid(),wall:v.wall,label:v.label.trim(),source,expected,toleranceMm:numeric(v.tolerance,0,1000,'Tolerance')};
 commit(cur?'Edited dimension check':'Recorded dimension check',q=>q.dimensionChecks=(q.dimensionChecks??[]).filter(v=>v.id!==c.id).concat(c));
 const current=checksFor(m).find(v=>v.id===c.id);notice('Check: '+current.status+(current.differenceMm===null?'':', '+civilNumber(current.differenceMm)+' mm difference.'));
 },'Save check');return;
 }
 if(name==='civilRemove'){
 const id=b.dataset.check;
 dialog('Remove dimension check?',note('This changes the review record and creates a new draft revision.'),()=>commit('Removed dimension check',q=>q.dimensionChecks=(q.dimensionChecks??[]).filter(c=>c.id!==id)),'Remove check');return;
 }
 if(name==='civilIFC'){
 dialog('IFC handoff',note(approved()?'Download this approved model and run the included IfcOpenShell export tool.':'Approve the current geometry first. IFC export refuses unapproved models.')+
 '<small>Offline IFC4 exporter: walls, doors, windows, openings and room floor slabs. The private site does not run Python. See the source bundle README for setup.</small>'+
 '<code>python tools/export-ifc.py approved.bhaiva.json project.ifc</code>'+(approved()?btn('Download approved model','backup','primary'):''));
 return;
 }
 if(name==='civilTakeoff'){retain(civilCsv(m),'Civil takeoff',exportName('csv','civil-takeoff'),'text/csv;charset=utf-8');notice('Takeoff CSV exported.');return;}
 if(name==='civilChangeCsv'){const d=revisionDelta(civilBaseline(),m);if(!d)throw new Error('No earlier approved revision to compare.');retain(changeCsv(m,d),'Revision comparison',exportName('csv','revision-comparison'),'text/csv;charset=utf-8');notice('Revision CSV exported.');return;}
 if(name==='civilPdf'){const v=m.rev;const blob=await civilReviewPdf(m,civilBaseline());if(v!==m.rev)throw new Error('The revision changed during export.');retain(blob,'Civil review',exportName('pdf','civil-review'),'application/pdf');notice('Civil review PDF exported.');}
}

const tInts={prior:['#a02c36',[.64,.14,.17]],revised:['#057566',[.015,.4,.31]]};
function sheetSourceMarkup(source,slot,native=false){
 const [ink]=tInts[slot];
 if(!source)return '';
 if(source.image)return svg('image',{href:source.image,x:source.x,y:source.y,width:source.width,height:source.height,...(native?{}:{filter:'url(#tint-'+slot+')'})});
 const b=sheetBounds(source),th=Math.max(b.w,b.h)*.0028;
 return source.guides.map(g=>svg('line',{x1:g.a.x,y1:g.a.y,x2:g.b.x,y2:g.b.y,stroke:native?'#48635b':ink,'stroke-width':th})).join('');
}
function sheetSubset(row,name){
 const src=row?.source;
 if(!src)return '<div class="sheet-empty">No '+(name==='prior'?'original':'revised')+' drawing loaded.</div>';
 const b=sheetBounds(src),pad=Math.max(b.w,b.h)*.055,d=pad*.34;
 const marks=(row.anchors??[]).map((p,i)=>svg('circle',{cx:p.x,cy:p.y,r:d,fill:tInts[name][0],stroke:'white','stroke-width':d*.24})+
 svg('text',{x:p.x+d*1.35,y:p.y-d*.55,'font-size':pad*.72,'font-family':'system-ui',fill:'#183b34','font-weight':700},String(i+1))).join('');
 return svg('svg',{viewBox:[b.x-pad,b.y-pad,b.w+2*pad,b.h+2*pad].join(' '),role:'img','aria-label':name==='prior'?'Original drawing; click to mark anchors':'Revised drawing; click to mark anchors','data-sheet':name,tabindex:0},sheetSourceMarkup(src,name,true)+marks);
}
function sheetOverlay(job,alignment,vis='both'){
 const t=alignment.transform;if(!t)return '';
 const a=sheetBounds(job.prior.source),b=sheetBounds(job.revised.source,t),x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.max(a.x+a.w,b.x+b.w)-x,h=Math.max(a.y+a.h,b.y+b.h)-y,p=Math.max(w,h)*.08;
 const matrix='matrix('+[t.a,t.b,t.c,t.d,t.e,t.f].map(x=>Number(x.toFixed(7))).join(' ')+')';
 const filters=Object.entries(tInts).map(([key,[_rgb,r]])=>'<filter id="tint-'+key+'" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 '+r[0]+' 0 0 0 0 '+r[1]+' 0 0 0 0 '+r[2]+' -0.2126 -0.7152 -0.0722 0 1"/></filter>').join('');
 const attrs={xmlns:'http://www.w3.org/2000/svg',viewBox:[x-p,y-p,w+p*2,h+p*2.45].join(' '),role:'img','aria-label':'Aligned sheet overlay'};
 const fs=Math.max(w,h)*.018;
 return svg('svg',attrs,'<defs>'+filters+'</defs>'+svg('rect',{x:x-p,y:y-p,width:w+2*p,height:h+p*2.45,fill:'#fff'})+
 (vis==='revised'?'':svg('g',{opacity:vis==='both'?'.72':'1'},sheetSourceMarkup(job.prior.source,'prior')))+
 (vis==='prior'?'':svg('g',{transform:matrix,opacity:vis==='both'?'.72':'1'},sheetSourceMarkup(job.revised.source,'revised')))+
 svg('text',{x,y:y+h+p*.88,'font-size':fs,'font-family':'system-ui',fill:'#26473f'},esc('Original red · Revised teal · '+alignment.state+(alignment.errorMm!==undefined?' ('+civilNumber(alignment.errorMm)+' mm at the check point)':''))));
}
function sheetView(){
 const job=m.sheetReview??{},A=evaluateAlignment(job);
 const col=(slot,label)=>{
 const e=job[slot],n=e?.anchors?.length??0;
 return '<div class="sheet-column"><div class="row"><h3>'+esc(label)+'</h3><span class="spacer"></span>'+btn(e?'Replace file':'Load file','civilSheetLoad','','data-slot="'+slot+'"')+'</div><small>'+esc(e?e.source.name+(e.source.page?' · Page '+e.source.page:''):'One PDF page, ASCII DXF, JPG, PNG or WebP')+'</small>'+
 '<div class="sheet-canvas">'+sheetSubset(e,slot)+'</div><div class="row"><small>'+n+'/3 points</small><span class="spacer"></span>'+btn('Reset points','civilSheetClear','','data-slot="'+slot+'" '+(n?'':'disabled'))+'</div></div>';
 };
 return section('<div class="row"><div><h3>Compare original and revised drawings</h3><small>Align by common points, then visually inspect revisions. Drawings are processed on this device.</small></div><span class="spacer"></span>'+btn('Use synthetic sheets','civilSheetDemo')+'</div>'+
 note('Mark the same two reference points in the same order on both sheets. Add a third point, away from that line, to check alignment. Pick reference points the revision did not move.')+
 '<div class="sheet-grid">'+col('prior','Original drawing')+col('revised','Revised drawing')+'</div>'+
 '<form class="group" id="sheet-review-form"><div class="grid2">'+num('Written length between points 1 and 2 (m)','reference',job.referenceMetres??'',.001,'0.001')+num('Maximum third-point difference (mm)','tolerance',job.toleranceMm??'',0,'0.001')+'</div><div class="row"><button>Save alignment criteria</button></div></form>'+
 note(A.state+(A.errorMm!==undefined?' · residual '+civilNumber(A.errorMm)+' mm':'')+(A.passed?' at that check point; this is not a whole-sheet accuracy claim.':''),A.passed?'good':(A.errorMm!==undefined?'error':''))+
 (A.transform?'<div class="row">'+[['both','Both sheets'],['prior','Original only'],['revised','Revised only']].map(([v,l])=>btn(l,'civilSheetVis',(state.sheetVis??'both')===v?'current':'','data-vis="'+v+'"')).join('')+
 '<span class="spacer"></span>'+btn('Download overlay SVG','civilSheetExport')+'</div><div class="sheet-result">'+sheetOverlay(job,A,state.sheetVis)+'</div>':'')+
 '<small>This aligns scale, translation and rotation only. It does not correct photo perspective or establish a structural change. Quantities come from the reviewed model, not from red or teal pixels.</small>');
}
function sheetPoint(el,event){
 const slot=el.dataset.sheet,job=m.sheetReview,row=job?.[slot];
 if(!row)return;
 if(row.anchors.length>=3){notice('Reset points to mark a different reference.');return;}
 const marker=el.createSVGPoint();marker.x=event.clientX;marker.y=event.clientY;
 const p=marker.matrixTransform(el.getScreenCTM().inverse()),b=sheetBounds(row.source);
 if(p.x<b.x-.0001||p.y<b.y-.0001||p.x>b.x+b.w+.0001||p.y>b.y+b.h+.0001){notice('Pick a point on the drawing, not inside the margin.',true);return;}
 const next=[...row.anchors,{x:Number(p.x.toFixed(6)),y:Number(p.y.toFixed(6))}];
 saveSheetJob({...job,[slot]:{...row,anchors:next}});
}
function saveSheetJob(job){
 if(!sheetReviewValid(job))throw new Error('Invalid or oversized sheet review data.');
 m.sheetReview=job;persistence();render();
}
async function civilSheetFile(slot,f){
 const ext=f.name.split('.').at(-1)?.toLowerCase();
 if(!['pdf','dxf','jpg','jpeg','png','webp'].includes(ext))throw new Error('Use a PDF, ASCII DXF, JPG, PNG or WebP sheet.');
 if(f.size>18*1024*1024)throw new Error('Sheet comparison accepts files up to 18 MB.');
 notice('Reading '+f.name+'…');
 const h=await sourceHash(f),finish=src=>{
 src.name=f.name.slice(0,170);src.hash=h;
 saveSheetJob({...m.sheetReview,[slot]:{source:src,anchors:[]}});notice('Loaded '+src.name+'. Pick the common reference points.');
 };
 if(ext==='dxf'){await readDxf(f).then(finish);return;}
 if(ext!=='pdf'){await imageSource(f).then(finish);return;}
 const pdf=await pdfPages(f);
 if(pdf.pages===1){try{const s=await pdf.page(1);s.page=1;finish(s);}finally{await pdf.close();}return;}
 state.sheetPdf=pdf;
 dialog('Choose comparison page',num('PDF page','page',1,1,1)+note('Choose the same view or floor on both drawing files.'),async v=>{
 const n=numeric(v.page,1,pdf.pages,'Page number');if(!Number.isInteger(n))throw new Error('Enter a whole-number page.');
 try{const src=await pdf.page(n);src.page=n;finish(src);}finally{state.sheetPdf=null;await pdf.close();}
 },'Load sheet');
}
async function civilSheetCommand(name,b){
 if(name==='civilSheetLoad'){const slot=b.dataset.slot;if(!['prior','revised'].includes(slot))return;state.sheetSlot=slot;document.querySelector('#sheet-file').click();return;}
 if(name==='civilSheetDemo'){
 if(m.sheetReview?.prior||m.sheetReview?.revised){dialog('Replace this comparison?',note('The two sheets and reference points in this project will be replaced with a synthetic example. Export the overlay first if you need it.'),()=>saveSheetJob(sheetSynthetic()),'Load synthetic sheets');return;}
 saveSheetJob(sheetSynthetic());return;
 }
 if(name==='civilSheetClear'){const slot=b.dataset.slot;if(m.sheetReview?.[slot])saveSheetJob({...m.sheetReview,[slot]:{...m.sheetReview[slot],anchors:[]}});return;}
 if(name==='civilSheetVis'){if(['both','prior','revised'].includes(b.dataset.vis)){state.sheetVis=b.dataset.vis;render();}return;}
 if(name==='civilSheetExport'){
 const A=evaluateAlignment(m.sheetReview);if(!A.transform)throw new Error('Align the two drawings first.');
 const body=sheetOverlay(m.sheetReview,A,state.sheetVis);retain(body,'Drawing comparison overlay',exportName('svg','drawing-overlay'),'image/svg+xml');notice('Overlay exported. It contains the two source drawings; share it only with authorized recipients.');
 }
}

const fixtureBuild={mode:'centers',wallLayer:'WALL_CENTER',doorLayer:'DOOR_SPAN',windowLayer:'WINDOW_SPAN',thickness:'.23',doorHeight:'2.10',windowHeight:'1.20',windowSill:'.90',hostTolerance:'.020'};
function buildView(f){
 const source=m.source,l=active(),ours=source&&(!source.level||source.level===level),eligible=ours&&source.type==='dxf',scale=m.confirmation&&m.calibration?.verified,levelReady=l.height&&l.slab;
 const liveWalls=m.walls.filter(w=>w.level===l.id),rooms=m.rooms.filter(w=>w.level===l.id),preview=state.buildPreview,review=m.planBuild?.level===l.id?m.planBuild:null;
 const needsChoice=rooms.filter(r=>r.type==='Other').length;
 const sourceUI='<div class="build-step"><span class="build-step-num">1</span><div><h2>Start with the source drawing</h2><small>'+esc(ours?source.name:'Import a drawing, or try the labeled synthetic DXF.'+(source?' The current source is attached to another level.':''))+'</small></div></div>'+
 strip(btn('Choose drawing','buildImport','primary')+btn('Try synthetic house DXF','buildSample')+btn('Try PDF review sample','sampleReviewPDF'))+
 (ours&&!eligible?note('Preview wall suggestions on vector PDFs, then check them against the drawing. Tracing is available when no suggestion fits.')+btn('Open tracing editor','tab','','data-tab="Plan"')+(pdfFocusSource()?btn('Focus on one area','pdfFocusStart','primary'):''):'');
 const setup='<div class="build-step"><span class="build-step-num">2</span><div><h2>Confirm scale and heights</h2><small>Do not infer real dimensions from the appearance of the drawing.</small></div></div>'+strip(btn(scale?'Scale confirmed · review':'Confirm source scale','buildScale',scale?'':'primary',ours?'':'disabled')+btn(levelReady?'Heights recorded · review':'Enter level dimensions','level')+levelPicker())+
 (ours?(sourceScaleEvidence()?drawScaleEvidence(sourceScaleEvidence()):''):note('Attach a source before confirming source scale.'));
 const layerSelect=(name,label,val)=>sel(label,name,[['','Not mapped'],...new Set(source?.guides.map(g=>g.layer)??[])],val);
 const conf=state.buildForm??(state.buildFixture?fixtureBuild:{});
 let mapBlock='';
 if(eligible&&scale&&levelReady&&!liveWalls.length){
 mapBlock='<form id="plan-build-form" class="group">'+note('Use isolated architectural layers. For doors and windows, map only straight segments that span the opening on the wall centerline. Do not map swing arcs, block outlines, dimensions, furniture or double lines here.')+
 '<div class="grid2">'+sel('Wall convention','mode',[['centers','Declared wall centerlines'],['faces','Paired parallel faces']],conf.mode??'centers')+layerSelect('wallLayer','Wall layer',conf.wallLayer)+
 num('Centerline mode: wall thickness (m)','thickness',conf.thickness??'',.02,'0.001',false)+num('Opening association tolerance (m)','hostTolerance',conf.hostTolerance??'',.001,'0.001',false)+
 layerSelect('doorLayer','Door span layer (optional)',conf.doorLayer)+num('Door height from schedule (m)','doorHeight',conf.doorHeight??'',.05,'0.001',false)+
 layerSelect('windowLayer','Window span layer (optional)',conf.windowLayer)+num('Window height from schedule (m)','windowHeight',conf.windowHeight??'',.05,'0.001',false)+
 num('Window sill from schedule (m)','windowSill',conf.windowSill??'',0,'0.001',false)+'</div>'+
 '<details><summary>Paired-face wall settings</summary><div class="grid2">'+num('Min wall width (m)','faceMin',conf.faceMin??'',.025,'0.001',false)+num('Max wall width (m)','faceMax',conf.faceMax??'',.025,'0.001',false)+num('Max end offset (m)','faceEnd',conf.faceEnd??'',.001,'0.001',false)+num('Max angle difference (degrees)','faceAngle',conf.faceAngle??'',.01,'0.01',false)+'</div></details>'+
 '<div class="row"><button type="submit" class="primary">Preview editable draft</button></div></form>';
 }else if(liveWalls.length)mapBlock=note('This level already has modeled geometry. The importer will not overwrite it. Review the draft or start a new project.');
 else if(eligible)mapBlock=note(scale?'Next: click Enter level dimensions and enter the wall height and slab depth from your plan.':levelReady?'Next: confirm the drawing size to enable layer mapping.':'Confirm the drawing size, then enter the wall height and slab depth.');
 else mapBlock=note('Automatic layer mapping is for supported ASCII DXF. For PDF or images, trace against the calibrated underlay.');
 const draft='<div class="build-step"><span class="build-step-num">3</span><div><h2>Convert to editable geometry</h2><small>Preview what will be added. Review anything that couldn’t be matched.</small></div></div>'+mapBlock+
 (preview?'<div class="build-results">'+note(preview.walls.length+' walls, '+preview.openings.filter(o=>o.kind==='door').length+' doors, '+preview.openings.filter(o=>o.kind==='window').length+' windows, '+preview.rooms.length+' enclosed rooms. Room areas follow modeled centerlines.','good')+
 (preview.noted.length?'<div class="notice"><strong>Needs review</strong><ul>'+preview.noted.slice(0,14).map(r=>'<li>'+esc(r.text)+' · '+r.count+(r.index!==undefined?' · guide '+(r.index+1):'')+'</li>').join('')+'</ul>'+(preview.noted.length>14?'<small>Additional unresolved entries are in the draft review record.</small>':'')+'</div>':'')+
 '<div class="row">'+btn('Apply as draft','buildApply','primary')+btn('Discard preview','buildDiscard')+'</div></div>':'');
 const roomForm=rooms.length?'<form id="plan-room-types" class="group"><div class="build-room-list">'+rooms.map((r,i)=>'<div class="grid2">'+str('Room '+(i+1)+' name','room-'+i,r.name)+sel('Room '+(i+1)+' use','type-'+i,roomTypes,r.type)+'</div>').join('')+'</div><div class="row"><button>Save room labels</button>'+btn('Suggest furniture','buildFurnish',needsChoice===rooms.length?'':'primary',needsChoice===rooms.length?'disabled':'')+'</div></form>':note('Detect closed rooms or trace room boundaries to enable furnishing.');
 const finish='<div class="build-step"><span class="build-step-num">4</span><div><h2>Review, furnish and deliver</h2><small>Review the floor plan, choose room use, then approve the exact revision you want to deliver.</small></div></div>'+
 (review?note(review.pending?'Draft needs visual source review before approval.':'Draft source review recorded.',review.pending?'':'good'):'')+
 (review?.notes?.length?'<details><summary>Unresolved source notes ('+review.notes.length+')</summary>'+review.notes.slice(0,30).map(r=>'<small class="build-note">'+esc(r.text)+' · '+r.count+(r.index!==undefined?' · guide '+(r.index+1):'')+'</small>').join('')+'</details>':'')+
 strip(btn('Inspect plan','tab','','data-tab="Plan"')+btn('Compare drawing and 3D','tab','','data-tab="Compare"')+btn('Open 3D','tab','','data-tab="3D Model"')+btn('Choose elevation','tab','','data-tab="Elevations"')+btn('Open quantities','tab','','data-tab="Quantities"'))+
 (review?.pending?btn('Finish source review','buildReview','primary'):'')+roomForm+strip(btn('Review and approve','review','primary')+btn('Delivery exports','tab','','data-tab="Delivery"'));
 f.innerHTML='<div class="layout"><div class="stack">'+card('From floor plan to 3D',section(sourceUI)+section(setup)+section(draft)+section(finish))+'</div>'+
 card('What this builds',section('<h3>One editable model</h3><small>Walls, openings and rooms become editable objects. The same model feeds the elevations, furniture layout, 3D and quantity schedule.</small>')+
 section('<h3>What stays unconfirmed</h3><small>Rooms are not assigned a use by a model. Door swing, façade, materials and heights require confirmation. This does not infer structure or produce permit drawings.</small>')+
 section('<h3>Supported on this site</h3><small>Guided DXF drafting for declared layers. PDF and images require trace and review. Native DWG and automatic recognition of arbitrary drawings are not implemented.</small>'))+'</div>';
}
function planBuildSubmit(v){
 state.buildForm=v;state.buildPreview=null;
 const nn=(name,lo,hi,label)=>numeric(v[name],lo,hi,label);
 const cfg={mode:v.mode,wallLayer:v.wallLayer,doorLayer:v.doorLayer,windowLayer:v.windowLayer};
 if(v.mode==='centers')cfg.thickness=nn('thickness',.02,3,'Centerline thickness');
 else cfg.pair={minWidth:nn('faceMin',.025,2,'Minimum wall width'),maxWidth:nn('faceMax',.025,2,'Maximum wall width'),endTolerance:nn('faceEnd',.001,.5,'Endpoint difference'),angleTolerance:nn('faceAngle',.01,3,'Angle difference')};
 if(v.doorLayer||v.windowLayer)cfg.hostTolerance=nn('hostTolerance',.001,.25,'Opening tolerance');
 if(v.doorLayer)cfg.doorH=nn('doorHeight',.05,30,'Door height');
 if(v.windowLayer){cfg.windowH=nn('windowHeight',.05,30,'Window height');cfg.windowSill=nn('windowSill',0,30,'Window sill');}
 state.buildPreview={...diagnoseBuild(m,level,cfg),project:m.id,rev:m.rev};
 render();document.querySelector('.build-results')?.scrollIntoView({block:'nearest'});
}
function saveBuildRoomTypes(vals){
 const rs=m.rooms.filter(r=>r.level===level);
 const data=rs.map((r,i)=>{
 const name=String(vals['room-'+i]??'').trim(),type=vals['type-'+i];
 if(!name||name.length>100||!roomTypes.includes(type))throw new Error('Enter a name and choose a valid use for each room.');
 return {id:r.id,name,type};
 });
 commit('Reviewed names and intended use of rooms',q=>{for(const r of data)Object.assign(q.rooms.find(p=>p.id===r.id),r);});
 notice('Room uses saved. Furniture suggestions only use assigned rooms.');
}
async function buildCommand(name,b){
 if(name==='buildImport'){state.buildChoosing=true;document.querySelector('#fileinput').click();return;}
 if(name==='buildScale'){scaleDialog();return;}
 if(name==='buildDiscard'){state.buildPreview=null;render();return;}
 if(name==='buildSample'){
 const res=await fetch('/samples/house-plan-layered.dxf');if(!res.ok)throw new Error('Synthetic DXF unavailable.');
 const f=new File([await res.blob()],'house-plan-layered.dxf'),src=await readDxf(f);
 const p=blank('Synthetic house plan');const l=p.levels[0];
 Object.assign(src,{name:f.name,hash:await sourceHash(f),level:l.id});p.source=src;
 p.calibration={verified:true,reference:8,second:6.5,factor:1,method:'Documented synthetic DXF fixture'};p.confirmation=true;
 l.height=2.8;l.slab=.16;
 use(p,'Build from plan');state.buildFixture=true;persistence();render();notice('Synthetic plan loaded with its documented reference dimensions.');return;
 }
 if(name==='buildApply'){
 const b=state.buildPreview;
 if(!b||b.project!==m.id||b.rev!==m.rev||b.level!==level)throw new Error('Generate a new preview after editing the project.');
 
 state.buildPreview=null;state.fit=null;
 commit('Built editable CAD draft from reviewed layer mapping',q=>{
 q.walls.push(...b.walls);q.openings.push(...b.openings);q.rooms.push(...b.rooms);
 q.planBuild={level,pending:true,sourceHash:b.fromSource,notes:b.noted.slice(0,800)};
 });
 notice('Editable draft created. Inspect the 2D overlay, then finish the source review.');return;
 }
 if(name==='buildReview'){
 if(!m.planBuild?.pending)throw new Error('No generated draft is pending source review.');
 dialog('Confirm draft against source',note('Check scale, wall positions, opening spans, heights and unresolved guides. Correct or omit uncertain objects before approval. Door swing is not inferred.')+
 '<label class="inline"><input required type="checkbox" name="confirm">I checked the modeled objects against the drawing and noted any missing items.</label>',
 ()=>commit('Source-to-model review complete',q=>{q.planBuild.pending=false;}),'Finish source review');return;
 }
 if(name==='buildFurnish'){
 const only=m.rooms.filter(r=>r.level===level&&r.type!=='Other');
 if(!only.length)throw new Error('Choose at least one room use before suggesting furniture.');
 const result=autoFurnish({...m,rooms:only},level);
 if(!result.items.length)throw new Error('No collision-free candidates were found for the chosen rooms.');
 dialog('Review furniture suggestions',note('These are editable visual items, not selected retail products. Check circulation and clearances against your brief.')+
 '<div class="mini-list">'+result.items.map(x=>'<small>'+esc(x.name)+' · '+civilNumber(x.w)+' × '+civilNumber(x.d)+' m</small>').join('')+'</div>'+
 (result.failed.length?note('Could not place: '+result.failed.join(', ')):''),
 ()=>commit('Placed reviewed furniture suggestions',q=>q.furniture.push(...result.items)),'Add furniture');return;
 }
}
