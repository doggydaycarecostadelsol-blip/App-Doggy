const CACHE='facturas-doggy-v15';
const CORE=['/','/index.html','/app.js?v=14','/leer-pdf.js?v=15','/gestoria.js?v=12','/vendor/jszip-3.10.1.min.js','/config.js','/manifest.json','/icon-192-v6.png','/icon-512-v6.png','/icon-maskable-512-v6.png'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)));self.skipWaiting();});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE&&key!==COMPARTIDOS).map(key=>caches.delete(key)))));self.clients.claim();});
const COMPARTIDOS='facturas-pdf-compartidos';
const MAX_PDF=15*1024*1024;
async function recibirFactura(request){
  const destino=new URL('/',self.location.origin);
  try{
    const archivo=(await request.formData()).get('factura');
    if(!(archivo instanceof File)||!archivo.size||archivo.size>MAX_PDF||
       !(await archivo.slice(0,5).text()).startsWith('%PDF-')) throw new Error('PDF no válido');
    const cache=await caches.open(COMPARTIDOS);
    const ahora=Date.now();
    const id=ahora+'-'+crypto.randomUUID();
    await Promise.all((await cache.keys()).filter(clave=>
      ahora-Number(new URL(clave.url).pathname.split('/').pop().split('-')[0])>3600000
    ).map(clave=>cache.delete(clave)));
    await cache.put('/pdf-compartido/'+id,new Response(archivo,{
      headers:{'Content-Type':'application/pdf','X-Nombre-Archivo':encodeURIComponent(archivo.name)}
    }));
    destino.searchParams.set('pdf',id);
  }catch{
    destino.searchParams.set('pdf-error','1');
  }
  return Response.redirect(destino.href,303);
}
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method==='POST'&&url.origin===self.location.origin&&url.pathname==='/recibir-factura'){
    event.respondWith(recibirFactura(event.request));
    return;
  }
if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;event.respondWith(fetch(event.request).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));return response;}).catch(()=>caches.match(event.request).then(hit=>hit||caches.match('/index.html'))));});
