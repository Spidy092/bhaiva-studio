import {parseDxf} from './ingest.js';
self.onmessage=e=>{
 try{self.postMessage({value:parseDxf(e.data)});}
 catch(error){self.postMessage({error:error.message||'DXF parser failed.'});}
};
