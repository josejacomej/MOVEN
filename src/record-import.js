import { MAX_IMPORT_BYTES, validateBackupState } from './data-transfer.js';
import { accountBalance } from './finance-ledger.js';
import { EXERCISE_CATALOG } from './exercise-catalog.js';
import { setHabitProgress } from './habit-progress.js';
import { changeMedicationDoseStatus } from './medication-history.js';

export const RECORD_IMPORT_MODULES = ['money', 'gym', 'nutrition', 'habits', 'medication', 'reminders', 'calendar', 'notes'];
export const RECORD_IMPORT_COLUMNS = {
  money: ['referencia','fecha','cuenta','tipo','importe','moneda','categoria','subcategoria','descripcion','cuenta_destino','importe_destino'],
  gym: ['referencia','fecha','rutina','ejercicio','serie','kg','repeticiones'],
  nutrition: ['referencia','fecha','hora','titulo','estado','alimento','porcion','calorias','proteina','carbohidratos','grasa'],
  habits: ['referencia','fecha','habito','valor','objetivo','unidad'],
  medication: ['referencia','jornada','medicacion','hora_programada','estado','hora_real','aproximada'],
  reminders: ['referencia','fecha','hora','titulo','completado'],
  calendar: ['referencia','fecha','hora','titulo','importante','notas'],
  notes: ['referencia','titulo','contenido','etiquetas','actualizado'],
};
const MAX_ROWS = 20000;
const clone = value => structuredClone(value);
const cleanHeader = value => String(value).trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,'_');
const today = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const hash = text => {
  let a=2166136261,b=5381;
  for(const c of text){a=Math.imul(a^c.charCodeAt(0),16777619)>>>0;b=Math.imul(b,33)^c.charCodeAt(0);}
  return a.toString(36)+(b>>>0).toString(36);
};
export class RecordImportError extends Error {
  constructor(message,line=0){super(message);this.name='RecordImportError';this.line=line;}
}
const reject = (message,line=0) => { throw new RecordImportError(message,line); };

function csvRows(source, delimiter) {
  const result=[];let row=[],field='',quoted=false,closed=false,line=1,start=1;
  const cell=()=>{row.push(field);field='';closed=false;};
  const end=()=>{cell();if(row.some(value=>value.trim()))result.push({line:start,cells:row});row=[];start=line+1;if(result.length>MAX_ROWS+1)reject('El archivo supera las 20 000 filas.',line);};
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){
      if(c==='"'){if(source[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}
      else{field+=c;if(c==='\n')line++;}
    }else if(c===delimiter)cell();
    else if(c==='\n'||c==='\r'){
      if(c==='\r'&&source[i+1]==='\n')i++;
      end();line++;start=line;
    }else if(c==='"'){
      if(field||closed)reject('Hay comillas fuera de lugar en el CSV.',line);
      quoted=true;
    }else{
      if(closed){if(c===' '||c==='\t')continue;reject('Hay texto después de cerrar las comillas del CSV.',line);}
      field+=c;
    }
  }
  if(quoted)reject('Falta cerrar una comilla del CSV.',start);
  if(field||row.length||closed)end();
  return result;
}
function tableRows(source) {
  const rows=[];
  for(const [index,line] of source.split(/\r?\n/).entries()){
    const text=line.trim();if(!text.startsWith('|'))continue;
    const cells=[];let field='',escape=false;
    for(const c of text.replace(/^\|/,'').replace(/\|$/,'')){
      if(escape){field+=c==='n'?'\n':c;escape=false;}
      else if(c==='\\')escape=true;
      else if(c==='|'){cells.push(field.trim());field='';}
      else field+=c;
    }
    if(escape)field+='\\';cells.push(field.trim());
    if(cells.every(cell=>/^:?-{3,}:?$/.test(cell)))continue;
    rows.push({line:index+1,cells});
  }
  return rows;
}

