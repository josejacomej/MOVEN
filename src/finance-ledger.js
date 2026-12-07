import { financialPeriod, normalizeCurrency, recordCurrency } from './finance-settings.js';

export const DEFAULT_MONEY_CATEGORIES = {
  expense: ['Alimentación', 'Transporte', 'Salud', 'Casa', 'Compras', 'Ocio', 'Otros gastos'],
  income: ['Sueldo', 'Trabajo independiente', 'Reembolso', 'Otros ingresos'],
};

const integer = (value) => Number.isSafeInteger(value) ? value : 0;
const slug = (value) => encodeURIComponent(String(value).trim().toLocaleLowerCase('es'));
const shiftDay = (day, count) => new Date(new Date(`${day}T12:00:00Z`).getTime() + count * 86400000).toISOString().slice(0, 10);
const validCategoryId = (value) => typeof value === 'string' && !!value.trim() && value.length <= 256 && !/[\u0000-\u001f\u007f|]/.test(value);

function categoryKey(type, name) {
  const base = `category-${type}-${slug(name)}`;
  if (base.length <= 240) return base;
  // Keep the complete name in the hash, so names sharing a long prefix still
  // migrate to distinct stable ids. Reserve space for a collision suffix.
  let hash = 2166136261;
  const source = `${type}\0${name}`;
  for (let index = 0; index < source.length; index++) hash = Math.imul(hash ^ source.charCodeAt(index), 16777619) >>> 0;
  return `${base.slice(0, 180)}-${hash.toString(16).padStart(8, '0')}`;
}

export function ensureMoneyCategory(state, type, name) {
  const label = String(name || (type === 'income' ? 'Otros ingresos' : 'Otros gastos')).trim();
  let category = state.moneyCategories.find((item) => item.type === type && item.name === label);
  if (!category) {
    const base = categoryKey(type, label);
    let id = base, suffix = 1;
    while (state.moneyCategories.some((item) => item.id === id)) id = `${base}-${suffix++}`;
    category = { id, name: label, type, subcategories: [], archived: false };
    state.moneyCategories.push(category);
  }
  return category;
}

export function ensureLegacyAccount(state, currency = 'USD') {
  currency = normalizeCurrency(currency);
  let account = state.accounts.find((item) => (item.id === `legacy-${currency}` || item.id.startsWith(`legacy-${currency}-`)) && item.currency === currency);
  if (!account) {
    const base = `legacy-${currency}`;
    let id = base, suffix = 1;
    while (state.accounts.some((item) => item.id === id)) id = `${base}-${suffix++}`;
    account = { id, name: currency, currency, openingBalanceCents: 0, type: 'cash', archived: false };
    state.accounts.push(account);
  }
  return account;
}

// Legacy amounts are already cents. Linking records never rewrites those amounts or
// moves a previous net balance into an opening balance (which would count it twice).
export function ensureFinanceState(state) {
  const seedCategories = !state.moneyCategories?.length && !state.accounts?.length;
  for (const key of ['accounts', 'moneyCategories', 'balanceAdjustments', 'moneyTransfers', 'movements', 'budgets']) state[key] ??= [];
  for (const account of state.accounts) {
    account.currency = normalizeCurrency(account.currency);
    account.openingBalanceCents ??= 0;
    account.type ??= 'cash';
    account.archived ??= false;
    // Older cards already have signed ledger balances. Keep those amounts and
    // leave new metadata unset so import never invents a credit limit or dates.
    if (account.type === 'credit') {
      account.creditLimitCents ??= null;
      account.statementDay ??= null;
      account.paymentDay ??= null;
    }
  }
  const migratedCategoryIds = new Map();
  for (const category of state.moneyCategories) {
    if (!validCategoryId(category.id)) {
      const previousId = category.id;
      const base = categoryKey(category.type, category.name);
      let id = base, suffix = 1;
      while (state.moneyCategories.some((item) => item !== category && item.id === id)) id = `${base}-${suffix++}`;
      category.id = id;
      migratedCategoryIds.set(previousId, id);
    }
    category.subcategories ??= [];
    category.archived ??= false;
    for (const subcategory of category.subcategories) subcategory.archived ??= false;
  }
  for (const record of [...state.movements, ...state.budgets]) if (Object.hasOwn(record, 'categoryId') && migratedCategoryIds.has(record.categoryId)) record.categoryId = migratedCategoryIds.get(record.categoryId);
  if (seedCategories) for (const [type, names] of Object.entries(DEFAULT_MONEY_CATEGORIES)) for (const name of names) ensureMoneyCategory(state, type, name);
  for (const movement of state.movements) {
    const currency = recordCurrency(movement);
    const linked = state.accounts.find((item) => item.id === movement.accountId);
    if (!linked || linked.currency !== currency) movement.accountId = ensureLegacyAccount(state, currency).id;
    const category = state.moneyCategories.find((item) => item.id === movement.categoryId && item.type === movement.type);
    if (category) movement.category ||= category.name;
    else movement.categoryId = ensureMoneyCategory(state, movement.type, movement.category).id;
    movement.category ||= state.moneyCategories.find((item) => item.id === movement.categoryId).name;
    // A missing historical subcategory is retained as an archived concept.
    if (movement.subcategoryId) {
      const parent = state.moneyCategories.find((item) => item.id === movement.categoryId);
      if (!parent.subcategories.some((item) => item.id === movement.subcategoryId)) parent.subcategories.push({ id: movement.subcategoryId, name: movement.subcategory || movement.subcategoryId, archived: true });
    }
  }
  for (const budget of state.budgets) {
    const category = state.moneyCategories.find((item) => item.id === budget.categoryId && item.type === 'expense');
    if (category) budget.category ||= category.name;
    else budget.categoryId = ensureMoneyCategory(state, 'expense', budget.category).id;
    budget.category ||= state.moneyCategories.find((item) => item.id === budget.categoryId).name;
    if (budget.subcategoryId) {
      const parent = state.moneyCategories.find((item) => item.id === budget.categoryId);
      if (!parent.subcategories.some((item) => item.id === budget.subcategoryId)) parent.subcategories.push({ id: budget.subcategoryId, name: budget.subcategory || budget.subcategoryId, archived: true });
    }
  }
  if (!state.accounts.length && seedCategories) ensureLegacyAccount(state, normalizeCurrency(state.settings?.currency));
  return state;
}

