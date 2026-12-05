import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMoneyNotes, getBudgetSummaries } from '../src/money-notes.js';

const day='2026-12-04';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const data=values=>{const result=new FormData();for(const[key,value]of Object.entries(values))result.set(key,value);return result;};
function harness(language='es'){
  const routes=new Map(),forms=new Map(),saved=[];
  globalThis.document={addEventListener(){},querySelectorAll(){return[];}};
  const app={today:day,now:`${day}T12:00`,locale:language==='en'?'en-US':'es-EC',
    state:{settings:{currency:'USD',language},
      accounts:[{id:'bank',name:'Banco',type:'bank',currency:'USD',openingBalanceCents:10000,archived:false}],
      moneyCategories:[{id:'food',name:'Alimentación',type:'expense',archived:false,subcategories:[{id:'groceries',name:'Supermercado',archived:false}]}],
      movements:[{id:'movement',accountId:'bank',categoryId:'food',category:'Alimentación histórica',subcategoryId:'groceries',subcategory:'Supermercado histórico',type:'expense',cents:1000,currency:'USD',date:day,memo:''}],
      budgets:[{id:'budget',categoryId:'food',category:'Alimentación histórica',subcategoryId:'groceries',subcategory:'Supermercado histórico',month:'2026-12',currency:'USD',limit:5000}],
      balanceAdjustments:[],moneyTransfers:[],notes:[]},
    t:(es,en)=>language==='en'?en:es,esc,icon:()=>'',nav:route=>`data-route="${route}"`,register:(name,handler)=>routes.set(name,handler),action(){},form:(name,handler)=>forms.set(name,handler),
    page:({body})=>body,empty:()=>'',heading:value=>value,date:value=>value,currency:cents=>`$${(cents/100).toFixed(2)}`,go(){},
    save:()=>saved.push(structuredClone(app.state)),id:()=>crypto.randomUUID(),toast(){}};
  registerMoneyNotes(app);
  return{app,saved,render:(params={})=>routes.get('money')(params),rename:(name,categoryId='')=>forms.get('money-category-save')(data({name}),{dataset:{id:categoryId?'groceries':'food',categoryId}})};
}

test('renombrar categoría se refleja en movimientos sin descripción y presupuestos sin reescribir sus nombres históricos ni saldos',()=>{
  const h=harness();
  const before=structuredClone({movements:h.app.state.movements,budgets:h.app.state.budgets});
  const balance=h.app.moneyInsights().accountBalance;
  h.rename('Víveres');
  assert.match(h.render(),/row-title">Víveres<\/span>/);
  assert.match(h.render({view:'budgets'}),/row-title">Víveres · Supermercado<\/strong>/);
  assert.equal(h.app.moneyInsights().categories[0].name,'Víveres');
  assert.equal(h.app.moneyInsights().accountBalance,balance);
  assert.deepEqual({movements:h.app.state.movements,budgets:h.app.state.budgets},before);
  assert.equal(getBudgetSummaries(h.app.state.budgets,h.app.state.movements,'2026-12')[0].spent,1000);
  assert.equal(h.saved.at(-1).moneyCategories[0].name,'Víveres');
});

test('renombrar subcategoría actualiza lista, presupuesto y etiqueta accesible, conservando descripción y copias históricas',()=>{
  const h=harness();h.app.state.movements[0].memo='Compra semanal';
  h.rename('Mercado <nuevo>','food');
  const movements=h.render(),budgets=h.render({view:'budgets'});
  assert.match(movements,/row-title">Compra semanal<\/span>/);
  assert.match(movements,/Mercado &lt;nuevo&gt;/);
  assert.match(budgets,/row-title">Alimentación · Mercado &lt;nuevo&gt;<\/strong>/);
  assert.match(budgets,/aria-label="Presupuesto usado de Alimentación · Mercado &lt;nuevo&gt;"/);
  assert.equal(h.app.state.movements[0].subcategory,'Supermercado histórico');
  assert.equal(h.app.state.budgets[0].subcategory,'Supermercado histórico');
});

test('los nombres actuales se traducen en inglés y volver a registrar módulos después de guardar conserva la edición',()=>{
  const h=harness('en');
  assert.match(h.render(),/row-title">Food<\/span>/);
  assert.match(h.render({view:'budgets'}),/row-title">Food · Supermercado<\/strong>/);
  h.rename('Despensa');
  const durable=h.saved.at(-1);
  const routes=new Map();
  registerMoneyNotes({...h.app,state:structuredClone(durable),register:(name,handler)=>routes.set(name,handler)});
  assert.match(routes.get('money')({}),/row-title">Despensa<\/span>/);
  assert.match(routes.get('money')({view:'budgets'}),/row-title">Despensa · Supermercado<\/strong>/);
});
