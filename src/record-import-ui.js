import {MAX_IMPORT_BYTES} from './data-transfer.js';
import {CATCH_UP_MODULES} from './catch-up.js';
import {RECORD_IMPORT_COLUMNS,parseRecordFile,prepareRecordImport,recordImportTemplate} from './record-import.js';

export function registerRecordImportUI(app) {
  const {t,esc,icon,nav}=app;
  let module='',source='',filename='',text='',parsed=null,preview=null,error='',busy=false,page=0,options={},fingerprint='',importNow;
  const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,'_');
  const label=m=>t(CATCH_UP_MODULES[m][0],CATCH_UP_MODULES[m][1]);
  const repaint=()=>app.render();
  function reset(m){module=m;source='';filename='';text='';parsed=null;preview=null;error='';page=0;options={mapping:{},decisions:{},decimalSeparator:'.',dateFormat:'ISO',allowBalanceImpact:false};}
  function refresh(){preview=prepareRecordImport(parsed,app.state,{...options,source,now:importNow});fingerprint=JSON.stringify(app.state);}
  const check=(name,es,en,value)=>`<label class="catch-check"><input type="checkbox" name="${name}" ${value?'checked':''}><span>${esc(t(es,en))}</span></label>`;
  const select=(name,es,en,choices,value)=>`<label class="field"><span>${esc(t(es,en))}</span><select name="${name}">${choices.map(([key,title])=>`<option value="${esc(key)}" ${String(value)===String(key)?'selected':''}>${esc(title)}</option>`).join('')}</select></label>`;
  function referenceHTML(){
    const collections={money:[['Cuentas','Accounts',app.state.accounts,'name'],['Categorías','Categories',app.state.moneyCategories,'name']],gym:[['Rutinas','Routines',app.state.routines,'title']],habits:[['Hábitos','Habits',app.state.habits,'title']],medication:[['Medicación','Medication',app.state.medication,'medication']]};
    return `<details><summary>${t('Cómo llenar la plantilla y vincular registros','How to fill in the template and link records')}</summary><p class="catch-hint">${t('Usa referencias únicas y estables por registro. Las series de una sesión o los alimentos de una comida comparten referencia. Fechas AAAA-MM-DD, horas HH:mm; hora real de medicación con zona, por ejemplo 2026-12-21T03:00:00-05:00. Campos opcionales vacíos, no ceros inventados.','Use unique stable references. Sets in a session or foods in a meal share one reference. Dates YYYY-MM-DD, times HH:mm; actual medication times include a timezone, e.g. 2026-12-21T03:00:00-05:00. Leave unknown optional fields blank.')}</p><p class="catch-hint">${t('Dinero: ingreso, gasto, transferencia o ajuste; importes positivos salvo ajustes. Hábitos: total, objetivo y unidad de ese día. Comidas: consumida o planificada; macros opcionales como totales de la comida. Tomas: tomada, omitida o pendiente, nunca inferidas. Tareas pasadas: solo completadas. Eventos: se importan sin avisos; puedes configurarlos después.','Money: ingreso, gasto, transferencia or ajuste; positive amounts except adjustments. Habits: daily total, goal and unit. Meals: consumida or planificada; optional nutrients are meal totals. Doses: tomada, omitida or pendiente, never inferred. Past tasks must be completed. Events import without alerts; configure them afterwards.')}</p>${(collections[module]??[]).map(([es,en,records,key])=>`<h3>${t(es,en)}</h3><ul class="catch-results">${(records??[]).filter(r=>!r.archived).map(r=>`<li>${esc(key==='medication'?r.schedules?.at(-1)?.name:r[key])} · <code>${esc(r.id)}</code>${r.currency?` · ${esc(r.currency)}`:''}</li>`).join('')}</ul>`).join('')}</details>`;
  }
  function previewHTML(){
    if(!preview)return '';
    const rows=preview.rows.slice(page*50,page*50+50);
    return `<section class="card catch-card" aria-labelledby="ri-preview-title"><h2 id="ri-preview-title">${t('Revisa antes de guardar','Review before saving')}</h2><div class="catch-counts" role="status"><span>${preview.counts.imported} ${t('por añadir','to add')}</span><span>${preview.counts.skipped} ${t('por omitir','to skip')}</span><span>${preview.counts.errors} ${t('con error','with errors')}</span><span>${preview.counts.pendingReview} ${t('por verificar','to verify')}</span></div><p class="catch-hint">${t('Una coincidencia no confirma un duplicado. Elige «Ya existe: no importar» o «Es otro: añadir». No se reemplazan datos existentes.','A match does not prove duplication. Choose “Already exists: skip” or “Different record: add”. Existing data is never overwritten.')}</p>
      ${preview.balanceEffects.map(effect=>`<p class="catch-notice">${esc(app.state.accounts.find(a=>a.id===effect.accountId)?.name??effect.accountId)}: ${esc(app.currency(effect.beforeCents,effect.currency))} → ${esc(app.currency(effect.afterCents,effect.currency))}</p>`).join('')}
      ${preview.warnings.map(w=>`<p class="catch-notice">${esc(t(w.message,'Opening balances or adjustments may already include these transactions. Verify the resulting balance before confirming.'))}</p>`).join('')}
      <form data-form="ri-review" class="catch-stack"><ol class="catch-results" start="${page*50+1}">${rows.map(row=>{
        const input=parsed.rows.find(r=>r.line===row.line),details=Object.values(input?.values??{}).filter(Boolean).join(' · ');
        const duplicate=preview.duplicates.find(d=>d.line===row.line);
        const choice=options.decisions[row.line]??(row.status==='possible'||row.status==='error'?'review':'add');
        return `<li class="${row.status==='error'?'is-error':row.status==='possible'?'is-warning':''}"><strong>${t('Fila','Row')} ${row.line}</strong> · ${esc(details.slice(0,600))}<p>${esc(t(row.message,row.status==='error'?'Invalid row. Check its fields, related records and dates. Correct the file or skip this row.':row.status==='possible'?'Possible duplicate: verify whether it is the same record.':row.status==='skipped'?'Skipped by your choice.':'Ready to add.'))}</p>${duplicate?.matches?.length?`<ul>${duplicate.matches.map(m=>`<li>${t('Existente','Existing')}: ${esc([m.date,m.title??m.memo??m.category,m.cents!==undefined?app.currency(m.cents,m.currency):'',m.id].filter(Boolean).join(' · '))}</li>`).join('')}</ul>`:''}${select(`decision-${row.line}`,'Qué hacemos con este registro','What to do with this record',[["review",t('Elegir / revisar','Choose / review')],["skip",t('Ya existe: no importar','Already exists: skip')],["add",t('Es otro registro: añadir','Different record: add')]],choice)}</li>`;
      }).join('')}</ol>${preview.rows.length>50?`<div class="dt-buttons"><button class="btn btn-secondary" type="submit" name="page" value="${page-1}" ${page===0?'disabled':''}>${t('Anteriores','Previous')}</button><span>${page+1}/${Math.ceil(preview.rows.length/50)}</span><button class="btn btn-secondary" type="submit" name="page" value="${page+1}" ${(page+1)*50>=preview.rows.length?'disabled':''}>${t('Siguientes','Next')}</button></div>`:''}
      ${module==='money'?check('allowBalanceImpact','He revisado el saldo resultante y los ajustes anteriores. Estos movimientos no estaban incluidos en ellos.','I reviewed the resulting balance and earlier adjustments. These transactions were not included in them.',options.allowBalanceImpact):''}
      <button type="submit" class="btn btn-secondary">${t('Actualizar revisión','Update review')}</button></form><p class="catch-hint">${t('Antes de confirmar se guarda una copia completa para recuperar los datos anteriores desde Respaldo y datos.','A complete backup is saved before confirmation. Restore it from Backup and data if needed.')}</p><div class="dt-buttons"><button class="btn btn-primary" type="button" data-action="ri-apply" ${!preview.canCommit||busy?'disabled':''}>${t('Confirmar registros nuevos','Confirm new records')}</button><button class="btn btn-secondary" type="button" data-action="ri-cancel" ${busy?'disabled':''}>${t('Cancelar importación','Cancel import')}</button></div></section>`;
  }
  app.register('record-import',({module:m}={})=>{
    if(!Object.hasOwn(CATCH_UP_MODULES,m))return app.page({title:t('Importar registros','Import records'),back:true,body:`<button type="button" class="btn btn-primary" ${nav('catch-up')}>${t('Elegir módulo','Choose module')}</button>`});
    if(module!==m)reset(m);
    return app.page({title:t('Importar registros','Import records'),subtitle:`${label(m)} · ${t('CSV o Markdown, sin reescribir lo que ya tienes.','CSV or Markdown, without overwriting your records.')}`,back:true,body:`<div class="catch-stack"><section class="card catch-card"><p>${t('Trae tu archivo o pega una tabla. Primero revisamos, luego tú decides qué guardar.','Bring a file or paste a table. Review it first, then decide what to save.')}</p><div class="dt-buttons"><button type="button" class="btn btn-secondary" data-action="ri-template" data-format="csv">${t('Plantilla CSV','CSV template')}</button><button type="button" class="btn btn-secondary" data-action="ri-template" data-format="markdown">${t('Plantilla Markdown','Markdown template')}</button></div>${referenceHTML()}<form data-form="ri-read" class="catch-stack"><label class="field"><span>${t('Archivo (hasta 10 MB)','File (up to 10 MB)')}</span><input type="file" name="file" accept=".csv,.md,.markdown,text/csv,text/markdown,text/plain"></label><label class="field"><span>${t('O pega el contenido aquí','Or paste the content here')}</span><textarea name="text" class="catch-source" maxlength="10485760" spellcheck="false">${esc(text)}</textarea></label><label class="field"><span>${t('Origen estable: banco/cuenta o aplicación','Stable source: bank/account or app')}</span><input name="source" maxlength="256" placeholder="${t('Ej. Pichincha-personal','E.g. personal-bank-account')}" value="${esc(source)}"><small>${t('Conserva el mismo origen y referencias al importar de nuevo.','Keep the same source and references when reimporting.')}</small></label><button type="submit" class="btn btn-primary" ${busy?'disabled':''}>${t('Leer y revisar archivo','Read and review file')}</button></form>${filename?`<p class="catch-hint">${esc(filename)}</p>`:''}</section>
      ${parsed?`<section class="card catch-card"><h2>${t('Vincula las columnas','Map the columns')}</h2><form data-form="ri-map" class="catch-stack"><div class="catch-mapping">${RECORD_IMPORT_COLUMNS[module].map(column=>select(`map-${column}`,column,column,[['',t('Sin columna','No column')],...parsed.headers.map(h=>[h,h])],options.mapping[column]??parsed.headers.find(h=>clean(h)===column)??'')).join('')}</div><div class="catch-mapping">${select('decimalSeparator','Separador decimal','Decimal separator',[['.','1234.56'],[',','1234,56']],options.decimalSeparator)}${select('dateFormat','Formato de fecha','Date format',[['ISO','AAAA-MM-DD / YYYY-MM-DD'],['DMY','DD/MM/AAAA'],['MDY','MM/DD/YYYY']],options.dateFormat)}</div><p class="catch-hint">${t('Sin separadores de miles. Si el banco usa débito/crédito en columnas distintas, prepara importe y tipo en la plantilla antes de importar.','Do not use thousands separators. If your bank has separate debit/credit columns, prepare amount and type in the template before importing.')}</p>${module==='money'?select('accountId','Cuenta si el archivo no incluye una','Account if missing in the file',[['',t('Usar columna cuenta','Use account column')],...app.state.accounts.filter(a=>!a.archived).map(a=>[a.id,`${a.name} · ${a.currency}`])],options.accountId??''):''}<button class="btn btn-secondary" type="submit">${t('Aplicar columnas y revisar','Apply mapping and review')}</button></form></section>`:''}
      ${error?`<p class="catch-notice" role="alert">${esc(error)}</p>`:''}${previewHTML()}<button class="btn btn-text" type="button" ${nav('data-transfer')}>${t('Restaurar un respaldo completo es otra opción','Restore a full backup instead')}</button></div>`});
  });
  app.form('ri-read',async(data,form)=>{
    if(busy)return;busy=true;error='';
    try{
      const file=form.querySelector('[name="file"]')?.files?.[0];
      if(file){if(file.size>MAX_IMPORT_BYTES)throw Error(t('El archivo supera los 10 MB.','The file exceeds 10 MB.'));text=await file.text();filename=file.name;}
      else{text=String(data.get('text')??'');filename='';}
      source=String(data.get('source')??'').trim()||filename.replace(/\.[^.]+$/,'')||`moven-${module}`;
      parsed=parseRecordFile(text,{module,source,format:filename&&/\.md(?:own)?$|\.markdown$/i.test(filename)?'markdown':undefined});
      options.mapping={};options.decisions={};options.allowBalanceImpact=false;page=0;importNow=new Date();refresh();
    }catch(caught){preview=null;parsed=null;error=t(caught.message,'Could not read this file. Check its template, columns, quoting and size. Full backups belong in Backup and data.');}
    finally{busy=false;repaint();}
  });
  app.form('ri-map',data=>{
    if(busy||!parsed)return;error='';options.decisions={};options.allowBalanceImpact=false;page=0;
    for(const key of RECORD_IMPORT_COLUMNS[module])options.mapping[key]=data.get(`map-${key}`)||'__unmapped__';
    for(const key of ['decimalSeparator','dateFormat','accountId'])options[key]=data.get(key)||undefined;
    try{refresh();}catch(caught){error=t(caught.message,'Unable to validate these records. Check the mapping.');}repaint();
  });
  app.form('ri-review',data=>{
    if(busy||!parsed)return;error='';
    for(const [key,value] of data.entries())if(key.startsWith('decision-')){const line=key.slice(9);if(value==='review')delete options.decisions[line];else options.decisions[line]=value;}
    options.allowBalanceImpact=data.has('allowBalanceImpact');
    const nextPage=Number(data.get('page'));if(data.has('page')&&Number.isInteger(nextPage)&&nextPage>=0)page=nextPage;
    try{refresh();}catch(caught){error=t(caught.message,'Unable to validate this review.');}repaint();
  });
  app.action('ri-template',async({format})=>{try{await app.writeExport({name:`MOVEN-${module}-plantilla.${format==='csv'?'csv':'md'}`,text:recordImportTemplate(module,format),mime:format==='csv'?'text/csv':'text/markdown'});}catch{app.toast(t('No se pudo exportar la plantilla.','Could not export the template.'));}});
  app.action('ri-cancel',()=>{if(busy)return;reset(module);repaint();});
  app.action('ri-apply',async()=>{
    if(busy||!preview?.canCommit)return;
    if(fingerprint!==JSON.stringify(app.state)){error=t('Tus datos cambiaron. Revisa otra vez antes de confirmar.','Your data changed. Review again before confirming.');options.decisions={};options.allowBalanceImpact=false;refresh();repaint();return;}
    busy=true;app.recordImportBusy=true;error='';
    try{
      const refreshed=prepareRecordImport(parsed,app.state,{...options,source,now:importNow});
      if(!refreshed.canCommit)throw Error(t('Revisa las filas pendientes antes de guardar.','Review unresolved rows before saving.'));
      const before=structuredClone(app.state);
      if(await app.backupBeforeImport(before)===false)throw Error(t('No se pudo guardar la copia previa. No se importó nada.','The backup could not be saved. Nothing was imported.'));
      await app.refreshImportBackup?.();
      if(fingerprint!==JSON.stringify(app.state))throw Error(t('Tus datos cambiaron; vuelve a revisar el archivo.','Your data changed; review the file again.'));
      if(!await app.commitState(refreshed.nextState,t(`De una: se añadieron ${refreshed.counts.imported} registros. Los existentes se conservaron.`,`${refreshed.counts.imported} records added. Existing records were kept.`)))throw Error(t('No se pudo guardar. Tus registros anteriores se conservan.','Could not save. Your previous records were kept.'));
      reset(module);
    }catch(caught){error=caught.message;}
    finally{busy=false;app.recordImportBusy=false;repaint();}
  });
}