export function accountBalance(state, accountId) {
  const account = (state.accounts ?? []).find((item) => item.id === accountId);
  if (!account) return 0;
  let balance = integer(account.openingBalanceCents);
  for (const movement of state.movements ?? []) {
    if (movement.accountId !== accountId) continue;
    if (movement.type === 'income') balance += integer(movement.cents);
    if (movement.type === 'expense') balance -= integer(movement.cents);
  }
  for (const adjustment of state.balanceAdjustments ?? []) if (adjustment.accountId === accountId) balance += integer(adjustment.deltaCents);
  for (const transfer of state.moneyTransfers ?? []) {
    if (transfer.fromAccountId === accountId) balance -= integer(transfer.fromCents);
    if (transfer.toAccountId === accountId) balance += integer(transfer.toCents);
  }
  return balance;
}

export function balancesByCurrency(state) {
  const balances = {};
  for (const account of state.accounts ?? []) {
    const currency = normalizeCurrency(account.currency);
    balances[currency] = (balances[currency] ?? 0) + accountBalance(state, account.id);
  }
  return balances;
}

export function missingCreditDetails(account) {
  return account.type === 'credit' && (!Number.isSafeInteger(account.creditLimitCents) || account.creditLimitCents < 0 || !Number.isInteger(account.statementDay) || account.statementDay < 1 || account.statementDay > 31 || !Number.isInteger(account.paymentDay) || account.paymentDay < 1 || account.paymentDay > 31);
}

// Credit limits are borrowing capacity, never assets or available cash. Keep
// currencies and signed ledger balances separate from their presentation.
export function financialPositionByCurrency(state) {
  const positions = {};
  for (const account of state.accounts ?? []) {
    const currency = normalizeCurrency(account.currency);
    const position = positions[currency] ??= { cashCents: 0, assetsCents: 0, debtCents: 0, creditDebtCents: 0, netCents: 0 };
    const balance = accountBalance(state, account.id);
    if (account.type !== 'credit') position.cashCents += balance;
    position.assetsCents += Math.max(0, balance);
    position.debtCents += Math.max(0, -balance);
    if (account.type === 'credit') position.creditDebtCents += Math.max(0, -balance);
    position.netCents += balance;
  }
  return positions;
}

export function creditAccountSnapshot(state, account) {
  const balanceCents = accountBalance(state, account.id);
  return {
    balanceCents,
    debtCents: Math.max(0, -balanceCents),
    creditCents: Math.max(0, balanceCents),
    availableCreditCents: Number.isSafeInteger(account.creditLimitCents) ? Math.max(0, account.creditLimitCents + balanceCents) : null,
    needsDetails: missingCreditDetails(account),
  };
}

export function nextCreditDate(day, dayOfMonth) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) return null;
  const [year, month] = day.split('-').map(Number);
  for (let offset = 0; offset < 2; offset++) {
    const last = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
    const date = new Date(Date.UTC(year, month - 1 + offset, Math.min(dayOfMonth, last))).toISOString().slice(0, 10);
    if (date >= day) return date;
  }
  return null;
}

