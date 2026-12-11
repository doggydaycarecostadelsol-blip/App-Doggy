(function () {
  'use strict';

  const fields = 'id,fecha,proveedor,cif,numero_factura,base,iva_porcentaje,iva_importe,total,desglose_iva,forma_pago,categoria,pdf_path,pdf_url';
  const columns = ['Fecha', 'Proveedor', 'CIF', 'N.º factura', 'Base imponible (€)', 'IVA %', 'Cuota IVA (€)',
    'Total (€)', 'Desglose IVA', 'Forma de pago', 'Categoría', 'Archivo PDF'];

  function periodBounds(year, quarter) {
    const month = n => String(n).padStart(2, '0');
    return [`${year}-${month(quarter * 3 - 2)}-01`,
      quarter === 4 ? `${year + 1}-01-01` : `${year}-${month(quarter * 3 + 1)}-01`];
  }

  async function loadQuarter(db, year, quarter) {
    const [start, end] = periodBounds(year, quarter);
    const rows = [];
    const size = 200;
    for (let offset = 0; ; offset += size) {
      const { data, error } = await db.from('facturas').select(fields)
        .gte('fecha', start).lt('fecha', end)
        .order('fecha', { ascending: true }).order('id', { ascending: true })
        .range(offset, offset + size - 1);
      if (error) throw new Error('No se pudieron cargar las facturas del trimestre.');
      rows.push(...data);
      if (data.length < size) return rows;
    }
  }

  function cents(value) {
    if (value === null || value === '' || !Number.isFinite(Number(value))) return NaN;
    const amount = Number(value);
    return Math.sign(amount) * Math.round(Math.abs(amount) * 100 + 1e-8);
  }

  function label(row) {
    return [row.fecha, row.proveedor, row.numero_factura || 'Sin número'].join(' · ');
  }

  function summarize(rows) {
    const totals = { base: 0, vat: 0, total: 0 };
    const seen = new Set();
    const issues = [];
    for (const row of rows) {
      if (!row.pdf_path) issues.push({ row, message: 'PDF pendiente', upload: true });
      else if (seen.has(row.pdf_path)) issues.push({ row, message: 'El PDF está vinculado a otra factura.' });
      seen.add(row.pdf_path);
      const amounts = [cents(row.base), cents(row.iva_importe), cents(row.total)];
      if (!amounts.every(Number.isSafeInteger)) {
        issues.push({ row, message: 'Revisa los importes de esta factura.' });
      } else {
        totals.base += amounts[0];
        totals.vat += amounts[1];
        totals.total += amounts[2];
      }
    }
    return { rows, totals, issues };
  }

  function safeName(value) {
    return String(value || '').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim().slice(0, 100) || 'documento';
  }

  function xmlText(value) {
    return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function invoiceValues(row, path) {
    const detail = Array.isArray(row.desglose_iva) ? row.desglose_iva.map(line =>
      [line?.base + ' €', line?.porcentaje + ' %', line?.iva + ' €'].join(' / ')).join(' | ') : '';
    return [row.fecha, row.proveedor, row.cif, row.numero_factura, cents(row.base) / 100, row.iva_porcentaje,
      cents(row.iva_importe) / 100, cents(row.total) / 100, detail, row.forma_pago, row.categoria, path];
  }

  async function workbook(Zip, rows, totals) {
    const zip = new Zip();
    const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const relations = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const packageRelations = 'http://schemas.openxmlformats.org/package/2006/relationships';
    zip.file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
    </Types>`);
    zip.file('_rels/.rels', `<Relationships xmlns="${packageRelations}"><Relationship Id="rId1" Type="${relations}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    zip.file('xl/workbook.xml', `<workbook xmlns="${main}" xmlns:r="${relations}"><sheets><sheet name="Facturas" sheetId="1" r:id="rId1"/></sheets></workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${packageRelations}">
      <Relationship Id="rId1" Type="${relations}/worksheet" Target="worksheets/sheet1.xml"/>
      <Relationship Id="rId2" Type="${relations}/styles" Target="styles.xml"/>
    </Relationships>`);
    zip.file('xl/styles.xml', `<styleSheet xmlns="${main}">
      <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
      <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
      <borders count="1"><border/></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
        <xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
        <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
        <xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>`);
    const table = [columns, ...rows, ['TOTAL', rows.length + ' facturas', '', '', totals.base / 100, '',
      totals.vat / 100, totals.total / 100, '', '', '', '']];
    const cells = table.map((values, i) => {
      const row = i + 1;
      const bold = i === 0 || i === table.length - 1;
      return `<row r="${row}">${values.map((value, j) => {
        const ref = String.fromCharCode(65 + j) + row;
        return typeof value === 'number'
          ? `<c r="${ref}" s="${bold ? 3 : 1}"><v>${value}</v></c>`
          : `<c r="${ref}" s="${bold ? 2 : 0}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
      }).join('')}</row>`;
    }).join('');
    zip.file('xl/worksheets/sheet1.xml', `<worksheet xmlns="${main}">
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <cols><col min="1" max="1" width="13" customWidth="1"/><col min="2" max="2" width="30" customWidth="1"/>
      <col min="3" max="8" width="20" customWidth="1"/><col min="9" max="9" width="40" customWidth="1"/>
      <col min="10" max="11" width="20" customWidth="1"/><col min="12" max="12" width="60" customWidth="1"/></cols>
      <sheetData>${cells}</sheetData><autoFilter ref="A1:L${rows.length + 1}"/>
    </worksheet>`);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  async function pdfBytes(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (!String.fromCharCode(...bytes.slice(0, 1024)).includes('%PDF-')) throw new Error('El archivo no es un PDF válido.');
    return bytes;
  }

  async function makePackage(Zip, storage, summary, extras, period, progress) {
    const zip = new Zip();
    const hashes = new Set();
    const lines = [];
    let bytesTotal = 0;
    function count(size) {
      bytesTotal += size;
      if (bytesTotal > 120 * 1024 * 1024) throw new Error('La descarga supera 120 MB. Prueba a reducir el tamaño de los PDF o quitar archivos adicionales.');
    }

    for (const [i, row] of summary.rows.entries()) {
      progress(i + 1);
      const { data, error } = await storage.download(row.pdf_path);
      if (error || !data) throw new Error('No se pudo descargar el PDF de ' + label(row) + '.');
      count(data.size);
      let bytes;
      try { bytes = await pdfBytes(data); } catch { throw new Error('El documento de ' + label(row) + ' no se reconoce como PDF.'); }
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join(',');
      if (hashes.has(hash)) throw new Error('Este PDF ya está asociado a otra factura: ' + label(row) + '.');
      hashes.add(hash);
      const filename = String(i + 1).padStart(3, '0') + '-' + safeName(row.proveedor + '-' + (row.numero_factura || row.fecha)) + '.pdf';
      const path = 'Facturas/' + filename;
      zip.file(path, bytes);
      lines.push(invoiceValues(row, path));
    }

    for (const [i, file] of extras.entries()) {
      count(file.size);
      const dot = file.name.lastIndexOf('.');
      const extension = dot > 0 ? file.name.slice(dot).replace(/[^.a-z0-9]/gi, '').slice(0, 12) : '';
      const name = safeName(dot > 0 ? file.name.slice(0, dot) : file.name);
      zip.file('Documentos adicionales/' + String(i + 1).padStart(2, '0') + '-' + name + extension,
        new Uint8Array(await file.arrayBuffer()));
    }
    zip.file('Listado-facturas-' + period + '.xlsx', await workbook(Zip, lines, summary.totals));
    return zip.generateAsync({ type: 'blob', compression: 'STORE' });
  }

  window.montarGestoriaFacturas = function ({ db, show, money, refresh }) {
    const $ = id => document.getElementById(id);
    const year = $('gestoria-year');
    const quarter = $('gestoria-quarter');
    const files = $('gestoria-files');
    const review = $('gestoria-review');
    const prepare = $('gestoria-send');
    const back = $('gestoria-back');
    const status = $('gestoria-status');
    const download = $('gestoria-download');
    const storage = db.storage.from('facturas-pdf');
    let preview = null;
    let busy = false;
    let downloadUrl = '';

    function setBusy(value) {
      busy = value;
      for (const control of [year, quarter, files, review, back]) control.disabled = value;
      prepare.disabled = value || !preview?.rows.length || Boolean(preview?.issues.length);
      $('gestoria-problems').querySelectorAll('input').forEach(input => { input.disabled = value; });
    }

    function clearDownload() {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
      downloadUrl = '';
      download.removeAttribute('href');
      download.classList.add('hidden');
    }

    async function addPdf(row, file) {
      if (busy || !file) return;
      clearDownload();
      setBusy(true);
      status.textContent = 'Guardando PDF de ' + label(row) + '…';
      try {
        await pdfBytes(file);
        const path = row.fecha.slice(0, 4) + '/' + crypto.randomUUID() + '.pdf';
        const upload = await storage.upload(path, file, { contentType: 'application/pdf' });
        if (upload.error) throw new Error('Supabase no pudo guardar el archivo.');
        const update = await db.from('facturas').update({ pdf_path: path }).eq('id', row.id).is('pdf_path', null).select('id');
        if (update.error) throw new Error('No se pudo confirmar la vinculación del PDF. Revisa el trimestre antes de reintentar.');
        if (!update.data.length) {
          await storage.remove([path]);
          throw new Error('La factura ya tiene un PDF o no se puede actualizar. Revisa el trimestre.');
        }
        await load();
        status.textContent = 'PDF incorporado. ' + status.textContent;
        void refresh();
      } catch (error) {
        status.textContent = error.message || 'No se pudo incorporar el PDF.';
      } finally {
        setBusy(false);
      }
    }

    function render() {
      const issues = $('gestoria-problems');
      issues.replaceChildren(...preview.issues.map(({ row, message, upload }) => {
        const li = document.createElement('li');
        li.append(label(row) + ' · ' + message);
        if (upload) {
          let original;
          try {
            const url = new URL(row.pdf_url);
            if (url.origin === 'https://drive.google.com') original = url;
          } catch {}
          if (original) {
            const link = document.createElement('a');
            link.href = original.href;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = 'Abrir PDF antiguo en Drive';
            li.append(link);
          }
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.pdf,application/pdf';
          input.setAttribute('aria-label', 'Incorporar PDF de ' + label(row));
          input.onchange = () => {
            const file = input.files[0];
            input.value = '';
            void addPdf(row, file);
          };
          li.append(input);
        }
        return li;
      }));
      issues.classList.toggle('hidden', !preview.issues.length);
      $('gestoria-summary').classList.remove('hidden');
      $('gestoria-count').textContent = preview.rows.length;
      for (const [key, amount] of Object.entries(preview.totals)) $('gestoria-' + key).textContent = money(amount / 100);
    }

    async function load() {
      preview = summarize(await loadQuarter(db, Number(year.value), Number(quarter.value)));
      render();
      status.textContent = !preview.rows.length ? 'No hay facturas en este trimestre.' :
        preview.issues.length ? 'Resuelve los documentos o importes pendientes antes de preparar el ZIP.' :
          'Trimestre revisado. Ya puedes preparar el ZIP.';
    }

    function reset() {
      clearDownload();
      preview = null;
      $('gestoria-summary').classList.add('hidden');
      status.textContent = '';
      setBusy(false);
    }

    $('gestoria-form').onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      reset();
      setBusy(true);
      status.textContent = 'Revisando el trimestre…';
      try { await load(); } catch (error) { status.textContent = error.message; }
      finally { setBusy(false); }
    };

    prepare.onclick = async () => {
      if (busy || !preview?.rows.length || preview.issues.length) return;
      clearDownload();
      setBusy(true);
      status.textContent = 'Preparando el ZIP…';
      try {
        if (!window.JSZip) throw new Error('No se cargó el generador de ZIP. Recarga la app.');
        const y = Number(year.value);
        const q = Number(quarter.value);
        const period = y + '-T' + q;
        const expected = JSON.stringify(preview.rows);
        const check = async () => {
          if (JSON.stringify(await loadQuarter(db, y, q)) === expected) return;
          reset();
          throw new Error('Las facturas han cambiado. Revisa el trimestre de nuevo.');
        };
        await check();
        const blob = await makePackage(window.JSZip, storage, preview, Array.from(files.files), period,
          index => { status.textContent = 'Comprobando PDF ' + index + ' de ' + preview.rows.length + '…'; });
        await check();
        downloadUrl = URL.createObjectURL(blob);
        download.href = downloadUrl;
        download.download = 'Doggy-Facturas-' + period + '.zip';
        download.classList.remove('hidden');
        status.textContent = 'ZIP listo. Descárgalo y adjúntalo al correo de la gestoría.';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        setBusy(false);
      }
    };

    year.oninput = reset;
    quarter.onchange = reset;
    files.onchange = () => {
      clearDownload();
      if (preview && !preview.issues.length) status.textContent = 'Prepara el ZIP con los documentos seleccionados.';
    };
    back.onclick = () => { reset(); show('home'); };

    return () => {
      if (busy) return;
      const today = new Date();
      year.value = today.getFullYear();
      year.max = today.getFullYear() + 1;
      quarter.value = Math.ceil((today.getMonth() + 1) / 3);
      files.value = '';
      reset();
      show('gestoria-screen');
    };
  };
})();
