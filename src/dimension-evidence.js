const rounded=(n,d=6)=>Number(n.toFixed(d));
const publishedNumber=/^\+?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,6})?$/;
export function parseDimension(text){
 if(typeof text!=='string'||text.length>75)return null;
 const s=text.trim().replace(/[’′]/g,"'").replace(/[“”″]/g,'"');
 const unit=s.match(/^(.+?)\s*(mm|cm|m|ft|in)\.?$/i);
 if(unit&&publishedNumber.test(unit[1].trim())){
 const n=Number(unit[1].replaceAll(',',''))*({mm:.001,cm:.01,m:1,ft:.3048,in:.0254})[unit[2].toLowerCase()];
 return n>0&&n<=10000?rounded(n):null;
 }
 const imperial=s.match(/^(\d{1,5})\s*'\s*(?:-?\s*(\d{1,2}(?:\.\d{1,3})?)\s*")?$/);
 if(imperial){
 const ft=Number(imperial[1]),inch=Number(imperial[2]??0),n=ft*.3048+inch*.0254;
 return inch<12&&n>0&&n<=10000?rounded(n):null;
 }
 return null;
}
export function dimensionText(items,view,width,height){
 const seen=new Set(),out=[];
 for(const it of items??[]){
 if(typeof it.str!=='string'||it?.transform?.length!==6)continue;
 const label=it.str.trim(),value=parseDimension(label);
 if(value===null)continue;
 const p=view.convertToViewportPoint(it.transform[4],it.transform[5]),x=rounded(width*p[0]/view.width),y=rounded(height*p[1]/view.height);
 if(!Number.isFinite(x+y)||x<0||y<0||x>width||y>height)continue;
 const token=[label,x,y].join('|');if(seen.has(token))continue;seen.add(token);out.push({label,value,x,y});
 if(out.length>=200)break;
 }
 return out;
}
export function validateChecks(model){
 const items=model.dimensionChecks;
 if(items===undefined)return true;
 if(!Array.isArray(items)||items.length>250)return false;
 const text=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n;
 return items.every(c=>c&&text(c.id,100)&&text(c.wall,100)&&text(c.source,300)&&text(c.label,100)&&
 Number.isFinite(c.expected)&&c.expected>.001&&c.expected<=10000&&Number.isFinite(c.toleranceMm)&&c.toleranceMm>=0&&c.toleranceMm<=1000)&&
 new Set(items.map(c=>c.id)).size===items.length;
}
export function checksFor(m){
 return (m.dimensionChecks??[]).map(c=>{
 const wall=m.walls.find(w=>w.id===c.wall),modeled=wall?Math.hypot(wall.a.x-wall.b.x,wall.a.y-wall.b.y):null,diff=modeled===null?null:rounded((modeled-c.expected)*1000,3);
 return {...c,modeled:modeled===null?null:rounded(modeled),differenceMm:diff,status:!wall?'Missing wall':Math.abs(diff)<=c.toleranceMm+1e-7?'Within tolerance':'Out of tolerance'};
 });
}