export function financeSnapshot(state, day, settings = state.settings ?? {}) {
  const currency = normalizeCurrency(settings.currency);
  const period = financialPeriod(day, settings.monthStartsOn);
  const anchor = day.length === 7 ? period.end : day;
  const spendingByDay = Array.from({ length: 7 }, (_, index) => ({ day: shiftDay(anchor, index - 6), value: 0 }));
  const byDay = new Map(spendingByDay.map((item) => [item.day, item]));
  const categories = new Map();
  let income = 0, expenses = 0;
  for (const movement of state.movements ?? []) {
    if (recordCurrency(movement) !== currency) continue;
    if (movement.type === 'expense' && byDay.has(movement.date)) byDay.get(movement.date).value += integer(movement.cents);
    if (movement.date < period.start || movement.date >= period.nextStart) continue;
    if (movement.type === 'income') income += integer(movement.cents);
    if (movement.type === 'expense') {
      expenses += integer(movement.cents);
      const category = state.moneyCategories?.find((item) => item.id === movement.categoryId);
      const key = category?.id ?? movement.category;
      const previous = categories.get(key) ?? { name: category?.name ?? movement.category, cents: 0 };
      previous.cents += integer(movement.cents);
      categories.set(key, previous);
    }
  }
  const position = financialPositionByCurrency(state)[currency] ?? { cashCents: 0, assetsCents: 0, debtCents: 0, creditDebtCents: 0, netCents: 0 };
  return { income, expenses, balance: income - expenses, accountBalance: position.cashCents, ...position, currency, spendingByDay, categories: [...categories.values()].sort((a, b) => b.cents - a.cents) };
}

export function validTransfer(state, transfer) {
  const from = state.accounts.find((item) => item.id === transfer.fromAccountId);
  const to = state.accounts.find((item) => item.id === transfer.toAccountId);
  return !!(from && to && from.id !== to.id && Number.isSafeInteger(transfer.fromCents) && transfer.fromCents > 0 && Number.isSafeInteger(transfer.toCents) && transfer.toCents > 0 && (from.currency !== to.currency || transfer.fromCents === transfer.toCents));
}

export function financeCharts(app, snapshot) {
  const { esc } = app;
  const t = (es, en) => app.t ? app.t(es, en) : es;
  const max = Math.max(1, ...snapshot.spendingByDay.map((item) => item.value));
  const categoryMax = Math.max(1, ...snapshot.categories.map((item) => item.cents));
  return `<section class="card finance-chart-card" aria-label="${t('Gastos de los últimos siete días', 'Spending over the last seven days')}"><h2>${t('Últimos 7 días', 'Last 7 days')}</h2><p>${t('Gastos registrados por fecha', 'Expenses by transaction date')} · ${snapshot.currency}</p><ol class="finance-bars">${snapshot.spendingByDay.map(({ day, value }) => `<li><span class="finance-bar-value">${esc(app.currency(value, snapshot.currency))}</span><span class="finance-bar-track" aria-hidden="true"><i style="height:${Math.round(value / max * 100)}%"></i></span><time datetime="${day}">${esc(app.date(day))}</time></li>`).join('')}</ol></section>
  <section class="card finance-chart-card" aria-label="${t('Gastos por categoría', 'Expenses by category')}"><h2>${t('Gastos por categoría', 'Expenses by category')}</h2>${snapshot.categories.length ? `<ul class="finance-category-bars">${snapshot.categories.map(({ name, cents }) => `<li><div><span>${esc(app.financeCategoryLabel?.(name) ?? name)}</span><strong>${esc(app.currency(cents, snapshot.currency))}</strong></div><meter min="0" max="${categoryMax}" value="${cents}" aria-label="${esc(app.financeCategoryLabel?.(name) ?? name)}">${esc(app.currency(cents, snapshot.currency))}</meter></li>`).join('')}</ul>` : `<p>${t('Registra un gasto para ver su distribución.', 'Record an expense to see the breakdown.')}</p>`}</section>`;
}

