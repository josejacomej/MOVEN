import { ensureMoneyCategory } from './finance-ledger.js';

export const RECORD_MODULES = {
  money:['accounts','movements','moneyTransfers','balanceAdjustments','moneyCategories','moneySubcategories','budgets'],
  gym:['routines','customExercises','sessions'], nutrition:['meals','mealTemplates'],
  medication:['medication'], habits:['habits'], reminders:['reminders'], notes:['notes'], calendar:['calendarEvents'],
};
export const recordModule = collection => Object.keys(RECORD_MODULES).find(module => RECORD_MODULES[module].includes(collection));
export function recordLabel(record, collection) {
  if(collection==='medication')return record.schedules?.at(-1)?.name ?? '';
  return record.title || record.name || record.memo || record.category || record.id;
}

/** A preview is a copy: cancellation and persistence failures cannot mutate the original. */
export function planDeletion(state,{collection,id,parentId}) {
  const module=recordModule(collection);
  if(!module || typeof id!=='string')throw Error('Registro no válido.');
  const next=structuredClone(state);
  const records=collection==='moneySubcategories'?next.moneyCategories?.find(item=>item.id===parentId)?.subcategories:next[collection];
  const target=records?.find(item=>item.id===id);
  if(!target)throw Error('El registro ya no existe.');
  const counts={records:1};
  const t=(es,en)=>state.settings?.language==='en'?en:es;
  let description=t('Este registro se eliminará de MOVEN. Esta acción no se puede deshacer.','This record will be deleted from MOVEN. This action cannot be undone.');
  const removeWhere=(key,predicate)=>{
    const before=next[key]??[];const removed=before.filter(predicate).length;
    next[key]=before.filter(item=>!predicate(item));counts[key]=removed;return removed;
  };
  if(collection==='accounts'){
    const transactions=removeWhere('movements',item=>item.accountId===id);
    const adjustments=removeWhere('balanceAdjustments',item=>item.accountId===id);
    const transfers=removeWhere('moneyTransfers',item=>item.fromAccountId===id||item.toAccountId===id);
    description=t(`Se eliminará la cuenta. Movimientos vinculados que se borrarán: ${transactions}; ajustes: ${adjustments}; transferencias: ${transfers}. El saldo de otras cuentas puede cambiar al retirar transferencias. No se puede deshacer.`,`This account and ${transactions} transactions, ${adjustments} adjustments and ${transfers} linked transfers will be deleted. Removing transfers can change other account balances. This cannot be undone.`);
  }else if(collection==='moneyCategories'){
    const linked=item=>item.type===target.type&&(item.categoryId===id||(!item.categoryId&&item.category===target.name));
    const linkedBudget=item=>item.categoryId===id||(!item.categoryId&&item.category===target.name&&target.type==='expense');
    removeWhere('moneyCategories',item=>item.id===id);
    const movements=(next.movements??[]).filter(linked);
    const budgets=removeWhere('budgets',linkedBudget);
    if(movements.length){
      const generic=t('Sin categoría','Uncategorized');
      const fallbackName=target.name===generic?t(target.type==='income'?'Otros ingresos':'Otros gastos',target.type==='income'?'Other income':'Other expenses'):generic;
      const fallback=ensureMoneyCategory(next,target.type,fallbackName);
      for(const movement of movements){movement.categoryId=fallback.id;movement.category=fallback.name;delete movement.subcategoryId;delete movement.subcategory;}
    }
    counts.movements=movements.length;
    description=t(`Se eliminarán la categoría y sus subcategorías. Movimientos que conservarán su importe y pasarán a una categoría general: ${movements.length}. Presupuestos vinculados que se borrarán: ${budgets}. No se puede deshacer.`,`This category and its subcategories will be deleted. ${movements.length} transactions will keep their amounts and move to a general category; ${budgets} linked budgets will be deleted. This cannot be undone.`);
  }else if(collection==='moneySubcategories'){
    const parent=next.moneyCategories.find(item=>item.id===parentId);
    parent.subcategories=parent.subcategories.filter(item=>item.id!==id);
    const linked=item=>item.categoryId===parentId&&item.subcategoryId===id;
    const movements=(next.movements??[]).filter(linked);
    for(const movement of movements){delete movement.subcategoryId;delete movement.subcategory;}
    const budgets=removeWhere('budgets',linked);counts.movements=movements.length;
    description=t(`Se eliminará la subcategoría. Movimientos que conservarán su categoría e importe: ${movements.length}. Presupuestos vinculados que se borrarán: ${budgets}. No se puede deshacer.`,`This subcategory will be deleted. ${movements.length} transactions will keep their category and amount; ${budgets} linked budgets will be deleted. This cannot be undone.`);
  }else if(collection==='routines'){
    const sessions=removeWhere('sessions',item=>item.routineId===id);
    description=t(`Se eliminará esta rutina. Sesiones del historial que se borrarán: ${sessions}. Sus pesos dejarán de contar en las estadísticas. No se puede deshacer.`,`This routine and its ${sessions} history sessions will be deleted. Their weights will no longer count in statistics. This cannot be undone.`);
  }else if(collection==='customExercises'){
    let references=0;
    for(const record of [...(next.routines??[]),...(next.sessions??[])])for(const exercise of record.exercises??[])if(typeof exercise==='object'&&exercise.exerciseId===id){delete exercise.exerciseId;references++;}
    counts.references=references;
    description=t(`Se quitará el ejercicio de tu biblioteca. Entradas en rutinas e historial que conservarán su nombre, series y pesos como registros manuales: ${references}. No se puede deshacer.`,`This exercise will be removed from your library. ${references} routine and history entries will retain their name, sets and weights as manual records. This cannot be undone.`);
  }else if(collection==='medication'){
    const keys=Object.keys(next.medicationLog??{}).filter(key=>key.startsWith(`${id}|`));
    for(const key of keys)delete next.medicationLog[key];counts.medicationLogs=keys.length;
    description=t(`Se eliminarán todos los horarios de esta medicación. Registros del historial que se borrarán: ${keys.length}. Sus avisos pendientes se cancelarán al sincronizar. No se puede deshacer.`,`All schedules for this medication and ${keys.length} history entries will be deleted. Its pending alerts will be cancelled during sync. This cannot be undone.`);
  }else if(collection==='habits')description=t('Se eliminarán el hábito y todos sus avances e historial. No se puede deshacer.','This habit and all its progress and history will be deleted. This cannot be undone.');
  else if(collection==='sessions')description=t('Se eliminará esta sesión del historial y sus datos dejarán de contar en las estadísticas. No se puede deshacer.','This session will be removed from history and statistics. This cannot be undone.');
  else if(collection==='moneyTransfers')description=t('Se eliminará la transferencia y se recalcularán los saldos de ambas cuentas. No se puede deshacer.','This transfer will be deleted and both account balances will be recalculated. This cannot be undone.');
  else if(collection==='balanceAdjustments')description=t('Se eliminará este ajuste y se recalculará el saldo de la cuenta. No se puede deshacer.','This adjustment will be deleted and the account balance will be recalculated. This cannot be undone.');
  if(collection!=='moneySubcategories')next[collection]=next[collection].filter(item=>item.id!==id);
  return {state:next,counts,module,label:recordLabel(target,collection),description};
}
