import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,rename,readdir,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {resolve,sep,extname} from 'node:path';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {requireModel,diagnostics} from './src/model.js';

const originOf=s=>new URL(s).origin;
const uuid=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i,hash=x=>createHash('sha256').update(x).digest();
const type={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'application/javascript; charset=utf-8',mjs:'application/javascript; charset=utf-8',png:'image/png',json:'application/json',pdf:'application/pdf',jpg:'image/jpeg',dxf:'application/octet-stream',svg:'image/svg+xml',wasm:'application/wasm'};
const csp="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
const hide={path:null,maxAge:28800};
const statusError=(status,message)=>Object.assign(new Error(message),{status});
const json=(res,status,payload,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(payload));};
const localTitle=s=>String(s).replace(/[^a-z0-9]+/ig,'-').slice(0,65)||'bhaiva-plan';
const rawKey=x=>hash(x).toString('hex');

async function body(req,max){
 const h=Number(req.headers['content-length']);if(h>max)throw statusError(413,'Request too large.');
 if(!String(req.headers['content-type']||'').startsWith('application/json'))throw statusError(415,'Expected JSON.');
 let size=0;const chunks=[];for await(const part of req){size+=part.length;if(size>max)throw statusError(413,'Request too large.');chunks.push(part);}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw statusError(400,'Invalid JSON.');}
}
async function diskJson(p){try{return JSON.parse(await readFile(p,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
async function atomic(p,data){const t=p+'.'+randomBytes(8).toString('hex')+'.tmp';await writeFile(t,JSON.stringify(data),{flag:'wx',mode:0o600});await rename(t,p);}
export function makeServer(config={}){
 const dist=resolve(config.dist??'dist'),data=resolve(config.data??'data');
 const origin=config.origin??'http://127.0.0.1:3000',secure=origin.startsWith('https:');
 const raw=config.accounts??{};
 const accounts=Object.entries(raw).map(([name,token])=>{
 if(!/^[a-zA-Z0-9_-]{1,40}$/.test(name)||typeof token!=='string'||token.length<24)throw new Error('Use simple account names and randomly generated access keys of at least 24 characters.');
 return [name,hash(token)];
 });
 const sessions=new Map(),limits=new Map(),locks=new Map();
 const expired=time=>Date.now()>=time;
 const maxBody=10*1024*1024;
 const cookie=(val,age)=>'bhaiva_session='+val+'; Max-Age='+age+'; Path=/; HttpOnly; SameSite=Strict'+(secure?'; Secure':'');
 function authorize(req){const match=String(req.headers.cookie||'').match(/(?:^|;\s*)bhaiva_session=([a-f0-9]{64})(?:;|$)/),token=match?.[1];const s=token?sessions.get(rawKey(token)):null;if(s&&!expired(s.until))return {name:s.user,token};throw statusError(401,'Sign in to the self-hosted workspace.');}
 function rate(key,count,windowMs){const now=Date.now();let a=limits.get(key);if(!a||now>a.until){a={n:0,until:now+windowMs};limits.set(key,a);}
 if(++a.n>count)throw statusError(429,'Try again later.');if(limits.size>10000)for(const [k,v] of limits)if(expired(v.until))limits.delete(k);}
 function originCheck(req){if(req.headers.origin!==originOf(origin)||req.headers['sec-fetch-site']==='cross-site')throw statusError(403,'Origin mismatch.');}
 async function lock(k,fn){
 const old=locks.get(k)??Promise.resolve(),next=old.catch(()=>{}).then(fn);locks.set(k,next);
 try{return await next;}finally{if(locks.get(k)===next)locks.delete(k);}
 }
 const root=who=>resolve(data,'owners',who);
 const project=(who,id)=>resolve(root(who),id+'.json');
 const revision=(who,id,rev)=>resolve(root(who),'snapshots',id,rev+'.json');
 const shares=id=>resolve(data,'shares',id+'.json');
 const api=async(req,res,p)=>{
 const method=req.method,changing=!['GET','HEAD'].includes(method);
 if(p==='/api/status'&&method==='GET'){let user=null;try{user=authorize(req).name;}catch{}return json(res,200,{available:!!accounts.length,user});}
 if(p.startsWith('/api/share/')&&method==='GET'){
 const token=p.split('/').at(-1);if(!/^[a-f0-9]{64}$/.test(token))throw statusError(404,'Share not found.');
 rate('share:'+req.socket.remoteAddress,35,60000);
 const rec=await diskJson(shares(rawKey(token)));
 if(!rec||expired(rec.until))throw statusError(404,'This share is invalid or expired.');
 const snap=await diskJson(revision(rec.owner,rec.project,rec.revision));
 if(!snap||snap.model.approval?.rev!==rec.revision)throw statusError(404,'Snapshot unavailable.');
 const {sheetReview,...shareable}=snap.model;
 const clean={...shareable,source:null,history:[],audit:[],lastApproval:null,approval:{rev:rec.revision}};
 return json(res,200,clean,{'Content-Disposition':'attachment; filename="'+localTitle(clean.name)+'-r'+rec.revision+'.bhaiva.json"'});
 }
 if(!accounts.length)throw statusError(503,'Self-hosted storage is not configured.');
 if(changing)originCheck(req);
 if(p==='/api/session'&&method==='POST'){
 rate('login:'+req.socket.remoteAddress,12,15*60*1000);
 const b=await body(req,2048),s=typeof b?.key==='string'&&b.key.length<=512?b.key:'';
 const key=hash(s);let user;
 for(const [name,want] of accounts)if(timingSafeEqual(key,want)&&name===b?.name)user=name;
 if(!user)throw statusError(401,'Invalid workspace name or access key.');
 if(sessions.size>10000)for(const [t,v] of sessions)if(expired(v.until))sessions.delete(t);
 if(sessions.size>=12000)throw statusError(503,'Too many active sessions.');
 const t=randomBytes(32).toString('hex');sessions.set(rawKey(t),{user,until:Date.now()+hide.maxAge*1000});
 return json(res,200,{user},{'Set-Cookie':cookie(t,hide.maxAge)});
 }
 const a=authorize(req);
 if(p==='/api/session'&&method==='DELETE'){sessions.delete(rawKey(a.token));return json(res,200,{user:null},{'Set-Cookie':cookie('',0)});}
 rate('api:'+a.name,120,60000);
 if(p==='/api/projects'&&method==='GET'){
 await mkdir(root(a.name),{recursive:true,mode:0o700});const files=(await readdir(root(a.name))).filter(x=>x.endsWith('.json')&&uuid.test(x.slice(0,-5))).slice(0,250);
 const items=await Promise.all(files.map(x=>diskJson(resolve(root(a.name),x))));
 return json(res,200,items.filter(Boolean).map(x=>({id:x.model.id,name:x.model.name,rev:x.model.rev,version:x.tag,approved:x.model.approval?.rev===x.model.rev})));
 }
 const match=p.match(/^\/api\/projects\/([a-f\d-]+)(?:\/(share|revisions\/\d+))?$/i);
 if(!match||!uuid.test(match[1]))throw statusError(404,'Endpoint not found.');
 const [,id,action]=match;
 if(method==='GET'&&!action){const v=await diskJson(project(a.name,id));if(!v)throw statusError(404,'Project not found.');return json(res,200,{...v},{ETag:'"'+v.tag+'"'});}
 if(method==='GET'&&action?.startsWith('revisions/')){const v=await diskJson(revision(a.name,id,action.split('/')[1]));if(!v)throw statusError(404,'Revision not found.');return json(res,200,v);}
 if(method==='PUT'&&!action){
 const m=await body(req,maxBody);try{requireModel(m);}catch(e){throw statusError(400,e.message);}
 if(m.id!==id)throw statusError(400,'Project ID mismatch.');
 if(m.approval!=null&&(m.approval.rev!==m.rev||typeof m.approval.name!=='string'||m.approval.name.length>100||diagnostics(m).blocker.length))throw statusError(400,'Invalid approval or geometry contains blockers.');
 return lock(a.name+':'+id,async()=>{
 await mkdir(root(a.name),{recursive:true,mode:0o700});
 const file=project(a.name,id),old=await diskJson(file);
 if(old?req.headers['if-match']!=='"'+old.tag+'"':req.headers['if-none-match']!=='*')throw statusError(412,'Remote version changed. Open remote before overwriting.');
 if(old&&m.rev<old.model.rev)throw statusError(409,'A revision cannot go backwards.');
 if(!old&&(await readdir(root(a.name))).filter(x=>x.endsWith('.json')).length>=250)throw statusError(409,'Project limit reached.');
 const record={tag:randomBytes(16).toString('hex'),model:m,modified:new Date().toISOString(),owner:a.name};
 if(m.approval?.rev===m.rev){
 const rf=revision(a.name,id,m.rev);
 const was=await diskJson(rf);
 if(was){
 const signature=o=>{const {history,audit,updatedAt,sheetReview,...r}=o;return rawKey(JSON.stringify(r));};
 if(signature(was.model)!==signature(m))throw statusError(409,'Approved revision is immutable. Edit as a new revision.');
 }else{await mkdir(resolve(root(a.name),'snapshots',id),{recursive:true,mode:0o700});await atomic(rf,record);}
 }
 await atomic(file,record);return json(res,old?200:201,{version:record.tag,revision:m.rev},{ETag:'"'+record.tag+'"'});
 });
 }
 if(method==='POST'&&action==='share'){
 const b=await body(req,2048);if(!Number.isSafeInteger(b?.rev)||b.rev<1||!Number.isInteger(b?.hours)||b.hours<1||b.hours>168)throw statusError(400,'Choose an approved revision and 1 to 168 hours.');
 const snap=await diskJson(revision(a.name,id,b.rev));if(!snap||snap.model.approval?.rev!==b.rev)throw statusError(409,'Save this approved revision to the server first.');
 rate('generate-share:'+a.name,30,60*60*1000);
 const token=randomBytes(32).toString('hex'),until=Date.now()+b.hours*3600000;
 await mkdir(resolve(data,'shares'),{recursive:true,mode:0o700});await atomic(shares(rawKey(token)),{owner:a.name,project:id,revision:b.rev,until});
 return json(res,201,{url:new URL('/api/share/'+token,origin).toString(),expires:new Date(until).toISOString()});
 }
 throw statusError(405,'Method not allowed.');
 };
 return createServer({requestTimeout:25000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Content-Security-Policy',csp);
 try{
 const u=new URL(req.url,'http://static.invalid'),p=decodeURIComponent(u.pathname);
 if(p.startsWith('/api/')){await api(req,res,p);return;}
 if(!['GET','HEAD'].includes(req.method))throw statusError(405,'Method not allowed.');
 const requested=p==='/'?'index.html':p.replace(/^\/+/,''),file=resolve(dist,requested),ext=extname(file).slice(1);
 if(!file.startsWith(dist+sep)||!Object.hasOwn(type,ext)||requested.split('/').some(x=>x.startsWith('.')))throw statusError(404,'File not found.');
 const s=await stat(file).catch(()=>null);if(!s?.isFile())throw statusError(404,'File not found.');
 res.writeHead(200,{'Content-Type':type[ext],'Content-Length':s.size,'Cache-Control':p.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache'});
 if(req.method==='HEAD')res.end();else await pipeline(createReadStream(file),res);
 }catch(e){if(!res.headersSent)json(res,e.status??500,{error:e.status?e.message:'Unexpected server error.'});else res.destroy();}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||3000),origin=process.env.BHAIVA_ORIGIN||'http://127.0.0.1:'+port,host=process.env.BHAIVA_BIND||'127.0.0.1';
 const file=process.env.BHAIVA_ACCOUNTS_FILE;
 const input=file?JSON.parse(await readFile(file,'utf8')):{};
 if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT.');
 if(!origin.startsWith('https://')&&host!=='127.0.0.1'&&host!=='::1')throw new Error('Configure HTTPS at a reverse proxy before binding outside loopback.');
 const s=makeServer({accounts:input,origin,data:process.env.BHAIVA_DATA});
 s.listen(port,host,()=>console.log('Bhaiva Studio: '+origin+(Object.keys(input).length?' (workspace API configured)':' (local browser projects)')));
}