export function registerFinanceLedger(app, helpers) {
  const { esc, icon, nav } = app;
  const { currencyOptions, amountField, amountCents, updateRecord, missingRecord, categoryLabel } = helpers;
  const t = (es, en) => app.t ? app.t(es, en) : es;
  const save = (view, message) => { app.go('money', { view }, { replace: true }); app.save(message); };
  const usedAccount = (id) => app.state.movements.some((item) => item.accountId === id) || app.state.balanceAdjustments.some((item) => item.accountId === id) || app.state.moneyTransfers.some((item) => item.fromAccountId === id || item.toAccountId === id);
  const usedCategory = (id) => [...app.state.movements, ...app.state.budgets].some((item) => item.categoryId === id);
  const text = (name, label, value = '', max = 80) => `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" maxlength="${max}" required></label>`;
  const actions = (label) => `<div class="form-actions lm-form-actions"><button class="btn btn-primary" type="submit">${label}</button><button class="btn btn-secondary" type="button" data-action="money-notes-back">${t('Cancelar', 'Cancel')}</button></div>`;
  const accountOptions = (selected = '') => app.state.accounts.filter((item) => !item.archived || item.id === selected).map((item) => `<option value="${esc(item.id)}" data-currency="${item.currency}"${item.id === selected ? ' selected' : ''}>${esc(item.name)} · ${item.currency}${item.type === 'credit' ? ` · ${t('Tarjeta de crédito', 'Credit card')}` : ''}${item.archived ? ` (${t('Archivada', 'Archived')})` : ''}</option>`).join('');
  app.financeAccountOptions = accountOptions;
  const typeName = (type) => ({ cash: t('Efectivo', 'Cash'), bank: t('Banco', 'Bank'), savings: t('Ahorro', 'Savings'), credit: t('Tarjeta de crédito', 'Credit card'), other: t('Otra', 'Other') })[type] ?? type;

  function accountCard(account) {
    const credit = account.type === 'credit';
    const snapshot = creditAccountSnapshot(app.state, account);
    const amount = credit ? snapshot.debtCents || snapshot.creditCents : snapshot.balanceCents;
    return '<article class="card finance-account' + (account.archived ? ' is-archived' : '') + '"><button class="finance-account-open" ' + nav('account-edit', { id: account.id }) + '><span class="finance-account-heading">' + icon('wallet',21) + '<strong>' + esc(account.name) + '</strong></span><span>' + esc(typeName(account.type)) + ' · ' + account.currency + (account.archived ? ' · ' + t('Archivada','Archived') : '') + '</span><small>' + (credit ? (snapshot.creditCents ? t('Saldo a favor','Credit balance') : t('Deuda actual','Current debt')) : t('Saldo actual','Current balance')) + '</small><b>' + esc(app.currency(amount,account.currency)) + '</b>' + (credit ? '<span>' + t('Crédito disponible','Available credit') + ': ' + (snapshot.availableCreditCents === null ? t('Completa el límite','Set a limit') : esc(app.currency(snapshot.availableCreditCents,account.currency))) + '</span><span>' + t('Corte','Statement') + ': ' + (nextCreditDate(app.today,account.statementDay) ? esc(app.date(nextCreditDate(app.today,account.statementDay))) : '—') + ' · ' + t('Pago','Payment') + ': ' + (nextCreditDate(app.today,account.paymentDay) ? esc(app.date(nextCreditDate(app.today,account.paymentDay))) : '—') + '</span>' + (snapshot.needsDetails ? '<span class="finance-credit-warning">' + t('Completar datos de la tarjeta','Complete card details') + '</span>' : '') : '') + '<small>' + t('Ver cuenta y saldo','View account and balance') + '</small></button>' + (credit && !account.archived ? '<button class="btn btn-secondary" ' + nav('transfer-new',{toAccountId:account.id}) + '>' + t('Registrar pago de tarjeta','Record card payment') + '</button>' : '') + '</article>';
  }

  app.financeAccounts = () => '<section aria-label="' + t('Cuentas','Accounts') + '"><div class="finance-tools"><button class="btn btn-primary" ' + nav('account-new') + '>' + icon('plus',17) + ' ' + t('Nueva cuenta','New account') + '</button><button class="btn btn-secondary" ' + nav('transfer-new') + '>' + t('Transferir','Transfer') + '</button></div><p class="finance-hint">' + t('La deuda de las tarjetas se muestra por separado y no reduce tu dinero disponible. El límite de crédito no es dinero propio. Los pagos se registran como transferencias para no duplicar gastos. Cada moneda se calcula por separado.','Card debt is shown separately and does not reduce your available money. A credit limit is not your money. Record payments as transfers to avoid counting expenses twice. Each currency is calculated separately.') + '</p><div class="finance-account-grid">' + app.state.accounts.map(accountCard).join('') + '</div>' + (app.state.moneyTransfers.length ? '<h2 class="finance-subheading">' + t('Transferencias','Transfers') + '</h2><div class="list-card">' + app.state.moneyTransfers.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(transfer=>{
    const from=app.state.accounts.find(item=>item.id===transfer.fromAccountId),to=app.state.accounts.find(item=>item.id===transfer.toAccountId);
    return '<button class="list-row" ' + nav('transfer-edit',{id:transfer.id}) + '><span class="row-copy"><strong>' + esc(from?.name) + ' → ' + esc(to?.name) + '</strong><span class="row-meta">' + esc(app.date(transfer.date)) + (transfer.memo ? ' · ' + esc(transfer.memo) : '') + '</span></span><span>' + esc(app.currency(transfer.fromCents,from?.currency)) + (from?.currency!==to?.currency ? ' → ' + esc(app.currency(transfer.toCents,to?.currency)) : '') + '</span></button>';
  }).join('') + '</div>' : '') + '</section>';

  const optionalMoney = (name, label, value) => '<label class="field"><span>' + label + '</span><input name="' + name + '" inputmode="decimal" pattern="([0-9]{1,9}([.,][0-9]{1,2})?|[.,][0-9]{1,2})" placeholder="' + t('Sin completar','Not set') + '" value="' + (Number.isSafeInteger(value) ? (value/100).toFixed(2) : '') + '"></label>';
  function accountForm({ id } = {}) {
    const existing = app.state.accounts.find(item=>item.id===id);
    if(id&&!existing)return missingRecord(t('Cuenta','Account'),'money');
    const currency=existing?.currency??normalizeCurrency(app.settings?.currency);
    const balance=existing?accountBalance(app.state,id):0;
    const isCredit=existing?.type==='credit';
    const adjustments=app.state.balanceAdjustments.filter(item=>item.accountId===id).slice().reverse();
    const dayField=(name,label,value)=>'<label class="field"><span>' + label + '</span><input name="' + name + '" type="number" min="1" max="31" step="1" placeholder="' + t('Sin completar','Not set') + '" value="' + (value??'') + '"></label>';
    const body='<form class="form-grid lm-form" data-form="account-save" data-id="' + esc(id||'') + '">' + text('name',t('Nombre','Name'),existing?.name) + '<label class="field"><span>' + t('Tipo de cuenta','Account type') + '</span><select name="type" data-account-type>' + ['cash','bank','savings','credit','other'].map(type=>'<option value="' + type + '"' + (existing?.type===type?' selected':'') + '>' + typeName(type) + '</option>').join('') + '</select></label><label class="field"><span>' + t('Moneda','Currency') + '</span><select name="currency"' + (existing?' disabled':'') + '>' + currencyOptions(currency) + '</select>' + (existing?'<small>' + t('La moneda se conserva para mantener el historial.','The currency is preserved with the account history.') + '</small>':'') + '</label><fieldset class="finance-account-balance-fields" data-cash-fields' + (isCredit?' hidden disabled':'') + '>' + amountField(existing?t('Saldo actual real','Actual current balance'):t('Saldo inicial','Opening balance'),balance,true) + '</fieldset><fieldset class="finance-credit-fields" data-credit-fields' + (!isCredit?' hidden disabled':'') + '><legend>' + t('Datos de la tarjeta de crédito','Credit card details') + '</legend>' + (existing&&missingCreditDetails(existing)?'<p class="finance-credit-warning">' + t('Tu saldo e historial se conservaron. Completa los datos que falten; puedes guardar y completarlos después.','Your balance and history have been preserved. Complete missing details now or save and add them later.') + '</p>':'') + '<label class="field"><span>' + t('Estado del saldo','Balance type') + '</span><select name="creditBalanceKind"><option value="debt"' + (balance<=0?' selected':'') + '>' + t('Deuda pendiente','Outstanding debt') + '</option><option value="credit"' + (balance>0?' selected':'') + '>' + t('Saldo a favor','Credit balance') + '</option></select></label><label class="field"><span>' + t('Monto actual de deuda o saldo a favor','Current debt or credit amount') + '</span><input name="creditAmount" inputmode="decimal" pattern="([0-9]{1,9}([.,][0-9]{1,2})?|[.,][0-9]{1,2})" value="' + (Math.abs(balance)/100).toFixed(2) + '" required><small>' + t('Escribe el monto positivo y elige si es deuda o saldo a favor.','Enter a positive amount and choose debt or credit balance.') + '</small></label>' + optionalMoney('creditLimit',t('Límite de crédito (opcional)','Credit limit (optional)'),existing?.creditLimitCents) + dayField('statementDay',t('Día de corte (opcional)','Statement closing day (optional)'),existing?.statementDay) + dayField('paymentDay',t('Día de pago (opcional)','Payment due day (optional)'),existing?.paymentDay) + '<p class="finance-hint">' + t('Los días 29, 30 o 31 se interpretan como el último día disponible en meses más cortos. Estos datos son informativos; no calculan intereses ni pagos mínimos.','Days 29, 30 or 31 mean the last available day in shorter months. These details are informational; interest and minimum payments are not calculated.') + '</p></fieldset><p class="finance-hint">' + (existing?t('Al guardar un saldo distinto se registra un ajuste, sin contarlo como ingreso o gasto. Para pagar una tarjeta usa Registrar pago de tarjeta.','Saving a different balance records an adjustment without counting it as income or expense. To pay a card, use Record card payment.'):t('Introduce el saldo que ya tienes. El saldo inicial no cuenta como ingreso o gasto.','Enter your existing balance. Opening balances do not count as income or expenses.')) + '</p>' + (existing?'<label class="field"><span>' + t('Motivo del ajuste (opcional)','Adjustment reason (optional)') + '</span><input name="memo" maxlength="100"></label>':'') + actions(t('Guardar cuenta','Save account')) + (existing?'<button class="btn btn-text lm-delete-trigger" type="button" data-action="account-remove" data-id="' + esc(id) + '">' + (existing.archived?t('Restaurar cuenta','Restore account'):usedAccount(id)||existing.openingBalanceCents?t('Archivar cuenta','Archive account'):t('Eliminar cuenta','Delete account')) + '</button>':'') + '</form>' + (adjustments.length?'<section class="card finance-audit"><h2>' + t('Historial de ajustes','Adjustment history') + '</h2><ul>' + adjustments.map(item=>'<li><time datetime="' + item.date + '">' + esc(app.date(item.date)) + '</time> · ' + esc(app.currency(item.deltaCents,currency)) + (item.memo?' · ' + esc(item.memo):'') + '</li>').join('') + '</ul></section>':'');
    return app.page({title:existing?t('Editar cuenta','Edit account'):t('Nueva cuenta','New account'),back:true,body});
  }
  document.addEventListener('change',event=>{
    if(!event.target.matches?.('[data-account-type]'))return;
    const form=event.target.closest('form');
    const credit=event.target.value==='credit';
    const cashFields=form.querySelector('[data-cash-fields]'),creditFields=form.querySelector('[data-credit-fields]');
    if (credit === !creditFields.disabled) return;
    const amount=form.elements.amount,creditAmount=form.elements.creditAmount,kind=form.elements.creditBalanceKind;
    if(credit){
      const value=Number(amount.value.replace(',','.'));
      if(Number.isFinite(value)){creditAmount.value=Math.abs(value).toFixed(2);kind.value=value>0?'credit':'debt';}
    }else{
      const value=Number(creditAmount.value.replace(',','.'));
      if(Number.isFinite(value))amount.value=(value*(kind.value==='credit'?1:-1)).toFixed(2);
    }
    cashFields.hidden=credit;cashFields.disabled=credit;creditFields.hidden=!credit;creditFields.disabled=!credit;
  });
  app.register('account-new',accountForm);app.register('account-edit',accountForm);
  app.form('account-save',(data,form)=>{
    const existing=app.state.accounts.find(item=>item.id===form.dataset.id);
    const type=['cash','bank','savings','credit','other'].includes(data.get('type'))?data.get('type'):'cash';
    let amount;
    if(type==='credit'&&data.has('creditAmount')){
      const value=String(data.get('creditAmount')).trim();
      if(!/^(?:[0-9]{1,9}(?:[.,][0-9]{1,2})?|[.,][0-9]{1,2})$/.test(value)||!['debt','credit'].includes(data.get('creditBalanceKind')))return app.toast(t('Revisa el monto y el tipo de saldo de la tarjeta','Check the card amount and balance type'));
      amount=Math.round(Number(value.replace(',','.'))*100)*(data.get('creditBalanceKind')==='credit'?1:-1);
    }else amount=amountCents(data,form,true); // Legacy callers keep signed balances.
    const name=String(data.get('name')??'').trim();
    if(amount===null||!Number.isSafeInteger(amount)||!name)return;
    const creditDetails={};
    if(type==='credit'){
      const limit=String(data.get('creditLimit')??'').trim();
      if(limit&&!/^(?:[0-9]{1,9}(?:[.,][0-9]{1,2})?|[.,][0-9]{1,2})$/.test(limit))return app.toast(t('El límite debe ser cero o un monto positivo','The limit must be zero or a positive amount'));
      creditDetails.creditLimitCents=data.has('creditLimit')?(limit?Math.round(Number(limit.replace(',','.'))*100):null):existing?.creditLimitCents??null;
      for(const key of ['statementDay','paymentDay']){
        const value=String(data.get(key)??'').trim();
        if(value&&(!/^\d{1,2}$/.test(value)||Number(value)<1||Number(value)>31))return app.toast(t('Los días de corte y pago deben estar entre 1 y 31','Statement and payment days must be between 1 and 31'));
        creditDetails[key]=data.has(key)?(value?Number(value):null):existing?.[key]??null;
      }
    }
    if(existing){
      const deltaCents=amount-accountBalance(app.state,existing.id);
      if(deltaCents)app.state.balanceAdjustments.push({id:app.id(),accountId:existing.id,deltaCents,date:app.today,memo:String(data.get('memo')??'').trim()});
      Object.assign(existing,{name,type,...creditDetails});
    }else app.state.accounts.push({id:app.id(),name,type,currency:normalizeCurrency(data.get('currency'),normalizeCurrency(app.settings?.currency)),openingBalanceCents:amount,archived:false,...creditDetails});
    save('accounts',t('Cuenta guardada','Account saved'));
  });
  app.action('account-remove', ({ id }) => {
    const account = app.state.accounts.find((item) => item.id === id);
    if (!account) return;
    if (account.archived) account.archived = false;
    else if (usedAccount(id) || account.openingBalanceCents) account.archived = true;
    else app.state.accounts = app.state.accounts.filter((item) => item.id !== id);
    save('accounts', t('Cuenta actualizada', 'Account updated'));
  });

  app.financeCategories = () => `<div class="finance-tools"><button class="btn btn-primary" ${nav('money-category-new')}>${icon('plus', 17)} ${t('Nueva categoría', 'New category')}</button></div><p class="finance-hint">${t('Personaliza categorías y subcategorías. Los conceptos usados se archivan para conservar su historial.', 'Customize categories and subcategories. Used concepts are archived to preserve their history.')}</p>${['income', 'expense'].map((type) => `<section><h2 class="finance-subheading">${type === 'income' ? t('Ingresos', 'Income') : t('Gastos', 'Expenses')}</h2><div class="finance-concept-list">${app.state.moneyCategories.filter((item) => item.type === type).map((category) => `<article class="card finance-concept${category.archived ? ' is-archived' : ''}"><div><button class="finance-text-button" ${nav('money-category-edit', { id: category.id })}><strong>${esc(categoryLabel(category.name))}</strong>${category.archived ? ` · ${t('Archivada', 'Archived')}` : ''} ${icon('chevron-right', 16)}</button><button class="btn btn-text" ${nav('money-subcategory-new', { categoryId: category.id })}>${icon('plus', 15)} ${t('Subcategoría', 'Subcategory')}</button></div>${category.subcategories.length ? `<div class="finance-subcategories">${category.subcategories.map((item) => `<button class="chip" ${nav('money-subcategory-edit', { categoryId: category.id, id: item.id })}>${esc(item.name)}${item.archived ? ` · ${t('Archivada', 'Archived')}` : ''}</button>`).join('')}</div>` : ''}</article>`).join('')}</div></section>`).join('')}`;

  function categoryForm({ id, categoryId } = {}) {
    const isSubcategory = !!categoryId;
    const parent = isSubcategory ? app.state.moneyCategories.find((item) => item.id === categoryId) : null;
    const existing = (parent?.subcategories ?? app.state.moneyCategories).find((item) => item.id === id);
    if ((id && !existing) || (isSubcategory && !parent)) return missingRecord(t('Categoría', 'Category'), 'money');
    return app.page({ title: isSubcategory ? (existing ? t('Editar subcategoría', 'Edit subcategory') : t('Nueva subcategoría', 'New subcategory')) : (existing ? t('Editar categoría', 'Edit category') : t('Nueva categoría', 'New category')), back: true, body: `<form class="form-grid lm-form" data-form="money-category-save" data-id="${esc(id || '')}" data-category-id="${esc(categoryId || '')}">${text('name', t('Nombre', 'Name'), existing?.name)}${parent ? `<p>${esc(categoryLabel(parent.name))}</p>` : `<label class="field"><span>${t('Tipo', 'Type')}</span><select name="type"${existing ? ' disabled' : ''}><option value="expense"${existing?.type !== 'income' ? ' selected' : ''}>${t('Gasto', 'Expense')}</option><option value="income"${existing?.type === 'income' ? ' selected' : ''}>${t('Ingreso', 'Income')}</option></select></label>`}${actions(t('Guardar', 'Save'))}${existing ? `<button type="button" class="btn btn-text lm-delete-trigger" data-action="money-category-remove" data-id="${esc(id)}" data-category-id="${esc(categoryId || '')}">${existing.archived ? t('Restaurar', 'Restore') : t('Eliminar o archivar', 'Delete or archive')}</button>` : ''}</form>` });
  }
  for (const route of ['money-category-new', 'money-category-edit', 'money-subcategory-new', 'money-subcategory-edit']) app.register(route, categoryForm);
  app.form('money-category-save', (data, form) => {
    const name = String(data.get('name') ?? '').trim();
    if (!name) return;
    const parent = app.state.moneyCategories.find((item) => item.id === form.dataset.categoryId);
    const items = parent?.subcategories ?? app.state.moneyCategories;
    const existing = items.find((item) => item.id === form.dataset.id);
    const type = parent?.type ?? existing?.type ?? (data.get('type') === 'income' ? 'income' : 'expense');
    if (items.some((item) => item.id !== existing?.id && item.name.toLocaleLowerCase() === name.toLocaleLowerCase() && (parent || item.type === type))) return app.toast(t('Este nombre ya existe', 'This name already exists'));
    if (existing) existing.name = name;
    else items.push(parent ? { id: app.id(), name, archived: false } : { id: app.id(), name, type, subcategories: [], archived: false });
    save('categories', t('Categoría guardada', 'Category saved'));
  });
  app.action('money-category-remove', ({ id, categoryId }) => {
    const parent = app.state.moneyCategories.find((item) => item.id === categoryId);
    const items = parent?.subcategories ?? app.state.moneyCategories;
    const item = items.find((item) => item.id === id);
    if (!item) return;
    const used = parent ? [...app.state.movements, ...app.state.budgets].some((record) => record.subcategoryId === id) : usedCategory(id) || item.subcategories.some((sub) => [...app.state.movements, ...app.state.budgets].some((record) => record.subcategoryId === sub.id));
    if (item.archived) item.archived = false;
    else if (used) item.archived = true;
    else items.splice(items.indexOf(item), 1);
    save('categories', t('Categoría actualizada', 'Category updated'));
  });

  function transferForm({ id, toAccountId } = {}) {
    const existing = app.state.moneyTransfers.find((item) => item.id === id);
    if (id && !existing) return missingRecord(t('Transferencia', 'Transfer'), 'money');
    return app.page({ title: existing ? t('Editar transferencia', 'Edit transfer') : t('Transferir entre cuentas', 'Transfer between accounts'), back: true, body: `<form class="form-grid lm-form" data-form="transfer-save" data-id="${esc(id || '')}"><label class="field"><span>${t('Desde', 'From')}</span><select name="fromAccountId" required>${accountOptions(existing?.fromAccountId ?? app.state.accounts.find((item) => !item.archived && item.type !== 'credit' && item.id !== toAccountId)?.id)}</select></label><label class="field"><span>${t('Hacia', 'To')}</span><select name="toAccountId" required>${accountOptions(existing?.toAccountId ?? toAccountId ?? app.state.accounts.filter((item) => !item.archived)[1]?.id)}</select></label>${amountField(t('Monto que sale', 'Amount sent'), existing?.fromCents)}<label class="field"><span>${t('Monto que recibe la otra cuenta', 'Amount received by the other account')}</span><input name="received" inputmode="decimal" value="${existing ? (existing.toCents / 100).toFixed(2) : ''}" placeholder="0.00" required></label><p class="finance-hint">${t('Para pagar una tarjeta, transfiere desde tu banco o efectivo hacia la tarjeta: baja su deuda sin repetir el gasto. Si ambas cuentas usan la misma moneda, los montos deben coincidir. Para distintas monedas indica ambos montos.', 'To pay a card, transfer from your bank or cash to the card: its debt decreases without repeating the expense. Amounts must match in the same currency. For different currencies enter both amounts.')}</p><label class="field"><span>${t('Fecha', 'Date')}</span><input name="date" type="date" value="${esc(existing?.date ?? app.today)}" required></label><label class="field"><span>${t('Descripción (opcional)', 'Description (optional)')}</span><input name="memo" value="${esc(existing?.memo || '')}" maxlength="100"></label>${actions(t('Guardar transferencia', 'Save transfer'))}${existing ? `<button class="btn btn-text lm-delete-trigger" type="button" data-action="transfer-delete" data-id="${esc(id)}">${t('Eliminar transferencia', 'Delete transfer')}</button>` : ''}</form>` });
  }
  app.register('transfer-new', transferForm); app.register('transfer-edit', transferForm);
  app.form('transfer-save', (data, form) => {
    const fromCents = amountCents(data, form);
    if (fromCents === null) return;
    const received = String(data.get('received') ?? '').trim();
    const toCents = Math.round(Number(received.replace(',', '.')) * 100);
    const record = { id: form.dataset.id || app.id(), fromAccountId: data.get('fromAccountId'), toAccountId: data.get('toAccountId'), fromCents, toCents, date: data.get('date'), memo: String(data.get('memo') ?? '').trim() };
    if (!/^(?:[0-9]{1,9}(?:[.,][0-9]{1,2})?|[.,][0-9]{1,2})$/.test(received) || !validTransfer(app.state, record)) return app.toast(t('Revisa las cuentas y los montos de la transferencia', 'Check the transfer accounts and amounts'));
    updateRecord(app.state.moneyTransfers, record);
    save('accounts', t('Transferencia guardada', 'Transfer saved'));
  });
  app.action('transfer-delete', ({ id }) => {
    app.state.moneyTransfers = app.state.moneyTransfers.filter((item) => item.id !== id);
    save('accounts', t('Transferencia eliminada', 'Transfer deleted'));
  });
}
