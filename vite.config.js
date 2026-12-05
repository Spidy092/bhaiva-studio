import {defineConfig} from 'vite';
export default defineConfig(({command})=>({
 plugins:command==='build'?[{
 name:'bhaiva-private-content-policy',
 transformIndexHtml:()=>[{tag:'meta',attrs:{'http-equiv':'Content-Security-Policy',content:"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'"},injectTo:'head-prepend'}]
 }]:[],
 build:{target:'es2022',rollupOptions:{output:{manualChunks:id=>id.includes('/node_modules/three/')?'three':undefined}}}
}));
