(function(){'use strict';
const cfg=window.FACTURAS_CONFIG,db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY),$=id=>document.getElementById(id);let rows=[],providers=new Map(),editingRow=null,returnView='home',invoicePeriod=currentQuarter(),providerPeriod=currentQuarter();
const parametrosDoggy=new URL(location.href).searchParams,integracionDoggy=parametrosDoggy.get('modo')==='gasto';
let integracionDoggyPreparada=false;
const claveBorradorDoggy=integracionDoggy?'factura-gasto-borrador-'+(parametrosDoggy.get('gasto_id')||'nuevo'):'';
const money=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(Number(n)||0),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),key=v=>String(v||'').trim().toLocaleLowerCase('es-ES').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');function currentQuarter(){return String(Math.ceil((new Date().getMonth()+1)/3));}function qLabel(q){return q==='A'?'Anual':q+'º TRIMESTRE';}function dateEs(v){if(!v)return'';const[y,m,d]=v.split('-');return`${d}/${m}/${y}`;}$('legacy-link').href=cfg.APP_ANTERIOR_URL;
function show(id){document.querySelectorAll('.screen').forEach(x=>x.classList.add('hidden'));$(id).classList.remove('hidden');$('app-viewport').scrollTop=0;}const openGestoria=window.montarGestoriaFacturas({db,show,money,refresh:load});
function go(view){if(view==='gestoria')openGestoria();else if(view==='form')openForm(null,'home');else if(view==='invoices'){show('invoices-screen');renderPeriods('invoice');renderInvoices();}else if(view==='search'){show('search-screen');$('invoice-search').value='';renderSearch();setTimeout(()=>$('invoice-search').focus(),80);}else if(view==='providers'){show('providers-screen');renderPeriods('provider');renderProviders();}else show('home');}
async function load(){const{data,error}=await db.from('facturas').select('*').order('fecha',{ascending:false}).order('id',{ascending:false});if(error){alert(error.message);return;}rows=data||[];buildProviders();if(!$('home').classList.contains('hidden'))show('home');}function buildProviders(){providers=new Map();rows.forEach(r=>{const k=key(r.proveedor);if(k&&!providers.has(k))providers.set(k,r);});}
function periodRows(period){const year=new Date().getFullYear();return rows.filter(r=>Number(r.anio)===year&&(period==='A'||String(r.trimestre||'').startsWith(period)));}function periodButtons(selected,type){return['1','2','3','4','A'].map(p=>`<button data-${type}-period="${p}" class="${p===selected?'active':''}">${p==='A'?'Anual':p+'º Trimestre'}</button>`).join('');}function renderPeriods(type){$(type+'-periods').innerHTML=periodButtons(type==='invoice'?invoicePeriod:providerPeriod,type);}
function invoiceHtml(r){return`<article class="invoice"><div class="invoice-head"><div><div class="provider-name">${esc(r.proveedor)}</div><div class="date">${dateEs(r.fecha)} · ${esc(r.numero_factura||'Sin número')}</div></div><div class="amount">${money(r.total)}</div></div><div class="tags">${r.categoria?`<span class="tag">${esc(r.categoria)}</span>`:''}${r.forma_pago?`<span class="tag">${esc(r.forma_pago)}</span>`:''}</div><div class="actions">${r.pdf_path?`<button data-doc="${r.id}">Ver PDF</button>`:(r.pdf_url?`<a href="${esc(r.pdf_url)}" target="_blank">Ver PDF</a>`:'')}<button data-edit="${r.id}">Editar</button><button data-delete="${r.id}">Eliminar</button></div></article>`;}
function renderInvoices(){const list=periodRows(invoicePeriod);$('invoice-count').textContent=list.length;$('invoice-total').textContent=money(list.reduce((a,r)=>a+Number(r.total||0),0));$('invoice-list').innerHTML=list.length?list.map(invoiceHtml).join(''):'<div class="empty">No hay facturas en este periodo.</div>';}function centimosBusqueda(texto){
 const valor=texto.trim().replace(/\s/g,'').replace(/€$/,'');
 if(/^[-+]?\d+(?:[.,]\d{1,2})?$/.test(valor))
  return Math.round(Number(valor.replace(',','.'))*100);
 if(/^[-+]?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(valor))
  return Math.round(Number(valor.replace(/\./g,'').replace(',','.'))*100);
 return null;
}
function renderSearch(){
 const texto=$('invoice-search').value,q=key(texto),importe=centimosBusqueda(texto);
 const lista=q?rows.filter(r=>importe===null
  ? key([r.proveedor,r.cif,r.numero_factura].join(' ')).includes(q)
  : r.total!=null && r.total!=='' && Math.round(Number(r.total)*100)===importe):[];
 $('search-count').textContent=q?`${lista.length} resultados`:'Escribe para buscar en todas las facturas.';
 $('search-list').innerHTML=lista.map(invoiceHtml).join('');
}
function renderProviders(){const q=key($('provider-search').value),group=new Map();periodRows(providerPeriod).forEach(r=>{const k=key(r.proveedor);if(!group.has(k))group.set(k,{nombre:r.proveedor,cif:r.cif,total:0,count:0});const p=group.get(k);p.total+=Number(r.total||0);p.count++;});const list=[...group.values()].filter(p=>!q||key(p.nombre+' '+p.cif).includes(q)).sort((a,b)=>b.total-a.total);$('provider-list').innerHTML=list.length?list.map(p=>`<article class="provider-card"><div class="provider-head"><div><div class="provider-name">${esc(p.nombre)}</div><div class="date">${esc(p.cif||'Sin CIF')} · ${p.count} facturas</div></div><div class="amount">${money(p.total)}</div></div></article>`).join(''):'<div class="empty">No hay proveedores en este periodo.</div>';}
function providerSuggestions(){const box=$('provider-suggestions'),q=key($('proveedor').value);if(!q){box.classList.add('hidden');return;}const ms=[...providers.values()].filter(p=>key(p.proveedor).includes(q)).sort((a,b)=>(key(a.proveedor).startsWith(q)?0:1)-(key(b.proveedor).startsWith(q)?0:1)||a.proveedor.localeCompare(b.proveedor,'es')).slice(0,8);box.innerHTML=ms.map(p=>`<button type="button" data-provider="${esc(key(p.proveedor))}"><strong>${esc(p.proveedor)}</strong><small>${esc(p.cif||'')} · ${esc(p.categoria||'')}</small></button>`).join('');box.classList.toggle('hidden',!ms.length);}function chooseProvider(p){if(!p)return;$('proveedor').value=p.proveedor;$('cif').value=p.cif||'';$('categoria').value=p.categoria||'';$('provider-suggestions').classList.add('hidden');}
function addVatLine(x={base:'',porcentaje:21,iva:0}){const el=document.createElement('div');el.className='vat-line';if(x.ivaFijado)el.dataset.ivaFijado='1';el.innerHTML=`<div><label>Base</label><input class="vat-base" type="number" step="0.01" value="${esc(x.base??'')}"></div><div><label>IVA %</label><input class="vat-rate" type="number" step="0.01" value="${esc(x.porcentaje??21)}"></div><div><label>Cuota IVA</label><input class="vat-quota" readonly value="${esc(x.iva??0)}"></div><button type="button" class="vat-remove">×</button>`;$('vat-lines').appendChild(el);calcVat();}function setVat(row){$('vat-lines').innerHTML='';let ls=row?.desglose_iva;if(!Array.isArray(ls)||!ls.length)ls=row?[{base:row.base||0,porcentaje:row.iva_porcentaje==='MIXTO'?21:(Number(row.iva_porcentaje)||0),iva:row.iva_importe||0}]:[{base:'',porcentaje:21,iva:0}];ls.forEach(addVatLine);calcVat();}function calcVat(){let bc=0,ic=0,ls=[...document.querySelectorAll('.vat-line')];ls.forEach(l=>{const b=Number(l.querySelector('.vat-base').value)||0,p=Number(l.querySelector('.vat-rate').value)||0,i=l.dataset.ivaFijado==='1'?(Number(l.querySelector('.vat-quota').value)||0):Math.round(b*p)/100;l.querySelector('.vat-quota').value=i.toFixed(2);bc+=Math.round(b*100);ic+=Math.round(i*100);});$('base').value=(bc/100).toFixed(2);$('iva_importe').value=(ic/100).toFixed(2);$('total').value=((bc+ic)/100).toFixed(2);$('iva_porcentaje').value=ls.length>1?'MIXTO':(ls[0]?.querySelector('.vat-rate').value||'');}function vatData(){return[...document.querySelectorAll('.vat-line')].map(l=>({base:Number(l.querySelector('.vat-base').value)||0,porcentaje:Number(l.querySelector('.vat-rate').value)||0,iva:Number(l.querySelector('.vat-quota').value)||0}));}
let pdfCompartido=null;
let comprobandoCompartido=false;
async function abrirPdfCompartido(){
 if(comprobandoCompartido)return;
 const url=new URL(location.href),id=url.searchParams.get('pdf'),fallo=url.searchParams.has('pdf-error');
 if(!id&&!fallo)return;
 comprobandoCompartido=true;
 url.searchParams.delete('pdf');
 url.searchParams.delete('pdf-error');
 history.replaceState(history.state,'',url);
 try{
  if(fallo||!/^\d{13}-[0-9a-f-]{36}$/i.test(id)||Date.now()-Number(id.slice(0,13))>3600000)
   throw new Error('No se pudo recibir el PDF. Abre el archivo y vuelve a compartirlo.');
  const cache=await caches.open('facturas-pdf-compartidos'),ruta='/pdf-compartido/'+id;
  const respuesta=await cache.match(ruta);
  if(!respuesta)throw new Error('El PDF compartido ya no está disponible.');
  const nombre=decodeURIComponent(respuesta.headers.get('X-Nombre-Archivo')||'factura.pdf');
  const archivo=new File([await respuesta.blob()],nombre,{type:'application/pdf'});
  await cache.delete(ruta);
  openForm(null,'home');
  pdfCompartido=archivo;
  const estado=$('documento-actual');
  estado.textContent=nombre+' · Leyendo datos…';
  const inicial=Object.fromEntries(['numero_factura','fecha','proveedor','cif'].map(k=>[k,$(k).value]));
  const ivaInicial=JSON.stringify(vatData());
  try{
   const datos=await window.FacturasPdf.leer(archivo);
   if(pdfCompartido!==archivo||$('documento').files.length||$('form-screen').classList.contains('hidden'))return;
   for(const k of Object.keys(inicial))if(datos[k]&&$(k).value===inicial[k])$(k).value=datos[k];
   if(datos.desglose_iva&&JSON.stringify(vatData())===ivaInicial)setVat(datos);
   estado.textContent=nombre+' · PDF adjunto. Revisa los datos antes de guardar.';
   if(datos.fechaSugerida)estado.textContent+=' Se ha sugerido la fecha de envío.';
  }catch{
   if(pdfCompartido===archivo&&!$('documento').files.length)
    estado.textContent=nombre+' · PDF adjunto. Completa los datos a mano.';
  }
 }catch(error){alert(error.message);}
 finally{comprobandoCompartido=false;}
}
function openForm(row,back){pdfCompartido=null;editingRow=row||null;returnView=back||'invoices';$('form-title').textContent=row?'Editar Factura':'Nueva Factura';['id','fecha','proveedor','cif','numero_factura','forma_pago','categoria'].forEach(k=>$(k).value=row?.[k]??'');setVat(row);$('documento').value='';$('documento-actual').textContent=(row?.pdf_path||row?.pdf_url)?'Documento guardado. Selecciona otro para sustituirlo.':'';if(!row){$('fecha').value=new Date().toISOString().slice(0,10);$('forma_pago').value='Otro';}show('form-screen');}
function guardarBorradorGasto(){
 if(!integracionDoggy||!claveBorradorDoggy||$('form-screen').classList.contains('hidden'))return;
 try{sessionStorage.setItem(claveBorradorDoggy,JSON.stringify({
  fecha:$('fecha').value,proveedor:$('proveedor').value,cif:$('cif').value,
  numero_factura:$('numero_factura').value,forma_pago:$('forma_pago').value,
  categoria:$('categoria').value,desglose_iva:vatData()
 }));}catch(_e){}
}
function restaurarBorradorGasto(){
 if(!claveBorradorDoggy)return false;
 try{
  const b=JSON.parse(sessionStorage.getItem(claveBorradorDoggy)||'null');
  if(!b)return false;
  ['fecha','proveedor','cif','numero_factura','forma_pago','categoria'].forEach(k=>{if(b[k]!=null)$(k).value=b[k];});
  if(Array.isArray(b.desglose_iva)&&b.desglose_iva.length)setVat({desglose_iva:b.desglose_iva});
  return true;
 }catch(_e){return false;}
}
function prepararFacturaDesdeGasto(){
 if(integracionDoggyPreparada)return;
 integracionDoggyPreparada=true;
 const id=parametrosDoggy.get('factura_id'),existente=id&&rows.find(r=>String(r.id)===String(id));
 openForm(existente||null,'home');
 if(existente)return;
 const fecha=parametrosDoggy.get('fecha'),categoria=parametrosDoggy.get('categoria'),metodo=parametrosDoggy.get('metodo'),total=Number(parametrosDoggy.get('total'));
 if(fecha)$('fecha').value=fecha;
 if(categoria)$('categoria').value=categoria;
 if(metodo)$('forma_pago').value=key(metodo).includes('banco')?'Transferencia':'Efectivo';
 const llevaIva=parametrosDoggy.get('iva')==='1';
 if(isFinite(total)&&total>0){
  const tipo=llevaIva?21:0,base=llevaIva?Math.round(total/1.21*100)/100:total;
  setVat({desglose_iva:[{base,porcentaje:tipo,iva:Math.round((total-base)*100)/100,ivaFijado:llevaIva}]});
 }
 restaurarBorradorGasto();
 $('documento-actual').textContent='Datos del gasto preparados. Adjunta la foto o el PDF para completar la factura.';
}
async function asPdf(file){if(file.type==='application/pdf')return file;const b=await createImageBitmap(file,{imageOrientation:'from-image'}),s=Math.min(1,1800/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);c.getContext('2d').drawImage(b,0,0,c.width,c.height);b.close();const jpg=await new Promise(r=>c.toBlob(r,'image/jpeg',.86)),pdf=await PDFLib.PDFDocument.create(),img=await pdf.embedJpg(await jpg.arrayBuffer()),portrait=img.height>=img.width,page=pdf.addPage(portrait?[595.28,841.89]:[841.89,595.28]),size=img.scaleToFit(page.getWidth()-40,page.getHeight()-40);page.drawImage(img,{x:(page.getWidth()-size.width)/2,y:(page.getHeight()-size.height)/2,width:size.width,height:size.height});return new File([await pdf.save()],'factura.pdf',{type:'application/pdf'});}
function claveFactura(valor){
 return String(valor??'').replace(/\s/g,'').toUpperCase();
}
function claveCif(valor){
 return claveFactura(valor).replace(/[.-]/g,'');
}
async function facturaDuplicada(item,id){
 const numero=claveFactura(item.numero_factura),cif=claveCif(item.cif);
 if(!numero||!cif)return false;
 const pagina=100;
 for(let desde=0;;desde+=pagina){
  const {data,error}=await db.from('facturas').select('id,cif,numero_factura')
   .order('id').range(desde,desde+pagina-1);
  if(error)throw new Error('No se pudo comprobar si la factura ya existe: '+error.message);
  if(data.some(r=>String(r.id)!==String(id)&&claveCif(r.cif)===cif&&claveFactura(r.numero_factura)===numero))
   return true;
  if(data.length<pagina)return false;
 }
}
async function save(e){
 e.preventDefault();
 const boton=$('save');
 if(boton.disabled)return;
 calcVat();
 const id=$('id').value,fecha=$('fecha').value,item={fecha,proveedor:$('proveedor').value.trim(),cif:$('cif').value.trim(),numero_factura:$('numero_factura').value.trim(),base:Number($('base').value),iva_porcentaje:$('iva_porcentaje').value,iva_importe:Number($('iva_importe').value),total:Number($('total').value),desglose_iva:vatData(),forma_pago:$('forma_pago').value,categoria:$('categoria').value.trim(),trimestre:qLabel(String(Math.ceil(Number(fecha.slice(5,7))/3))),anio:Number(fecha.slice(0,4)),updated_at:new Date().toISOString()};
 boton.disabled=true;
 const anterior=editingRow?.pdf_path;
 const seleccionado=$('documento').files[0]||pdfCompartido;
 const duplicada='Esta factura ya está registrada con el mismo CIF y número de factura.';
 try{
  if(await facturaDuplicada(item,id)){alert(duplicada);return;}
  if(seleccionado){
   try{
    const archivo=await asPdf(seleccionado);
    const ruta=`${fecha.slice(0,4)}/${Date.now()}-${crypto.randomUUID()}.pdf`;
    const subida=await db.storage.from('facturas-pdf').upload(ruta,archivo,{contentType:'application/pdf'});
    if(subida.error)throw subida.error;
    item.pdf_path=ruta;
   }catch(error){alert('No se pudo guardar el documento: '+error.message);return;}
  }
  const operacion=id?db.from('facturas').update(item).eq('id',id).select('id').single():db.from('facturas').insert(item).select('id').single();
  const {data:guardada,error}=await operacion;
  if(error){
   if(error.code==='23505'&&error.message.includes('facturas_cif_numero_unicos')){
    if(item.pdf_path)await db.storage.from('facturas-pdf').remove([item.pdf_path]);
    alert(duplicada);
   }else alert(error.message);
   return;
  }
  if(item.pdf_path&&anterior)await db.storage.from('facturas-pdf').remove([anterior]);
  await load();
  if(integracionDoggy){
   try{sessionStorage.removeItem(claveBorradorDoggy);}catch(_e){}
   window.parent.postMessage({tipo:'doggy-factura-guardada',facturaId:(guardada&&guardada.id)||id,proveedor:item.proveedor,numero:item.numero_factura,total:item.total},location.origin);
   return;
  }
  go(returnView);
 }catch(error){alert(error.message);}
 finally{boton.disabled=false;}
}
async function openDoc(id){const r=rows.find(x=>String(x.id)===String(id)),{data,error}=await db.storage.from('facturas-pdf').createSignedUrl(r.pdf_path,300);if(error)alert(error.message);else window.open(data.signedUrl,'_blank');}async function remove(id){if(!confirm('¿Eliminar esta factura?'))return;const r=rows.find(x=>String(x.id)===String(id)),{error}=await db.from('facturas').delete().eq('id',id);if(error){alert(error.message);return;}if(r?.pdf_path)await db.storage.from('facturas-pdf').remove([r.pdf_path]);await load();renderInvoices();renderSearch();}
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));document.querySelectorAll('#form-screen [data-back]').forEach(b=>b.onclick=()=>go(returnView));document.querySelectorAll('#invoices-screen [data-back],#search-screen [data-back],#providers-screen [data-back]').forEach(b=>b.onclick=()=>go('home'));$('invoice-periods').onclick=e=>{const p=e.target.dataset.invoicePeriod;if(p){invoicePeriod=p;renderPeriods('invoice');renderInvoices();}};$('provider-periods').onclick=e=>{const p=e.target.dataset.providerPeriod;if(p){providerPeriod=p;renderPeriods('provider');renderProviders();}};$('invoice-search').oninput=renderSearch;$('provider-search').oninput=renderProviders;function listClick(e,view){const edit=e.target.dataset.edit,del=e.target.dataset.delete,doc=e.target.dataset.doc;if(edit)openForm(rows.find(r=>String(r.id)===edit),view);if(del)remove(del);if(doc)openDoc(doc);}$('invoice-list').onclick=e=>listClick(e,'invoices');$('search-list').onclick=e=>listClick(e,'search');$('proveedor').oninput=providerSuggestions;$('proveedor').onfocus=providerSuggestions;$('proveedor').onblur=()=>setTimeout(()=>$('provider-suggestions').classList.add('hidden'),180);$('provider-suggestions').onclick=e=>{const b=e.target.closest('[data-provider]');if(b)chooseProvider(providers.get(b.dataset.provider));};$('add-vat').onclick=()=>addVatLine({base:'',porcentaje:10,iva:0});$('vat-lines').oninput=e=>{const l=e.target.closest('.vat-line');if(l)delete l.dataset.ivaFijado;calcVat();};$('vat-lines').onclick=e=>{const b=e.target.closest('.vat-remove');if(b&&document.querySelectorAll('.vat-line').length>1){b.closest('.vat-line').remove();calcVat();}};$('invoice-form').onsubmit=save;
$('documento').addEventListener('change',()=>{
 guardarBorradorGasto();
 if($('documento').files.length&&pdfCompartido){
  pdfCompartido=null;
  $('documento-actual').textContent='';
 }
});
$('invoice-form').addEventListener('input',guardarBorradorGasto);
$('invoice-form').addEventListener('change',guardarBorradorGasto);
$('login-form').onsubmit=async e=>{e.preventDefault();$('login-error').textContent='';const{error}=await db.auth.signInWithPassword({email:$('login-email').value.trim(),password:$('login-password').value});if(error)$('login-error').textContent='Correo o contraseña incorrectos.';};$('logout').onclick=()=>db.auth.signOut();async function iniciarConSesion(){await load();if(integracionDoggy)prepararFacturaDesdeGasto();else void abrirPdfCompartido();}db.auth.onAuthStateChange((_e,s)=>{if(s){$('login-screen').classList.add('hidden');void iniciarConSesion();}else{$('login-screen').classList.remove('hidden');}});db.auth.getSession().then(({data})=>{if(data.session){$('login-screen').classList.add('hidden');void iniciarConSesion();}});
})();