export function parseRecordFile(input,{module,format,source='archivo',delimiter}={}) {
  if(!RECORD_IMPORT_MODULES.includes(module))reject('Elige el módulo al que pertenecen los registros.');
  if(typeof input!=='string'||new TextEncoder().encode(input).byteLength>MAX_IMPORT_BYTES)reject('El archivo debe ser texto de hasta 10 MB.');
  const text=input.replace(/^\uFEFF/,'');
  if(/<!--\s*moven-backup:|"format"\s*:\s*"moven-backup"/.test(text))reject('Este archivo es un respaldo completo. Usa Restaurar respaldo MOVEN.');
  const marker=text.match(/<!--\s*moven-import:(\d+)\s+module=(\w+)(?:\s+type=(\w+))?\s*-->/);
  let raw;
  if(marker){
    if(marker[1]!=='1'||marker[2]!==module)reject('La versión o el módulo de la plantilla Markdown no coincide.');
    raw=tableRows(text);format='markdown';
  }else if(format==='markdown'||(/^\s*#|\n\s*\n/.test(text)&&module==='notes')){
    if(module!=='notes')reject('Usa una plantilla Markdown de MOVEN para importar registros.');
    const title=text.match(/^#\s+(.+)$/m)?.[1]?.trim()||'Nota importada';
    return {module,format:'note',source:String(source),headers:RECORD_IMPORT_COLUMNS.notes,rows:[{line:1,values:{referencia:hash(text),titulo:title,contenido:text}}]};
  }else{
    if(/^\s*[#{[]|<!--/.test(text))reject('Usa una plantilla CSV o Markdown de registros, no texto libre.');
    if(delimiter!==undefined&&![';',','].includes(delimiter))reject('El separador debe ser coma o punto y coma.');
    if(!delimiter){let comma=0,semi=0,quotes=false;for(const c of text.split(/\r?\n/)[0]){if(c==='"')quotes=!quotes;if(!quotes&&c===',')comma++;if(!quotes&&c===';')semi++;}delimiter=semi>comma?';':',';}
    raw=csvRows(text,delimiter);format='csv';
  }
  if(!raw.length)reject('El archivo está vacío.');
  const headers=raw[0].cells.map(value=>value.trim()),keys=headers.map(cleanHeader);
  if(keys.some(key=>!key||['__proto__','prototype','constructor'].includes(key))||new Set(keys).size!==keys.length)reject('Los encabezados deben ser únicos y no estar vacíos.',raw[0].line);
  if(raw.length>MAX_ROWS+1)reject('El archivo supera las 20 000 filas.');
  const rows=raw.slice(1).map(row=>{
    if(row.cells.length!==headers.length)reject('La cantidad de columnas no coincide con el encabezado.',row.line);
    return {line:row.line,values:Object.fromEntries(keys.map((key,i)=>[key,row.cells[i]]))};
  });
  return {module,format,source:String(source),headers,rows};
}

export function recordImportTemplate(module,format='csv') {
  if(!RECORD_IMPORT_MODULES.includes(module))reject('Elige un módulo válido.');
  const columns=RECORD_IMPORT_COLUMNS[module];
  return format==='markdown' ? `<!-- moven-import:1 module=${module} -->\n\n| ${columns.join(' | ')} |\n|${columns.map(()=>'---').join('|')}|\n` : columns.join(',')+'\r\n';
}

function dateValue(value,format='ISO') {
  let text=String(value).trim();
  if(format!=='ISO'){
    const m=text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if(!m)reject('La fecha no coincide con el formato elegido.');
    text=`${m[3]}-${String(format==='MDY'?m[1]:m[2]).padStart(2,'0')}-${String(format==='MDY'?m[2]:m[1]).padStart(2,'0')}`;
  }
  const at=new Date(`${text}T12:00:00Z`);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(text)||!Number.isFinite(at.valueOf())||at.toISOString().slice(0,10)!==text)reject('La fecha no es válida.');
  return text;
}
function timeValue(value,optional=false) {
  if(optional&&!value)return '';
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))reject('La hora debe tener el formato HH:mm.');
  return value;
}
function numeric(value,decimal='.',{signed=false,positive=false,integer=false,money=false}={}) {
  const escaped=decimal===','?',':'\\.';
  if(!new RegExp(`^${signed?'-?':''}\\d+(?:${escaped}\\d{1,${money?2:8}})?$`).test(value))reject('Revisa el número y su separador decimal; no uses separadores de miles.');
  const result=Number(value.replace(',','.'))*(money?100:1),number=money?Math.round(result):result;
  if(!Number.isFinite(number)||(positive?number<=0:!signed&&number<0)||(integer&&!Number.isInteger(number))||(money&&!Number.isSafeInteger(number)))reject('El número está fuera del rango permitido.');
  return number;
}
function required(value,name) {if(!String(value??'').trim())reject(`Falta ${name}.`);return String(value).trim();}
function yesNo(value,optional=false) {
  const key=cleanHeader(value);
  if(['si','true','1','yes'].includes(key))return true;
  if(['no','false','0'].includes(key)||optional&&!key)return false;
  reject('Usa si o no para este campo.');
}
function link(records,value,label,name='name') {
  const query=required(value,label),byId=records.find(record=>record.id===query);
  if(byId)return byId;
  const matches=records.filter(record=>String(name==='name'&&record.schedules?record.schedules.at(-1)?.name:record[name]).trim().toLocaleLowerCase()===query.toLocaleLowerCase());
  if(matches.length!==1)reject(`Vincula ${label} a un registro existente; el nombre no es único o no existe.`);
  return matches[0];
}
const originValue = (row,key,options) => String(row.values[cleanHeader(options.mapping?.[key]??key)]??'');
const statusError = error => error instanceof Error?error.message:String(error);

export function prepareRecordImport(parsed,input,options={}) {
  if(!parsed||!RECORD_IMPORT_MODULES.includes(parsed.module)||!Array.isArray(parsed.rows))reject('No se pudo leer la vista previa.');
  const now=options.now instanceof Date?options.now:new Date(),day=today(now),source=String(options.source??parsed.source??'archivo').trim();
  if(!source||source.length>256||!Number.isFinite(now.valueOf()))reject('Revisa el nombre de origen y la fecha actual.');
  const original=validateBackupState(input);
  let next=clone(original);
  next.recordImports??=[];
  const errors=[],duplicates=[],warnings=[],results=[],affected=new Set(),seen=new Set();
  const stats={ready:0,imported:0,skipped:0,errors:0,possibleDuplicates:0,pendingReview:0};
  const grouped=new Map();
  for(const row of parsed.rows){
    const ref=originValue(row,'referencia',options).trim()||`fila-${row.line}`;
    const key=['gym','nutrition'].includes(parsed.module)?ref:`${row.line}`;
    if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(row);
  }
  for(const rows of grouped.values()){
    const first=rows[0],get=(key,row=first)=>originValue(row,key,options).trim();
    const ref=get('referencia')||`fila-${first.line}`,origin={module:parsed.module,source,reference:ref};
    let identity=JSON.stringify(origin),originId=`ri-${hash(identity)}`;
    const signature=JSON.stringify(rows.map(row=>Object.fromEntries(RECORD_IMPORT_COLUMNS[parsed.module].map(key=>[key,originValue(row,key,options)]))));
    const marker=next.recordImports.find(item=>item.id===originId);
    let draft=clone(next),issue=null;
    let generatedId=`record-${hash(identity)}`;
    const decision=options.decisions?.[first.line];
    const collision=id=>Object.values(draft).some(collection=>Array.isArray(collection)&&collection.some(record=>record?.id===id));
    try{
      if(decision==='skip'){stats.skipped+=rows.length;results.push({line:first.line,status:'skipped',message:'No importar: confirmado por ti.',reference:ref});continue;}
      if(seen.has(identity))reject('La referencia está repetida dentro de este archivo.');seen.add(identity);
      if(marker){
        if(!same(marker.origin,origin))reject('La identidad de origen coincide con otro registro; cambia la referencia.');
        if(marker.signature!==signature)reject('Esta referencia ya se importó con otros datos. Corrige el registro existente o usa una nueva referencia.');
        const matches=Object.values(draft).filter(Array.isArray).flatMap(records=>records.filter(r=>r?.id===generatedId));
        duplicates.push({line:first.line,kind:'exact',reference:ref,matches,message:'Coincide la referencia y el contenido de una importación anterior. Confirma si ya existe o es otro registro.'});
        if(decision!=='add'){
          stats.pendingReview++;results.push({line:first.line,status:'possible',message:'Referencia ya importada: verifica si es el mismo registro.',reference:ref});continue;
        }
        origin.reference=`${ref}#adicional-${next.recordImports.length}`;
        identity=JSON.stringify(origin);originId=`ri-${hash(identity)}`;generatedId=`record-${hash(identity)}`;
      }
      if(collision(generatedId))reject('El identificador de importación ya existe. Cambia el origen o la referencia.');
      const dated=()=>dateValue(get('fecha'),options.dateFormat);
      const number=(value,extra={})=>numeric(value,options.decimalSeparator??'.',extra);
      const possible=(message,matches=[])=>{stats.possibleDuplicates++;duplicates.push({line:first.line,kind:'possible',message,matches});if(decision!=='add'&&!options.allowPossibleDuplicates){issue='possible';stats.pendingReview++;}};
      switch(parsed.module){
        case 'money': {
          const account=link(draft.accounts,get('cuenta')||options.accountId,'la cuenta'),date=dated(),kind=cleanHeader(get('tipo'));
          if(account.archived)reject('La cuenta está archivada. Restáurala antes de importar.');
          if(get('moneda')&&get('moneda')!==account.currency)reject('La moneda no coincide con la cuenta.');
          affected.add(account.id);
          const memo=originValue(first,'descripcion',options),type=({gasto:'expense',ingreso:'income',expense:'expense',income:'income',transferencia:'transfer',transfer:'transfer',ajuste:'adjustment',adjustment:'adjustment'})[kind];
          if(!type)reject('Elige ingreso, gasto, transferencia o ajuste; MOVEN no lo infiere del signo.');
          if(type==='transfer'){
            const to=link(draft.accounts,get('cuenta_destino'),'la cuenta de destino');
            if(account.id===to.id||to.archived)reject('La cuenta de destino debe ser distinta y estar activa.');
            const fromCents=number(get('importe'),{money:true,positive:true}),toCents=number(get('importe_destino')||get('importe'),{money:true,positive:true});
            if(account.currency!==to.currency&&!get('importe_destino'))reject('Indica el importe de destino para monedas diferentes.');
            if(account.currency===to.currency&&fromCents!==toCents)reject('Una transferencia de la misma moneda debe conservar el importe.');
            if(draft.moneyTransfers.some(r=>r.date===date&&r.fromAccountId===account.id&&r.toAccountId===to.id&&r.fromCents===fromCents&&r.toCents===toCents))possible('Hay una transferencia con la misma fecha, cuentas e importes.');
            draft.moneyTransfers.push({id:generatedId,fromAccountId:account.id,toAccountId:to.id,fromCents,toCents,date,memo});affected.add(to.id);
          }else if(type==='adjustment'){
            const deltaCents=number(get('importe'),{money:true,signed:true});
            if(!deltaCents)reject('Un ajuste debe tener una diferencia distinta de cero.');
            if(draft.balanceAdjustments.some(r=>r.date===date&&r.accountId===account.id&&r.deltaCents===deltaCents))possible('Hay un ajuste con la misma cuenta, fecha y diferencia.');
            draft.balanceAdjustments.push({id:generatedId,accountId:account.id,deltaCents,date,memo});
          }else{
            const category=link(draft.moneyCategories.filter(c=>c.type===type&&!c.archived),get('categoria'),'la categoría');
            const cents=number(get('importe'),{money:true,positive:true});
            let subcategory;
            if(get('subcategoria'))subcategory=link(category.subcategories.filter(c=>!c.archived),get('subcategoria'),'la subcategoría');
            const matches=draft.movements.filter(r=>r.date===date&&r.accountId===account.id&&r.cents===cents&&r.type===type);
            if(matches.length)possible('Hay un movimiento con la misma fecha, cuenta e importe. Revísalo antes de conservar ambos.',matches);
            draft.movements.push({id:generatedId,accountId:account.id,categoryId:category.id,category:category.name,type,cents,currency:account.currency,date,memo,...(subcategory?{subcategoryId:subcategory.id,subcategory:subcategory.name}:{})});
          }
          break;
        }
        case 'gym': {
          const date=dated();if(date>day)reject('Una sesión realizada no puede quedar en el futuro.');
          const routine=link(draft.routines,get('rutina'),'la rutina','title'),exercises=[];
          const used=new Set();
          for(const row of rows){
            if(dateValue(get('fecha',row),options.dateFormat)!==date||get('rutina',row)!==get('rutina'))reject('Las filas de una sesión deben compartir fecha y rutina.');
            const value=required(get('ejercicio',row),'el ejercicio');
            const catalog=[...EXERCISE_CATALOG,...draft.customExercises,...routine.exercises.map(e=>typeof e==='string'?{name:e}:e)];
            const known=catalog.find(e=>e.id===value||e.exerciseId===value||e.name?.toLowerCase()===value.toLowerCase());
            if(!known)reject('El ejercicio no existe en el catálogo ni en la rutina elegida.');
            const name=known.name,order=number(get('serie',row),{positive:true,integer:true});
            const key=`${name}|${order}`;if(used.has(key))reject('La misma serie aparece más de una vez.');used.add(key);
            let exercise=exercises.find(e=>e.name===name);
            if(!exercise){exercise={name,sets:[],...(known.exerciseId||known.id?{exerciseId:known.exerciseId??known.id}:{})};exercises.push(exercise);}
            exercise.sets.push({order,kg:number(get('kg',row)),reps:number(get('repeticiones',row),{positive:true,integer:true})});
          }
          for(const exercise of exercises)exercise.sets.sort((a,b)=>a.order-b.order).forEach(set=>delete set.order);
          if(draft.sessions.some(s=>s.date===date&&s.routineId===routine.id))possible('Hay otra sesión de esta rutina en la misma fecha.');
          draft.sessions.push({id:generatedId,routineId:routine.id,title:routine.title,date,exercises});break;
        }
        case 'nutrition': {
          const date=dated(),time=timeValue(get('hora')),title=required(get('titulo'),'el título'),state=cleanHeader(get('estado'));
          if(!['consumida','planificada','consumed','planned'].includes(state))reject('Indica si la comida fue consumida o planificada.');
          const consumed=['consumida','consumed'].includes(state);if(consumed&&date>day)reject('Una comida consumida no puede quedar en el futuro.');
          const nutrients={},keys={calorias:'calories',proteina:'protein',carbohidratos:'carbs',grasa:'fat'};
          for(const [key,nutrient]of Object.entries(keys))if(get(key))nutrients[nutrient]=number(get(key));
          const foods=rows.map(row=>{
            if(get('fecha',row)!==get('fecha')||get('hora',row)!==time||get('titulo',row)!==title||get('estado',row)!==get('estado'))reject('Las filas de una comida deben compartir fecha, hora, título y estado.');
            for(const key of Object.keys(keys))if(get(key,row)&&get(key,row)!==get(key))reject('Los nutrientes de una comida deben coincidir; son totales, no valores por alimento.');
            return {name:required(get('alimento',row),'el alimento'),portion:required(get('porcion',row),'la porción')};
          });
          if(draft.meals.some(m=>m.date===date&&m.time===time&&m.title===title))possible('Hay una comida con el mismo título, fecha y hora.');
          draft.meals.push({id:generatedId,date,time,title,consumed,foods,nutrients,nutrientMode:'manual'});break;
        }
        case 'habits': {
          const date=dated();if(date>day)reject('El avance de un hábito no puede quedar en el futuro.');
          const habit=link(draft.habits,get('habito'),'el hábito','title');
          if(habit.logs?.[date]!==undefined||habit.history.includes(date)){
            reject('Este hábito ya tiene un dato ese día. Se conserva el existente; omite esta fila o corrígelo desde su editor.');
          }
          const value=number(get('valor')),target=number(get('objetivo'),{positive:true}),unit=required(get('unidad'),'la unidad histórica');
          habit.logs??={};habit.logs[date]={value,target,unit};setHabitProgress(habit,date,value);break;
        }
        case 'medication': {
          const date=dateValue(get('jornada'),options.dateFormat);if(date>day)reject('Una toma histórica no puede tener jornada futura.');
          const medicine=link(draft.medication,get('medicacion'),'la medicación', 'name');
          const time=timeValue(get('hora_programada')),status=({tomada:'taken',taken:'taken',aplicada:'taken',omitida:'omitted',omitted:'omitted',pendiente:'pending',pending:'pending'})[cleanHeader(get('estado'))];
          if(!status)reject('Indica tomada, omitida o pendiente; no se infiere una toma.');
          const key=`${medicine.id}|${date}|${time}`;
          if(Object.hasOwn(draft.medicationLog,key))reject('Esta toma ya fue registrada. Se conserva; omite la fila o usa el editor del historial.');
          let actualAt;
          if(get('hora_real')){
            if(status!=='taken')reject('La hora real corresponde a una toma o aplicación confirmada.');
            const value=get('hora_real'),instant=new Date(value);
            if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)||!Number.isFinite(instant.valueOf())||instant>now)reject('La hora real debe incluir zona horaria y no estar en el futuro.');
            dateValue(value.slice(0,10));timeValue(value.slice(11,16));actualAt=instant.toISOString();
          }
          const approximate=yesNo(get('aproximada'),true);if(approximate&&!actualAt)reject('Indica la hora real aproximada antes de marcarla como tal.');
          const changed=changeMedicationDoseStatus(draft,{id:medicine.id,day:date,time,status,...(actualAt?{actualAt}:{}),approximate});
          if(!changed)reject('La hora programada no corresponde a una ocurrencia de esa pauta y jornada.');draft=changed;break;
        }
        case 'reminders': {
          const date=dated(),time=timeValue(get('hora')),title=required(get('titulo'),'el título'),completed=yesNo(get('completado'));
          if(!completed&&new Date(`${date}T${time}:00`)<=now)reject('Un recordatorio pendiente nuevo debe quedar en el futuro. Para recuperar una tarea anterior, confirma que ya se completó.');
          if(draft.reminders.some(r=>r.date===date&&r.time===time&&r.title===title))possible('Hay un recordatorio con el mismo título, fecha y hora.');
          draft.reminders.push({id:generatedId,title,date,time,completed});break;
        }
        case 'calendar': {
          const date=dated(),time=timeValue(get('hora'),true),title=required(get('titulo'),'el título');
          if(draft.calendarEvents.some(e=>e.date===date&&e.time===time&&e.title===title))possible('Hay un evento con el mismo título, fecha y hora.');
          draft.calendarEvents.push({id:generatedId,title,date,time,important:yesNo(get('importante'),true),notes:originValue(first,'notas',options),alerts:{enabled:false,time:'09:00',offsets:[]}});break;
        }
        case 'notes': {
          const title=required(get('titulo'),'el título'),content=originValue(first,'contenido',options),updated=get('actualizado');
          let updatedAt=now.toISOString();
          if(updated){const d=new Date(updated);if(!Number.isFinite(d.valueOf())||d>now)reject('La fecha original de la nota no es válida.');updatedAt=d.toISOString();}
          if(draft.notes.some(n=>n.title===title&&n.content===content))possible('Ya hay una nota con el mismo título y contenido.');
          draft.notes.push({id:generatedId,title,content,tags:get('etiquetas').split(/[;,]/).map(t=>t.trim()).filter(Boolean),updatedAt,importedAt:now.toISOString()});break;
        }
      }
      draft.recordImports.push({id:originId,origin,signature,importedAt:now.toISOString()});
      validateBackupState(draft);
      next=draft;stats.ready+=rows.length;stats.imported++;
      results.push({line:first.line,status:issue==='possible'?'possible':'ready',message:issue==='possible'?'Revisa esta posible coincidencia.':'Listo para importar.',reference:ref});
    }catch(error){
      stats.errors+=rows.length;const entry={line:first.line,message:statusError(error)};errors.push(entry);results.push({...entry,status:'error'});
    }
  }
  const balanceEffects=[...affected].filter(id=>original.accounts.some(a=>a.id===id)).map(accountId=>({accountId,beforeCents:accountBalance(original,accountId),afterCents:accountBalance(next,accountId),currency:original.accounts.find(a=>a.id===accountId).currency}));
  let balanceAck=false;
  if(parsed.module==='money')for(const effect of balanceEffects){
    const account=original.accounts.find(a=>a.id===effect.accountId);
    if(effect.beforeCents!==effect.afterCents&&(account.openingBalanceCents!==0||original.balanceAdjustments.some(a=>a.accountId===account.id))){
      balanceAck=true;warnings.push({code:'balance-impact',accountId:account.id,message:'El saldo inicial o un ajuste podría incluir ya estos movimientos. Revisa el saldo resultante antes de confirmar; no se corrigen ajustes automáticamente.'});
    }
  }
  const canCommit=stats.imported>0&&(!errors.length||options.skipInvalid===true)&&stats.pendingReview===0&&(!balanceAck||options.allowBalanceImpact===true);
  return {nextState:canCommit?validateBackupState(next):null,rows:results,errors,duplicates,warnings,counts:stats,balanceEffects,canCommit};
}
