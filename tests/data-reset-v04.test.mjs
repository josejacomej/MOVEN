import test from 'node:test';
import assert from 'node:assert/strict';
import {createDataReset} from '../src/data-reset.js';
import {createPersistence,emptyState,validateState} from '../src/runtime.js';
async function harness(){
  const values=new Map();const calls=[];let failure='';let busy=false;
  const adapter={get:async({key})=>({value:values.get(key)??null}),set:async({key,value})=>{if(failure===key)throw Error('write');values.set(key,value);calls.push(`set:${key}`);},remove:async({key})=>{if(failure===key)throw Error('remove');values.delete(key);calls.push(`remove:${key}`);}};
  const storage=createPersistence(adapter,'personal');
  const initial=emptyState();initial.notes.push({id:'private',title:'Privado',content:'Registro',tags:[]});
  await storage.save(initial);values.set('personal-backup','undo-data');values.set('demo','independent');
  const controller=createDataReset({storage,preferences:adapter,backupKey:'personal-backup',makeState:()=>validateState(emptyState()),clearNotifications:async()=>{calls.push('cancel');return failure!=='notifications';},clearExportCache:async()=>{calls.push('cache');if(failure==='cache')throw Error('cache');},resync:async()=>{calls.push('sync');},setBusy:value=>{busy=value;}});
  return {values,calls,controller,storage,adapter,setFailure:value=>{failure=value;},get busy(){return busy;}};
}
test('reset borra perfil activo y copia interna, conserva otro perfil y desactiva avisos',async()=>{
  const h=await harness();const result=await h.controller.execute();
  assert.equal(result.ok,true);assert.equal(h.busy,true);
  const saved=JSON.parse(h.values.get('personal')).state;
  assert.deepEqual(saved.notes,[]);assert.equal(saved.settings.notifications.enabled,false);
  assert.equal(h.values.has('personal-backup'),false);assert.equal(h.values.get('demo'),'independent');
  assert.ok(h.calls.indexOf('cancel')<h.calls.indexOf('remove:personal-backup'));
  await h.controller.finish();assert.equal(h.busy,false);assert.equal(h.calls.at(-1),'sync');
});
test('fallo al cancelar notificaciones aborta sin borrar registros ni respaldo',async()=>{
  const h=await harness();const before=h.values.get('personal');h.setFailure('notifications');
  assert.equal((await h.controller.execute()).ok,false);
  assert.equal(h.values.get('personal'),before);assert.equal(h.values.get('personal-backup'),'undo-data');
  assert.ok(!h.calls.includes('cache'));await h.controller.finish();
});
test('fallo de persistencia conserva registros y restaura respaldo para deshacer',async()=>{
  const h=await harness();const before=h.values.get('personal');h.setFailure('personal');
  const result=await h.controller.execute();assert.equal(result.ok,false);assert.equal(result.backupRestored,true);
  assert.equal(h.values.get('personal'),before);assert.equal(h.values.get('personal-backup'),'undo-data');await h.controller.finish();
});
test('limpieza de cache o respaldo fallida no sobrescribe datos',async()=>{
  for(const failure of ['cache','personal-backup']){
    const h=await harness();const before=h.values.get('personal');h.setFailure(failure);
    assert.equal((await h.controller.execute()).ok,false);assert.equal(h.values.get('personal'),before);await h.controller.finish();
  }
});
test('doble ejecución comparte operación y reset explícito recupera un almacén ilegible',async()=>{
  const h=await harness();h.values.set('personal','{broken');await assert.rejects(h.storage.load(emptyState()));
  assert.equal(h.storage.canSave,false);await assert.rejects(h.storage.save(emptyState()));
  const first=h.controller.execute();assert.equal(h.controller.execute(),first);
  assert.equal((await first).ok,true);assert.equal(h.storage.canSave,true);
  assert.equal(h.calls.filter(item=>item==='cancel').length,1);await h.controller.finish();
});
