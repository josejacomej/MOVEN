import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureFinanceState, accountBalance, balancesByCurrency, financialPositionByCurrency, financeSnapshot, creditAccountSnapshot, missingCreditDetails, nextCreditDate } from '../src/finance-ledger.js';
import { registerMoneyNotes } from '../src/money-notes.js';

const account=(id,type,openingBalanceCents,currency='USD')=>({id,name:id,type,openingBalanceCents,currency,archived:false});
const state=()=>({settings:{currency:'USD',monthStartsOn:1},accounts:[account('bank','bank',100000),account('card','credit',-20000)],movements:[],balanceAdjustments:[],moneyTransfers:[],moneyCategories:[],budgets:[],notes:[]});
const position=(s)=>financialPositionByCurrency(s).USD;

test('card purchases increase debt and expenses while cash remains available; paying conserves net money',()=>{
  const s=state();
  s.movements.push({id:'purchase',accountId:'card',type:'expense',cents:5000,currency:'USD',date:'2026-12-04',category:'Compras'});
  assert.deepEqual(position(s),{cashCents:100000,assetsCents:100000,debtCents:25000,creditDebtCents:25000,netCents:75000});
  assert.equal(financeSnapshot(s,'2026-12-04').expenses,5000);
  s.moneyTransfers.push({id:'payment',fromAccountId:'bank',toAccountId:'card',fromCents:10000,toCents:10000,date:'2026-12-04'});
  assert.deepEqual(position(s),{cashCents:90000,assetsCents:90000,debtCents:15000,creditDebtCents:15000,netCents:75000});
  assert.equal(financeSnapshot(s,'2026-12-04').expenses,5000);
  assert.equal(financeSnapshot(s,'2026-12-04').accountBalance,90000);
  s.moneyTransfers=[];
  assert.equal(position(s).cashCents,100000);
  assert.equal(position(s).creditDebtCents,25000);
});

test('refunds and overpayment can create card credit without adding borrowed limits to assets',()=>{
  const s=state();
  s.accounts[1].creditLimitCents=500000;
  s.movements.push({id:'refund',accountId:'card',type:'income',cents:25000,currency:'USD',date:'2026-12-04',category:'Reembolso'});
  assert.equal(accountBalance(s,'card'),5000);
  assert.deepEqual(position(s),{cashCents:100000,assetsCents:105000,debtCents:0,creditDebtCents:0,netCents:105000});
  assert.deepEqual(creditAccountSnapshot(s,s.accounts[1]),{balanceCents:5000,debtCents:0,creditCents:5000,availableCreditCents:505000,needsDetails:true});
  s.accounts[1].creditLimitCents=100;
  assert.equal(position(s).assetsCents,105000);
});

test('currency totals, archived debt and overdrafts retain exact signed ledger values',()=>{
  const s=state();
  s.accounts[1].archived=true;
  s.accounts.push(account('overdraft','bank',-3000),account('eu-card','credit',-4000,'EUR'),account('eu-bank','bank',10000,'EUR'));
  assert.deepEqual(position(s),{cashCents:97000,assetsCents:100000,debtCents:23000,creditDebtCents:20000,netCents:77000});
  assert.equal(financialPositionByCurrency(s).EUR.netCents,6000);
  assert.deepEqual(balancesByCurrency(s),{USD:77000,EUR:6000});
});

test('v0.3 credit migration leaves debt and positive credit untouched and requests missing metadata idempotently',()=>{
  const s=state();
  s.accounts.push(account('favor','credit',3456));
  const before=s.accounts.map(a=>accountBalance(s,a.id));
  ensureFinanceState(s);
  assert.deepEqual(s.accounts.map(a=>accountBalance(s,a.id)),before);
  assert.equal(s.accounts[1].creditLimitCents,null);
  assert.equal(s.accounts[1].statementDay,null);
  assert.equal(s.accounts[1].paymentDay,null);
  assert.equal(missingCreditDetails(s.accounts[1]),true);
  const once=structuredClone(s);ensureFinanceState(s);assert.deepEqual(s,once);
  Object.assign(s.accounts[1],{creditLimitCents:200000,statementDay:20,paymentDay:5});
  assert.equal(missingCreditDetails(s.accounts[1]),false);
  assert.equal(accountBalance(s,'card'),-20000);
});

