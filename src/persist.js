const DB='bhaiva-studio-v1';
let conn;
function open(){
 if(!conn)conn=new Promise((yes,no)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error);});
 return conn;
}
async function request(mode,fn){const db=await open();return new Promise((yes,no)=>{const tx=db.transaction('projects',mode);const req=fn(tx.objectStore('projects'));tx.oncomplete=()=>yes(req.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}
export const getProjects=()=>request('readonly',s=>s.getAll());
export const saveProject=p=>request('readwrite',s=>s.put(p));
export const deleteProject=id=>request('readwrite',s=>s.delete(id));
