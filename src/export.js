import {jsPDF} from 'jspdf';
import {quantities} from './model.js';
import {elevationShapes,sideOrder} from './scene.js';
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,64)||'bhaiva-project';
export function download(content,file,mime='application/octet-stream'){
 const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type:mime})),a=document.createElement('a');a.href=url;a.download=file;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
const n=v=>Number(v.toFixed(4));
export function elevationSvg(m,side,label){
 const a=elevationShapes(m,side),p=Math.max(.65,Math.max(a.w,a.h)*.14),fs=Math.max(.12,Math.max(a.w,a.h)*.024),right=a.x+a.w,end=a.y+a.h;
 const l=m.levels.map(v=>'<path d="M '+n(a.x-p*.15)+' '+n(-v.z)+' H '+n(right+p*.18)+'" stroke="#658077" stroke-width=".012" stroke-dasharray=".06 .035"/><text x="'+n(right+p*.2)+'" y="'+n(-v.z+fs*.12)+'" font-size="'+n(fs*.68)+'">'+esc(v.name)+' · '+n(v.z)+' m</text>').join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[a.x-p,a.y-p,a.w+p*2.65,a.h+p*1.9].map(n).join(' ')+'" role="img" aria-label="'+esc(label)+' elevation"><rect x="'+n(a.x-p)+'" y="'+n(a.y-p)+'" width="'+n(a.w+p*2.65)+'" height="'+n(a.h+p*1.9)+'" fill="#f8faf6"/><g font-family="system-ui,sans-serif" fill="#223f37"><text x="'+n(a.x)+'" y="'+n(a.y-p*.45)+'" font-weight="700" font-size="'+n(fs)+'">'+esc(label)+' elevation · '+esc(side)+'</text>'+a.faces.map(f=>'<polygon fill="'+f.color+'" points="'+f.p.map(v=>v.map(n).join(',')).join(' ')+'"/>').join('')+l+'<path d="M '+n(a.x)+' '+n(end+p*.26)+' h '+n(a.w)+'" stroke="#47665b" stroke-width=".015"/><text text-anchor="middle" x="'+n(a.x+a.w/2)+'" y="'+n(end+p*.27+fs)+'" font-size="'+n(fs*.75)+'">'+(a.faces.length?n(a.w)+' m projected overall span':'No confirmed geometry')+'</text><text x="'+n(a.x)+'" y="'+n(end+p*.83)+'" font-size="'+n(fs*.56)+'">Rev '+m.rev+' · Concept visualization only</text></g></svg>';
}
export function elevationPdf(m){
 const pdf=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});pdf.setProperties({title:m.name+' — Elevations'});
 sideOrder(m).forEach(([side,label],i)=>{
 if(i)pdf.addPage();
 const a=elevationShapes(m,side),s=Math.min(242/Math.max(a.w,.01),139/Math.max(a.h,.01),30),x=(291-a.w*s)/2,y=43;
 pdf.setTextColor('#163a30');pdf.setFontSize(19);pdf.text(m.name,15,19);pdf.setFontSize(11);pdf.text(label+' elevation / '+side+' / revision '+m.rev,15,29);
 for(const f of a.faces){const p=f.p.map(v=>[x+(v[0]-a.x)*s,y+(v[1]-a.y)*s]);pdf.setFillColor(f.color);pdf.triangle(...p[0],...p[1],...p[2],'F');}
 const base=y+a.h*s+10;pdf.setDrawColor('#386051');pdf.line(x,base,x+a.w*s,base);pdf.setFontSize(9);pdf.text(a.w.toFixed(3)+' m projected span · fit to page · not a construction drawing',15,Math.min(base+8,204));
 });return pdf.output('blob');
}
export function csv(m){
 const enc=v=>{let s=String(v??'');if(typeof v==='string'&&/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const columns=['Revision','Item','Unit','Modelled quantity','Purchase quantity','Rate','Currency','Rate source','Rate date','Indicative subtotal'];
 return [columns,...quantities(m).map(q=>[m.rev,q.name,q.unit,q.quantity,q.purchase,q.rate,q.currency,q.source,q.date,q.subtotal])].map(r=>r.map(enc).join(',')).join('\r\n');
}

export async function civilReviewPdf(m,baseline){
 const {auditTakeoff,summaries,revisionDelta,checksFor}=await import('./civil.js');
 const pdf=new jsPDF({unit:'mm',format:'a4'});
 const rows=auditTakeoff(m),checks=checksFor(m),delta=revisionDelta(baseline,m),a=m.approval?.rev===m.rev?m.approval:null;
 const finish=v=>Number.isFinite(v)?Number(v.toFixed(3)).toString():'Not available';
 let y=0,pg=0;
 function page(){
 if(pg)pdf.addPage();pg++;y=22;
 pdf.setTextColor('#183b34');pdf.setFontSize(20);pdf.text('Civil review',15,y);y+=7;
 pdf.setFontSize(10);pdf.text('Bhaiva Studio  /  Revision '+m.rev+'  /  '+(a?'GEOMETRY REVIEWED':'DRAFT'),15,y);y+=8;
 pdf.setDrawColor('#a8beb4');pdf.line(15,y,195,y);y+=7;
 pdf.setFontSize(8);pdf.text('Review aid for modeled geometry. Not a construction document, code review or priced BOQ.',15,286);
 pdf.text(String(pg),195,286,{align:'right'});
 }
 function line(txt,style=false){
 if(style)y+=2;
 pdf.setFont('helvetica',style?'bold':'normal');pdf.setFontSize(style?13:10);
 const list=pdf.splitTextToSize(String(txt),180),dy=style?5.5:4.5;
 for(const s of list){if(y>273){page();pdf.setFont('helvetica',style?'bold':'normal');pdf.setFontSize(style?13:10);}pdf.text(s,15,y);y+=dy;}
 y+=style?1:0;
 }
 page();
 line(m.name,true);line('Source: '+(m.source?.name??'Manual plan')+(m.source?.page?' / Page '+m.source.page:''));
 line(a?'Reviewed by '+a.name+' on '+a.at.slice(0,10):'Not reviewed. Do not use these draft quantities for decisions.');
 line('Dimension cross-checks',true);
 if(!checks.length)line('No wall cross-checks recorded. Calibration is tracked separately.');
 for(const c of checks){
 line(c.status+': '+c.label+' | modeled '+finish(c.modeled)+' m | delta '+finish(c.differenceMm)+' mm | tolerance '+c.toleranceMm+' mm');
 line('Source: '+c.source+' / wall '+c.wall);
 }
 line('Modeled quantities by level',true);
 for(const v of summaries(rows))line(v.level+': '+finish(v.wallLength)+' m wall centerline; '+finish(v.wallNet)+' m² known net wall face; '+finish(v.roomNet)+' m² known room polygons'+(v.missingWall||v.missingRoom?' (partial: '+v.missingWall+' wall, '+v.missingRoom+' room rows missing)':''));
 line('One face per wall, less modeled openings. Room areas follow modeled polygons. No voids, junction deductions, standard-of-measurement adjustments, rates or wastage are inferred.');
 line('Changes against approved revision',true);
 if(!delta)line('No older approved revision selected. Comparison does not match independently uploaded drawing files.');
 else{
 line('Approved revision '+delta.from+' to revision '+delta.to+': '+delta.changes.length+' object changes; '+delta.quantities.length+' affected takeoff rows.');
 for(const c of delta.changes.slice(0,80))line(c.change+' '+c.name+' '+(c.id?'['+c.id+']':'')+(c.fields.length?' / '+c.fields.join(', '):''));
 if(delta.changes.length>80)line('Additional object changes are available in the change CSV.');
 for(const q of delta.quantities.slice(0,80))line((q.after?.name??q.before?.name)+' ['+q.id+']: '+finish(q.before?.net)+' to '+finish(q.after?.net)+' m²; delta '+finish(q.delta)+' m².');
 if(delta.quantities.length>80)line('Additional quantity changes are available in the change CSV.');
 }
 return pdf.output('blob');
}