test('credit dates clamp to shorter months and roll past days into next month',()=>{
  assert.equal(nextCreditDate('2027-02-01',31),'2027-02-28');
  assert.equal(nextCreditDate('2028-02-01',30),'2028-02-29');
  assert.equal(nextCreditDate('2026-12-04',3),'2027-01-03');
  assert.equal(nextCreditDate('2026-12-04',4),'2026-12-04');
  assert.equal(nextCreditDate('2026-12-04',null),null);
});

function harness(){
  const forms=new Map(),routes=new Map(),listeners=new Map(),messages=[];
  globalThis.document={addEventListener:(type,fn)=>{const list=listeners.get(type)??[];list.push(fn);listeners.set(type,list);}};
  let serial=0;
  const app={today:'2026-12-04',state:state(),get settings(){return this.state.settings;},t:(es)=>es,esc:(s='')=>String(s??'').replaceAll('"','&quot;').replaceAll('<','&lt;'),icon:()=>'',nav:(route,params)=>'data-route="'+route+'" data-params="'+JSON.stringify(params??{}).replaceAll('"','&quot;')+'"',page:({body})=>body,heading:x=>x,empty:()=>'',date:x=>x,currency:(c,currency='USD')=>currency+' '+(c/100).toFixed(2),register:(name,fn)=>routes.set(name,fn),form:(name,fn)=>forms.set(name,fn),action:()=>{},go:()=>{},save:()=>{},toast:x=>messages.push(x),id:()=>`created-${++serial}`};
  registerMoneyNotes(app);
  return {app,messages,render:(route,p={})=>routes.get(route)(p),listeners,submit:(values,id='card')=>{const data=new FormData();for(const[k,v]of Object.entries(values))data.set(k,v);forms.get('account-save')(data,{dataset:{id},elements:{amount:{focus(){}}}});}};
}

test('completing imported card details preserves every historical movement and balance',()=>{
  const h=harness();
  h.app.state.movements.push({id:'old',accountId:'card',type:'expense',cents:1234,currency:'USD',date:'2026-12-03',category:'Compras'});
  const old=structuredClone(h.app.state.movements);
  h.submit({name:'Tarjeta personal',type:'credit',creditAmount:'212,34',creditBalanceKind:'debt',creditLimit:'1500',statementDay:'25',paymentDay:'10'});
  assert.equal(accountBalance(h.app.state,'card'),-21234);
  assert.equal(h.app.state.balanceAdjustments.length,0);
  assert.deepEqual(h.app.state.movements,old);
  assert.equal(h.app.state.accounts[1].creditLimitCents,150000);
  assert.equal(missingCreditDetails(h.app.state.accounts[1]),false);
  assert.match(h.render('money'),/Dinero disponible/);
  assert.match(h.render('money'),/Patrimonio bruto/);
  assert.match(h.render('money',{view:'accounts'}),/Registrar pago de tarjeta/);
});

test('invalid credit metadata rejects all edits atomically and debt amount cannot use negative input',()=>{
  const h=harness();
  const original=structuredClone(h.app.state);
  const values={name:'Changed',type:'credit',creditAmount:'100',creditBalanceKind:'debt',creditLimit:'1000',statementDay:'20',paymentDay:'5'};
  for(const patch of [{creditAmount:'-100'},{creditBalanceKind:'unknown'},{creditLimit:'-1'},{statementDay:'32'},{paymentDay:'0'},{statementDay:'2.5'}]){
    h.submit({...values,...patch});
    assert.deepEqual(h.app.state,original);
  }
  h.submit(values);
  assert.equal(accountBalance(h.app.state,'card'),-10000);
  assert.equal(h.app.state.balanceAdjustments.length,1);
});

test('changing among ordinary account types does not overwrite manually entered balance',()=>{
  const h=harness();
  const cashFields={disabled:false},creditFields={disabled:true};
  const form={querySelector:s=>s==='[data-cash-fields]'?cashFields:creditFields,elements:{amount:{value:'456.78'},creditAmount:{value:'0.00'},creditBalanceKind:{value:'debt'}}};
  const target={value:'savings',matches:s=>s==='[data-account-type]',closest:()=>form};
  for(const fn of h.listeners.get('change'))fn({target});
  assert.equal(form.elements.amount.value,'456.78');
  target.value='credit';for(const fn of h.listeners.get('change'))fn({target});
  assert.equal(form.elements.creditAmount.value,'456.78');
  assert.equal(form.elements.creditBalanceKind.value,'credit');
  form.elements.creditBalanceKind.value='debt';
  target.value='bank';for(const fn of h.listeners.get('change'))fn({target});
  assert.equal(form.elements.amount.value,'-456.78');
});
