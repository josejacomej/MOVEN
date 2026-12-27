import test from 'node:test';
import assert from 'node:assert/strict';
import {registerRecordImportUI} from '../src/record-import-ui.js';
import {emptyState} from '../src/runtime.js';
const data=values=>{const d=new FormData();for(const [k,v] of Object.entries(values))d.set(k,v);return d;};
const text='referencia,titulo,contenido,etiquetas\nn1,Idea nueva,Texto,ideas';
function harness({backup=true,commit=true}={}){
  const routes=new Map(),forms=new Map(),actions=new Map(),messages=[];let writes=0,backups=0,html='';
  const esc=x=>String(x??'').replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
  const state=emptyState();state.notes.push({id:'existing',title:'Intacta',content:'Antes',tags:[],updatedAt:'2020-01-01T00:00:00Z'});
  const app={state,settings:state.settings,t:(es)=>es,esc,icon:()=>'',nav:()=>'',currency:n=>String(n),
    register:(n,f)=>routes.set(n,f),form:(n,f)=>forms.set(n,f),action:(n,f)=>actions.set(n,f),page:({body})=>body,
    render(){html=routes.get('record-import')({module:'notes'});},toast:m=>messages.push(m),
    backupBeforeImport:async()=>{backups++;return backup;},commitState:async(next,message)=>{writes++;if(!commit)return false;app.state=next;messages.push(message);return true;},
  };
  registerRecordImportUI(app);app.render();
  const read=(content=text)=>forms.get('ri-read')(data({text:content,source:'mis-notas'}),{querySelector:()=>null});
  return {app,forms,actions,messages,read,html:()=>html,writes:()=>writes,backups:()=>backups};
}
test('leer y cancelar una importación nunca escribe datos y escapa el contenido del archivo',async()=>{
  const h=harness(),before=structuredClone(h.app.state);
  await h.read(text.replace('Texto','<script>alert(1)</script>'));
  assert.deepEqual(h.app.state,before);assert.equal(h.writes(),0);assert.match(h.html(),/&lt;script&gt;/);assert.doesNotMatch(h.html(),/<script>/);
  await h.actions.get('ri-cancel')();assert.deepEqual(h.app.state,before);assert.equal(h.backups(),0);
});
test('confirmar añade la nota nueva, conserva la anterior y crea copia antes de persistir',async()=>{
  const h=harness(),original=structuredClone(h.app.state.notes[0]);await h.read();await h.actions.get('ri-apply')();
  assert.equal(h.app.state.notes.length,2);assert.deepEqual(h.app.state.notes[0],original);assert.equal(h.backups(),1);assert.equal(h.writes(),1);assert.equal(h.app.recordImportBusy,false);
});
test('fallo de copia o de guardado conserva los registros sin anunciar éxito',async()=>{
  for(const mode of [{backup:false},{commit:false}]){
    const h=harness(mode),before=structuredClone(h.app.state);await h.read();await h.actions.get('ri-apply')();
    assert.deepEqual(h.app.state,before);assert.equal(h.messages.length,0);assert.equal(h.app.recordImportBusy,false);assert.match(h.html(),/No se pudo/);
  }
});
test('si los datos cambian después de revisar, exige otra revisión sin guardar una instantánea vieja',async()=>{
  const h=harness();await h.read();h.app.state.notes[0].content='Edición más reciente';await h.actions.get('ri-apply')();
  assert.equal(h.writes(),0);assert.equal(h.app.state.notes[0].content,'Edición más reciente');assert.match(h.html(),/Tus datos cambiaron/);
});
