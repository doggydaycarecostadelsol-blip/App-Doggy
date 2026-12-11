(function(){
  'use strict';
  const base='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
  const meses=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

  function buscarFecha(texto, etiqueta){
    const patron=new RegExp(etiqueta+'[ \t:]*\\s*(\\d{1,2})\\s+(?:de\\s+)?([a-z]+)\\s+(?:de\\s+)?(\\d{4})','i');
    const campos=texto.match(patron);
    if(!campos)return undefined;
    const dia=Number(campos[1]),mes=meses.indexOf(campos[2].toLowerCase())+1,anio=Number(campos[3]);
    if(!mes||dia<1||dia>new Date(Date.UTC(anio,mes,0)).getUTCDate())return undefined;
    return campos[3]+'-'+String(mes).padStart(2,'0')+'-'+String(dia).padStart(2,'0');
  }

  function analizar(texto){
    if(!/amazon/i.test(texto))return {};
    const numero=texto.match(/(?:Número|N[. ]*[º°o])\s+(?:del documento|de (?:la )?factura)[ :]*\s+([A-Z0-9][A-Z0-9/-]{4,})(?=\s|$)/i)?.[1];
    const fechaFactura=buscarFecha(texto,'Fecha (?:de (?:la )?factura(?:[ \t]*/[ \t]*Fecha de la entrega)?|de emisi[oó]n)');
    const fechaEnvio=fechaFactura?undefined:buscarFecha(texto,'Fecha de env[ií]o');
    const vendedor=texto.match(/Vendido por\s+([^\n]+)\n\s*IVA\s+([A-Z0-9]+)/i);
    const iva=texto.match(/^\s*(\d{1,2}(?:[.,]\d+)?)\s*%\s+([\d.,]+)\s*€\s+([\d.,]+)\s*€\s*$/m);
    const total=texto.match(/^\s*Total\s+([\d.,]+)\s*€\s*$/m);
    const euros=s=>Number(s.replace(/\./g,'').replace(',','.'));
    const centimos=n=>Math.round(n*100);
    let desglose;
    if(iva&&total){
      const base=euros(iva[2]), cuota=euros(iva[3]);
      const porcentaje=Number(iva[1].replace(',','.'));
      const filasIVA=texto.match(/^\s*\d{1,2}(?:[.,]\d+)?\s*%\s+[\d.,]+\s*€\s+[\d.,]+\s*€\s*$/gm)||[];
      if(filasIVA.length===1&&centimos(base+cuota)===centimos(euros(total[1]))&&Math.round(base*porcentaje)===centimos(cuota))
        desglose=[{base,porcentaje,iva:cuota}];
    }
    return {
      numero_factura:numero,
      fecha:fechaFactura||fechaEnvio,
      fechaSugerida:!!fechaEnvio,
      proveedor:vendedor?.[1].trim().toUpperCase(),
      cif:vendedor?.[2].toUpperCase(),
      desglose_iva:desglose
    };
  }

  async function leer(archivo){
    const pdfjs=await import(base+'pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
    const tarea=pdfjs.getDocument({data:new Uint8Array(await archivo.arrayBuffer()),isEvalSupported:false});
    try{
      const documento=await tarea.promise;
      const pagina=await documento.getPage(1);
      const contenido=await pagina.getTextContent();
      const lineas=new Map();
      for(const item of contenido.items){
        if(!item.str?.trim()||!item.transform)continue;
        const y=Math.round(item.transform[5]);
        if(!lineas.has(y))lineas.set(y,[]);
        lineas.get(y).push(item);
      }
      const texto=[...lineas.entries()].sort((a,b)=>b[0]-a[0]).map(([,items])=>
        items.sort((a,b)=>a.transform[4]-b.transform[4]).map(item=>item.str.trim()).join(' ')
      ).join('\n');
      return analizar(texto);
    }finally{
      await tarea.destroy();
    }
  }

  window.FacturasPdf={leer,analizar};
})();
