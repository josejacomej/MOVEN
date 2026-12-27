import { SUPPORTED_CURRENCIES, normalizeCurrency, recordCurrency, financialPeriod, financialPeriodForMonth, periodLabel } from './finance-settings.js';
import { ensureFinanceState, ensureLegacyAccount, ensureMoneyCategory, financeSnapshot, financeCharts, registerFinanceLedger } from './finance-ledger.js';

export function seedMoneyNotes(app) {
  const month = app.today.slice(0, 7);
  return {
    movements: [
      { id: 'movement-salary', type: 'income', cents: 125000, category: 'Sueldo', date: `${app.today.slice(0, 7)}-01`, memo: '' },
      { id: 'movement-groceries', type: 'expense', cents: 6850, category: 'Alimentación', date: app.shift(app.today, -1), memo: 'Supermercado' },
    ],
    budgets: [
      { id: 'budget-food', month, category: 'Alimentación', limit: 20000 },
      { id: 'budget-transport', month, category: 'Transporte', limit: 7500 },
    ],
    notes: [
      {
        id: 'note-meals',
        title: 'Ideas para comidas rápidas',
        content: 'Tazón de yogur, avena y fruta para desayunar. En la cena, combinar verduras asadas con garbanzos o pollo.',
        tags: ['Nutrición', 'Ideas'],
        updatedAt: `${app.shift(app.today, -1)}T18:00:00Z`,
      },
      {
        id: 'note-november',
        title: 'Pendientes del mes',
        content: 'Revisar suscripciones y preparar la lista de compras de la semana.',
        tags: ['Personal'],
        updatedAt: `${app.shift(app.today, -3)}T18:00:00Z`,
      },
    ],
  };
}

export function getMoneyTotals(movements, day, options = {}) {
  let income = 0;
  let expenses = 0;
  const period = financialPeriod(day, options.monthStartsOn);
  const currency = normalizeCurrency(options.currency);
  for (const movement of movements) {
    if (movement.date < period.start || movement.date >= period.nextStart || recordCurrency(movement) !== currency) continue;
    if (movement.type === 'income') income += movement.cents;
    else expenses += movement.cents;
  }
  return { income, expenses, balance: income - expenses };
}

export function getBudgetSummaries(budgets, movements, month, options = {}) {
  const period = financialPeriod(month, options.monthStartsOn);
  const currency = normalizeCurrency(options.currency);
  const spending = new Map();
  for (const movement of movements) {
    if (movement.type !== 'expense' || movement.date < period.start || movement.date >= period.nextStart || recordCurrency(movement) !== currency) continue;
    const key = movement.categoryId || movement.category;
    spending.set(key, (spending.get(key) ?? 0) + movement.cents);
    if (movement.subcategoryId) {
      const subkey = `${key}\0${movement.subcategoryId}`;
      spending.set(subkey, (spending.get(subkey) ?? 0) + movement.cents);
    }
  }
  return budgets.filter((budget) => budget.month === period.key && recordCurrency(budget) === currency).map((budget) => {
    const key = budget.categoryId || budget.category;
    const spent = spending.get(budget.subcategoryId ? `${key}\0${budget.subcategoryId}` : key) ?? 0;
    return { ...budget, spent, available: budget.limit - spent };
  });
}

function shiftMonth(month, amount) {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 7);
}

function normalize(text) {
  return text.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Mark}/gu, '');
}

function readTags(text) {
  const tags = new Map();
  for (const item of text.split(',')) {
    const tag = item.trim().replace(/^#+/, '').trim();
    if (tag && !tags.has(normalize(tag))) tags.set(normalize(tag), tag);
  }
  return [...tags.values()];
}

export function registerMoneyNotes(app) {
  const { esc, icon, nav } = app;
  const t = (es, en) => app.t ? app.t(es, en) : es;
  const settings = () => app.settings ?? app.state.settings ?? {};
  const currentMonth = () => financialPeriod(app.today, settings().monthStartsOn).key;
  const selectedCurrency = () => normalizeCurrency(settings().currency);
  const labelPeriod = (month) => app.periodLabel ? app.periodLabel(month) : periodLabel(month, settings(), app.locale ?? 'es-EC');
  let noteQuery = '';
  let noteTag = '';

  ensureFinanceState(app.state);
  app.moneyTotals = () => getMoneyTotals(app.state.movements, app.today, settings());
  app.moneyInsights = (day = app.today) => financeSnapshot(app.state, day, settings());

  const addButton = (label, route, params) => `
    <button type="button" class="btn btn-primary" ${nav(route, params)}>
      ${icon('plus', 18)}<span>${label}</span>
    </button>`;

  const updateRecord = (records, record) => {
    const index = records.findIndex(({ id }) => id === record.id);
    if (index === -1) records.unshift(record);
    else records[index] = record;
  };

  function moneyParams(month, view, currency = selectedCurrency()) {
    return { ...(month !== currentMonth() && { month }), ...(view !== 'movements' && { view }), ...(currency !== selectedCurrency() && { currency }) };
  }

  function showMoney(month, view, currency) {
    app.go('money', moneyParams(month, view, currency), { replace: true });
  }

  function budgetCard(budget) {
    const { id, limit, spent, available } = budget;
    const currency = normalizeCurrency(budget.currency);
    const category = app.state.moneyCategories.find((item) => item.id === budget.categoryId);
    const subcategory = category?.subcategories.find((item) => item.id === budget.subcategoryId);
    const label = [categoryLabel(category?.name ?? budget.category), subcategory?.name ?? budget.subcategory].filter(Boolean).join(' · ');
    return `<button type="button" class="card lm-budget-card" ${nav('budget-edit', { id })}>
      <span class="lm-budget-heading"><span class="leading mint">${icon('target', 19)}</span>
        <span class="row-copy"><strong class="row-title">${esc(label)}</strong><span class="row-meta">${t('Límite', 'Limit')} ${esc(app.currency(limit, currency))}</span></span>
        <span class="lm-movement-chevron">${icon('chevron-right', 16)}</span>
      </span>
      <progress class="lm-budget-meter${available < 0 ? ' over-limit' : ''}" max="${limit}" value="${Math.min(spent, limit)}" aria-label="${esc(t('Presupuesto usado de ', 'Budget used for ') + label)}"></progress>
      <span class="lm-budget-amounts"><span>${t('Gastado', 'Spent')} <strong>${esc(app.currency(spent, currency))}</strong></span>
        <span class="${available < 0 ? 'negative' : 'positive'}">${available < 0 ? t('Excedido', 'Over budget') : t('Disponible', 'Available')} <strong>${esc(app.currency(Math.abs(available), currency))}</strong></span></span>
    </button>`;
  }

  app.register('money', ({ month = currentMonth(), view = 'movements', currency: currencyParam } = {}) => {
    ensureFinanceState(app.state);
    const currency = normalizeCurrency(currencyParam, selectedCurrency());
    const options = { ...settings(), currency };
    const { income, expenses, balance } = getMoneyTotals(app.state.movements, month, options);
    const label = labelPeriod(month);
    const period = financialPeriodForMonth(month, settings().monthStartsOn);
    const budgetView = view === 'budgets';
    const movements = app.state.movements.filter((record) => record.date >= period.start && record.date < period.nextStart && recordCurrency(record) === currency)
      .sort((a, b) => b.date.localeCompare(a.date));
    const movementRows = movements.map((movement) => {
      const isIncome = movement.type === 'income';
      const account = app.state.accounts.find((item) => item.id === movement.accountId);
      const category = app.state.moneyCategories.find((item) => item.id === movement.categoryId);
      const subcategory = category?.subcategories.find((item) => item.id === movement.subcategoryId);
      const categoryName = categoryLabel(category?.name ?? movement.category);
      const metadata = [movement.memo && categoryName, subcategory?.name ?? movement.subcategory, account?.name, app.date(movement.date)].filter(Boolean).join(' · ');
      return `
        <button type="button" class="list-row lm-movement-row" ${nav('movement-edit', { id: movement.id, month })}>
          <span class="leading ${isIncome ? 'lm-money-income' : 'lm-money-expense'}">${icon(isIncome ? 'arrow-down-left' : 'arrow-up-right', 19)}</span>
          <span class="row-copy"><span class="row-title">${esc(movement.memo || categoryName)}</span><span class="row-meta">${esc(metadata)}</span></span>
          <span class="lm-movement-amount ${isIncome ? 'positive' : ''}">${isIncome ? '+' : '−'}${esc(app.currency(movement.cents, recordCurrency(movement)))}</span>
          <span class="lm-movement-chevron">${icon('chevron-right', 16)}</span>
        </button>`;
    }).join('');
    const budgets = budgetView ? getBudgetSummaries(app.state.budgets, app.state.movements, month, options) : [];
    const snapshot = financeSnapshot(app.state, month === currentMonth() ? app.today : month, options);
    const extraView = view === 'accounts' ? app.financeAccounts() : view === 'categories' ? app.financeCategories() : view === 'statistics' ? financeCharts(app, snapshot) : null;

    return app.page({
      title: t('Dinero', 'Money'),
      body: `
        <label class="field"><span>${t('Moneda consultada', 'Display currency')}</span><select data-money-currency data-month="${esc(month)}" data-view="${esc(view)}">${currencyOptions(currency)}</select></label>
        <div class="lm-money-views segment" aria-label="${t('Vistas de Dinero', 'Money views')}">
          ${[['movements', t('Resumen', 'Summary')], ['accounts', t('Cuentas', 'Accounts')], ['budgets', t('Presupuestos', 'Budgets')], ['categories', t('Categorías', 'Categories')], ['statistics', t('Estadísticas', 'Statistics')]].map(([key, title]) => `<button type="button" data-action="money-view" data-month="${esc(month)}" data-currency="${currency}" data-view="${key}" aria-pressed="${view === key}">${title}</button>`).join('')}
        </div>
        <div class="card lm-money-month-picker">
          <button class="icon-btn" type="button" data-action="money-month" data-month="${esc(month)}" data-currency="${currency}" data-view="${view}" data-step="-1" aria-label="${t('Período anterior', 'Previous period')}">${icon('chevron-left', 19)}</button>
          <strong>${esc(label)}</strong>
          <button class="icon-btn" type="button" data-action="money-month" data-month="${esc(month)}" data-currency="${currency}" data-view="${view}" data-step="1" aria-label="${t('Período siguiente', 'Next period')}">${icon('chevron-right', 19)}</button>
        </div>
        ${extraView ?? (budgetView ? `<section class="lm-budget-section" aria-label="${t('Presupuestos', 'Budgets')}">
          ${app.heading(t('Por categoría', 'By category'))}
          ${budgets.length ? budgets.map(budgetCard).join('') : app.empty('target', t('Sin presupuestos este mes', 'No budgets for this period'), t('Define un límite para una categoría de gastos.', 'Set a limit for an expense category.'))}
          <div class="lm-wide-action">${addButton(t('Nuevo presupuesto', 'New budget'), 'budget-new', { month, currency })}</div>
        </section>` : `<section class="card lm-money-summary" aria-label="${t('Resumen de', 'Summary for')} ${esc(label)}">
          <div class="lm-money-balance-head">
            <div><div class="lm-money-label">${t('Balance del período', 'Period balance')}</div><div class="lm-money-balance">${esc(app.currency(balance, currency))}</div></div>
            <span class="lm-money-wallet" aria-hidden="true">${icon('wallet', 23)}</span>
          </div>
          <div class="lm-money-split">
            <div><div class="lm-money-stat-label">${icon('arrow-down-left', 16)} ${t('Ingresos', 'Income')}</div><div class="lm-money-stat-value">${esc(app.currency(income, currency))}</div></div>
            <div><div class="lm-money-stat-label">${icon('arrow-up-right', 16)} ${t('Gastos', 'Expenses')}</div><div class="lm-money-stat-value">${esc(app.currency(expenses, currency))}</div></div>
          </div>
          <div class="finance-current-balance"><span>${t('Dinero disponible', 'Available money')}</span><strong>${esc(app.currency(snapshot.cashCents, currency))}</strong><small>${t('Saldo de efectivo, bancos y otras cuentas. La deuda de tarjetas se muestra aparte.', 'Cash, bank and other account balances. Card debt is shown separately.')}</small></div>
          <dl class="finance-position"><div><dt>${t('Patrimonio bruto', 'Total assets')}</dt><dd>${esc(app.currency(snapshot.assetsCents, currency))}</dd></div><div><dt>${t('Deuda', 'Debt')}</dt><dd>${esc(app.currency(snapshot.debtCents, currency))}</dd></div><div><dt>${t('Dinero neto', 'Net money')}</dt><dd>${esc(app.currency(snapshot.netCents, currency))}</dd></div></dl>
          <p class="finance-position-note">${t('Dinero neto = patrimonio bruto − deuda. El crédito disponible de una tarjeta no se suma a tu patrimonio. Son saldos actuales de todas las fechas.', 'Net money = total assets − debt. Available card credit is not added to your assets. These are current balances from all dates.')}</p>
        </section>
        <div class="lm-wide-action">${addButton(t('Registrar movimiento', 'Add transaction'), 'movement-new', { month, currency })}</div>
        <section aria-label="${t('Movimientos', 'Transactions')}">
          ${app.heading(t('Movimientos', 'Transactions'))}
          ${movementRows ? `<div class="list-card lm-movements">${movementRows}</div>` : app.empty('receipt', t('Todavía no hay movimientos', 'No transactions yet'), t('Registra un ingreso o un gasto para comenzar.', 'Record income or an expense to get started.'))}
        </section>`)}`,
    });
  });

  app.action('money-view', ({ month, view, currency }) => showMoney(month, view, currency));
  app.action('money-month', ({ month, step, view, currency }) => showMoney(shiftMonth(month, Number(step)), view, currency));

  function currencyOptions(currency) {
    return SUPPORTED_CURRENCIES.map((code) => `<option value="${code}"${code === currency ? ' selected' : ''}>${code}</option>`).join('');
  }

  function currencyField(currency) {
    return `<label class="field"><span>${t('Moneda', 'Currency')}</span><select name="currency" required>${currencyOptions(currency)}</select></label>`;
  }

  function categoryOptions(type, category = '', categoryId = '') {
    const items = app.state.moneyCategories.filter((item) => item.type === type && (!item.archived || item.id === categoryId || item.name === category));
    return `
      <option value="" disabled${!category ? ' selected' : ''}>${t('Selecciona una categoría', 'Select a category')}</option>
      ${items.map((item) => `<option value="${esc(item.id)}"${categoryId === item.id || (!categoryId && category === item.name) ? ' selected' : ''}>${esc(categoryLabel(item.name))}${item.archived ? ` (${t('Archivada', 'Archived')})` : ''}</option>`).join('')}`;
  }

  function subcategoryOptions(categoryId, selected = '') {
    const items = app.state.moneyCategories.find((item) => item.id === categoryId)?.subcategories ?? [];
    return `<option value="">${t('Sin subcategoría', 'No subcategory')}</option>${items.filter((item) => !item.archived || item.id === selected).map((item) => `<option value="${esc(item.id)}"${item.id === selected ? ' selected' : ''}>${esc(item.name)}${item.archived ? ` (${t('Archivada', 'Archived')})` : ''}</option>`).join('')}`;
  }

  function readCategory(data, type, existing) {
    const value = String(data.get('categoryId') || data.get('category') || '').trim();
    const category = app.state.moneyCategories.find((item) => item.type === type && (item.id === value || item.name === value));
    if (category) return !category.archived || category.id === existing?.categoryId ? category : null;
    // Older callers supply category names rather than ids.
    if (value && !app.state.moneyCategories.some((item) => item.id === value)) return ensureMoneyCategory(app.state, type, value);
    return null;
  }

  function categoryLabel(category) {
    const translations = { 'Alimentación': 'Food', Transporte: 'Transport', Salud: 'Health', Casa: 'Home', Compras: 'Shopping', Ocio: 'Leisure', 'Otros gastos': 'Other expenses', Sueldo: 'Salary', 'Trabajo independiente': 'Freelance work', Reembolso: 'Refund', 'Otros ingresos': 'Other income' };
    return translations[category] ? t(category, translations[category]) : category;
  }

  function amountField(label, cents = 0, signed = false) {
    return `<label class="field lm-money-input"><span>${label}</span><input name="amount" type="text" inputmode="decimal" pattern="${signed ? '-?' : ''}([0-9]{1,9}([.,][0-9]{1,2})?|[.,][0-9]{1,2})" title="${t('Usa hasta dos decimales, separados por punto o coma.', 'Use up to two decimal places, separated by a dot or comma.')}" placeholder="0.00" value="${cents || signed ? (cents / 100).toFixed(2) : ''}" required></label>`;
  }

  function amountCents(data, form, signed = false) {
    const amount = String(data.get('amount') ?? '').trim();
    const cents = Math.round(Number(amount.replace(',', '.')) * 100);
    const pattern = signed ? /^-?(?:[0-9]{1,9}(?:[.,][0-9]{1,2})?|[.,][0-9]{1,2})$/ : /^(?:[0-9]{1,9}(?:[.,][0-9]{1,2})?|[.,][0-9]{1,2})$/;
    if (pattern.test(amount) && Number.isSafeInteger(cents) && (signed || cents > 0)) return cents;
    app.toast(signed ? t('Ingresa un saldo válido con hasta dos decimales', 'Enter a valid balance with up to two decimals') : t('Ingresa un monto mayor a cero', 'Enter an amount greater than zero'));
    form.elements.amount?.focus();
    return null;
  }

  function movementForm({ id, day, month = currentMonth(), currency: currencyParam } = {}) {
    ensureFinanceState(app.state);
    const existing = app.state.movements.find((movement) => movement.id === id);
    if (id && !existing) return missingRecord(t('Movimiento', 'Transaction'), 'money');
    const currency = existing ? recordCurrency(existing) : normalizeCurrency(currencyParam, selectedCurrency());
    const chosen = /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') && Number.isFinite(Date.parse(day+'T12:00:00Z')) && new Date(day+'T12:00:00Z').toISOString().slice(0,10)===day && day<=app.today;
    const defaultDate = chosen ? day : month === currentMonth() ? app.today : financialPeriodForMonth(month, settings().monthStartsOn).start;
    const { type, cents, category, date, memo } = existing || { type: 'expense', cents: 0, category: '', date: defaultDate, memo: '' };
    const account = app.state.accounts.find((item) => item.id === existing?.accountId) ?? app.state.accounts.find((item) => !item.archived && item.currency === currency) ?? app.state.accounts.find((item) => !item.archived);
    if (!account) return app.page({ title: t('Nuevo movimiento', 'New transaction'), back: true, body: app.empty('wallet', t('Primero crea una cuenta', 'Create an account first'), t('Elige un nombre, una moneda y tu saldo inicial.', 'Choose a name, a currency and an opening balance.'), addButton(t('Nueva cuenta', 'New account'), 'account-new')) });
    return app.page({
      title: existing ? t('Editar movimiento', 'Edit transaction') : t('Nuevo movimiento', 'New transaction'),
      back: true,
      body: `
        <form class="form-grid lm-form" data-form="movement-save"${existing ? ` data-id="${esc(existing.id)}"` : ''}>
          <fieldset class="lm-type-field">
            <legend>${t('Tipo de movimiento', 'Transaction type')}</legend>
            <div class="segment lm-money-type">
              <label><input type="radio" name="type" value="expense" ${type === 'expense' ? 'checked' : ''}>${icon('arrow-up-right', 17)} ${t('Gasto', 'Expense')}</label>
              <label><input type="radio" name="type" value="income" ${type === 'income' ? 'checked' : ''}>${icon('arrow-down-left', 17)} ${t('Ingreso', 'Income')}</label>
            </div>
          </fieldset>
          <label class="field"><span>${t('Cuenta', 'Account')}</span><select name="accountId" required>${app.financeAccountOptions(account?.id)}</select><small>${t('La moneda depende de la cuenta seleccionada.', 'The currency follows the selected account.')}</small></label>
          <label class="field"><span>${t('Moneda', 'Currency')}</span><select name="currency" disabled>${currencyOptions(account?.currency ?? currency)}</select></label>
          ${amountField(t('Monto', 'Amount'), cents)}
          <label class="field"><span>${t('Categoría', 'Category')}</span><select name="category" required>${categoryOptions(type, category, existing?.categoryId)}</select></label>
          <label class="field"><span>${t('Subcategoría (opcional)', 'Subcategory (optional)')}</span><select name="subcategoryId">${subcategoryOptions(existing?.categoryId, existing?.subcategoryId)}</select></label>
          <label class="field"><span>${t('Fecha', 'Date')}</span><input name="date" type="date" value="${esc(date)}" required></label>
          <label class="field"><span>${t('Descripción', 'Description')} <small>${t('(opcional)', '(optional)')}</small></span><input name="memo" type="text" value="${esc(memo || '')}" placeholder="${t('Ej. Supermercado', 'E.g. Supermarket')}" maxlength="100"></label>
          <div class="form-actions lm-form-actions">
            <button class="btn btn-primary" type="submit">${t('Guardar movimiento', 'Save transaction')}</button>
            <button class="btn btn-secondary" type="button" data-action="money-notes-back">${t('Cancelar', 'Cancel')}</button>
          </div>
          ${existing ? `<button class="btn btn-text lm-delete-trigger" type="button" data-action="movement-delete-open">${icon('trash', 18)} ${t('Eliminar movimiento', 'Delete transaction')}</button>` : ''}
        </form>
        ${existing ? `
          <dialog class="lm-delete-dialog" id="lm-delete-movement" aria-labelledby="lm-delete-title">
            <div class="lm-delete-symbol" aria-hidden="true">${icon('trash', 22)}</div>
            <h2 id="lm-delete-title">${t('¿Eliminar movimiento?', 'Delete transaction?')}</h2>
            <p>${esc(memo || category)} · ${esc(app.currency(cents, currency))}</p>
            <div class="form-actions lm-form-actions">
              <button type="button" class="btn btn-danger" data-action="movement-delete-confirm" data-id="${esc(existing.id)}">${t('Eliminar', 'Delete')}</button>
              <button type="button" class="btn btn-secondary" data-action="movement-delete-cancel" autofocus>${t('Cancelar', 'Cancel')}</button>
            </div>
          </dialog>` : ''}`,
    });
  }

  function missingRecord(kind, route) {
    return app.page({
      title: kind,
      back: true,
      body: app.empty('search', t('No se encontró', 'Not found'), t('Es posible que este elemento se haya eliminado.', 'This item may have been deleted.'), `<button class="btn btn-secondary" ${nav(route)}>${t('Volver a la lista', 'Back to list')}</button>`),
    });
  }

  app.register('movement-new', movementForm);
  app.register('movement-edit', movementForm);
  document.addEventListener('change', ({ target }) => {
    if (target.matches?.('[data-money-currency]')) {
      showMoney(target.dataset.month, target.dataset.view, normalizeCurrency(target.value, selectedCurrency()));
      return;
    }
    if (!['movement-save', 'budget-save'].includes(target.form?.dataset.form)) return;
    if (target.name === 'accountId') {
      const account = app.state.accounts.find((item) => item.id === target.value);
      if (account) target.form.elements.currency.value = account.currency;
    }
    if (target.name === 'category') target.form.elements.subcategoryId.innerHTML = subcategoryOptions(target.value);
    if (target.name === 'type') {
      target.form.elements.category.innerHTML = categoryOptions(target.value);
      target.form.elements.subcategoryId.innerHTML = subcategoryOptions('');
    }
  });
  app.action('money-notes-back', () => app.back());
  app.action('movement-delete-open', () => document.getElementById('lm-delete-movement').showModal());
  app.action('movement-delete-cancel', () => document.getElementById('lm-delete-movement').close());
  app.action('movement-delete-confirm', ({ id }) => {
    const index = app.state.movements.findIndex((movement) => movement.id === id);
    if (index === -1) return;
    const removed = app.state.movements[index];
    const month = financialPeriod(removed.date, settings().monthStartsOn).key;
    app.state.movements.splice(index, 1);
    showMoney(month, 'movements', recordCurrency(removed));
    app.save(t('Movimiento eliminado', 'Transaction deleted'));
  });

  app.form('movement-save', (data, form) => {
    const cents = amountCents(data, form);
    if (cents === null) return;
    const existing = app.state.movements.find((movement) => movement.id === form.dataset.id);
    const type = data.get('type');
    if (!['income', 'expense'].includes(type)) return;
    const category = readCategory(data, type, existing);
    if (!category) return app.toast(t('Selecciona una categoría', 'Select a category'));
    const requestedAccount = data.get('accountId');
    let account = app.state.accounts.find((item) => item.id === requestedAccount);
    if (requestedAccount && (!account || (account.archived && account.id !== existing?.accountId))) return app.toast(t('Selecciona una cuenta disponible', 'Select an available account'));
    account ??= app.state.accounts.find((item) => item.id === existing?.accountId) ?? ensureLegacyAccount(app.state, normalizeCurrency(data.get('currency'), existing ? recordCurrency(existing) : selectedCurrency()));
    const currency = account.currency;
    const subcategoryId = String(data.get('subcategoryId') ?? '');
    const subcategory = category.subcategories.find((item) => item.id === subcategoryId && (!item.archived || item.id === existing?.subcategoryId));
    const record = {
      id: form.dataset.id || app.id(),
      type,
      cents,
      currency,
      accountId: account.id,
      categoryId: category.id,
      category: category.id === existing?.categoryId ? existing.category : category.name,
      ...(subcategory && { subcategoryId: subcategory.id, subcategory: subcategory.name }),
      date: data.get('date'),
      memo: data.get('memo').trim(),
    };
    updateRecord(app.state.movements, record);
    showMoney(financialPeriod(record.date, settings().monthStartsOn).key, 'movements', currency);
    app.save(t('Movimiento guardado', 'Transaction saved'));
  });

  function budgetForm({ id, month = currentMonth(), currency: currencyParam } = {}) {
    ensureFinanceState(app.state);
    const existing = app.state.budgets.find((budget) => budget.id === id);
    if (id && !existing) return missingRecord(t('Presupuesto', 'Budget'), 'money');
    const period = existing?.month ?? month;
    const category = existing?.category ?? '';
    const currency = existing ? recordCurrency(existing) : normalizeCurrency(currencyParam, selectedCurrency());
    return app.page({
      title: existing ? t('Editar presupuesto', 'Edit budget') : t('Nuevo presupuesto', 'New budget'),
      subtitle: labelPeriod(period),
      back: true,
      body: `<form class="form-grid lm-form" data-form="budget-save" data-month="${esc(period)}" data-id="${esc(id)}">
        <label class="field"><span>${t('Categoría de gasto', 'Expense category')}</span><select name="category" required>${categoryOptions('expense', category, existing?.categoryId)}</select></label>
        <label class="field"><span>${t('Subcategoría (opcional)', 'Subcategory (optional)')}</span><select name="subcategoryId">${subcategoryOptions(existing?.categoryId, existing?.subcategoryId)}</select></label>
        ${currencyField(currency)}
        ${amountField(t('Límite del período', 'Period limit'), existing?.limit)}
        <div class="form-actions lm-form-actions">
          <button class="btn btn-primary" type="submit">${t('Guardar presupuesto', 'Save budget')}</button>
          <button class="btn btn-secondary" type="button" data-action="money-notes-back">${t('Cancelar', 'Cancel')}</button>
        </div>
        ${existing ? `<button class="btn btn-text lm-delete-trigger" type="button" data-action="budget-delete-open">${icon('trash', 18)} ${t('Eliminar presupuesto', 'Delete budget')}</button>` : ''}
      </form>
      ${existing ? `<dialog class="lm-delete-dialog" id="lm-delete-budget" aria-labelledby="lm-delete-budget-title">
        <div class="lm-delete-symbol" aria-hidden="true">${icon('trash', 22)}</div>
        <h2 id="lm-delete-budget-title">${t('¿Eliminar presupuesto?', 'Delete budget?')}</h2><p>${esc(category)} · ${esc(app.currency(existing.limit, currency))}</p>
        <div class="form-actions lm-form-actions">
          <button type="button" class="btn btn-danger" data-action="budget-delete-confirm" data-id="${esc(id)}">${t('Eliminar', 'Delete')}</button>
          <button type="button" class="btn btn-secondary" data-action="budget-delete-cancel" autofocus>${t('Cancelar', 'Cancel')}</button>
        </div>
      </dialog>` : ''}`,
    });
  }

  app.register('budget-new', budgetForm);
  app.register('budget-edit', budgetForm);
  app.form('budget-save', (data, form) => {
    const limit = amountCents(data, form);
    if (limit === null) return;
    const { id, month } = form.dataset;
    const existing = app.state.budgets.find((budget) => budget.id === id);
    const category = readCategory(data, 'expense', existing);
    if (!category) return app.toast(t('Selecciona una categoría', 'Select a category'));
    const subcategory = category.subcategories.find((item) => item.id === data.get('subcategoryId') && (!item.archived || item.id === existing?.subcategoryId));
    const currency = normalizeCurrency(data.get('currency'), existing ? recordCurrency(existing) : selectedCurrency());
    if (app.state.budgets.some((budget) => budget.id !== id && budget.month === month && (budget.categoryId === category.id || budget.category === category.name) && (budget.subcategoryId || '') === (subcategory?.id || '') && recordCurrency(budget) === currency)) {
      app.toast(t('Esta categoría ya tiene presupuesto en el mes', 'This category already has a budget for the period'));
      form.elements.category.focus();
      return;
    }
    updateRecord(app.state.budgets, { id: id || app.id(), month, category: category.id === existing?.categoryId ? existing.category : category.name, categoryId: category.id, ...(subcategory && { subcategoryId: subcategory.id, subcategory: subcategory.name }), limit, currency });
    showMoney(month, 'budgets', currency);
    app.save(t('Presupuesto guardado', 'Budget saved'));
  });
  app.action('budget-delete-open', () => document.getElementById('lm-delete-budget').showModal());
  app.action('budget-delete-cancel', () => document.getElementById('lm-delete-budget').close());
  app.action('budget-delete-confirm', ({ id }) => {
    const index = app.state.budgets.findIndex((budget) => budget.id === id);
    if (index === -1) return;
    const [removed] = app.state.budgets.splice(index, 1);
    showMoney(removed.month, 'budgets', recordCurrency(removed));
    app.save(t('Presupuesto eliminado', 'Budget deleted'));
  });

  app.financeCategoryLabel = categoryLabel;
  registerFinanceLedger(app, { currencyOptions, amountField, amountCents, updateRecord, missingRecord, categoryLabel });

  function tagButton(tag, variant = '') {
    const isActive = noteTag === normalize(tag);
    return `<button type="button" class="chip lm-note-tag ${variant}${isActive ? ' lm-tag-active' : ''}" data-action="notes-filter" data-tag="${esc(tag)}" aria-pressed="${isActive}">${icon('tag', 13)} ${esc(tag)}</button>`;
  }

  function renderNoteResults() {
    const terms = normalize(noteQuery).split(/\s+/).map((term) => term.replace(/^#+/, '')).filter(Boolean);
    const notes = [...app.state.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).filter((note) => {
      if (noteTag) return note.tags.some((tag) => normalize(tag) === noteTag);
      const searchable = normalize([note.title, note.content, ...note.tags].join(' '));
      return terms.every((term) => searchable.includes(term));
    });
    if (!notes.length) {
      return noteQuery.trim()
        ? app.empty('search', t('No encontramos notas', 'No notes found'), t('Prueba con otra palabra o etiqueta.', 'Try another word or tag.'))
        : app.empty('notebook', t('Tu próxima idea va aquí', 'Your next idea goes here'), t('Crea una nota para guardar lo que quieras recordar.', 'Create a note to save what you want to remember.'));
    }
    return `
      <p class="lm-results-count">${notes.length} ${notes.length === 1 ? t('nota', 'note') : t('notas', 'notes')}</p>
      <div class="lm-notes-list">
        ${notes.map((note) => `
          <article class="card lm-note-card">
            <button type="button" class="lm-note-open" ${nav('note-edit', { id: note.id })}>
              <span class="leading lm-note-symbol">${icon('notebook', 19)}</span>
              <span class="lm-note-copy">
                <span class="row-title">${esc(note.title)}</span>
                <span class="lm-note-excerpt">${esc(note.content || t('Sin contenido', 'No content'))}</span>
              </span>
              <span class="lm-note-chevron">${icon('chevron-right', 16)}</span>
            </button>
            ${note.tags.length ? `<div class="lm-note-card-tags" aria-label="${t('Etiquetas', 'Tags')}">${note.tags.map((tag) => tagButton(tag, 'lm-tag-small')).join('')}</div>` : ''}
          </article>`).join('')}
      </div>`;
  }

  function noteTagList() {
    const tags = new Map();
    for (const note of app.state.notes) {
      for (const tag of note.tags) tags.set(normalize(tag), tag);
    }
    if (!tags.size) return '';
    return [...tags.values()].sort((a, b) => a.localeCompare(b, app.locale ?? 'es')).map((tag) => tagButton(tag)).join('');
  }

  app.register('notes', () => app.page({
    title: t('Notas', 'Notes'),
    body: `
      <div class="lm-note-search" role="search" aria-label="${t('Buscar notas', 'Search notes')}">
        ${icon('search', 20)}
        <input type="search" id="lm-note-search" aria-label="${t('Buscar por texto o etiqueta', 'Search text or tag')}" placeholder="${t('Buscar por texto o etiqueta', 'Search text or tag')}" value="${esc(noteQuery)}" autocomplete="off">
        <button type="button" class="icon-btn lm-clear-search" data-action="notes-clear-search" aria-label="${t('Limpiar búsqueda', 'Clear search')}"${noteQuery ? '' : ' hidden'}>${icon('x', 18)}</button>
      </div>
      <div class="lm-note-filters" id="lm-note-filters" aria-label="${t('Filtrar por etiqueta', 'Filter by tag')}">${noteTagList()}</div>
      <div class="lm-wide-action">${addButton(t('Escribir nota', 'Write note'), 'note-new')}</div>
      <section id="lm-note-results" aria-label="${t('Lista de notas', 'Notes list')}" aria-live="polite">${renderNoteResults()}</section>`,
  }));

  function updateNoteSearch(focusSearch = false) {
    const search = document.getElementById('lm-note-search');
    if (!search) return;
    if (search.value !== noteQuery) search.value = noteQuery;
    search.parentElement.querySelector('.lm-clear-search').hidden = !noteQuery;
    document.getElementById('lm-note-results').innerHTML = renderNoteResults();
    document.getElementById('lm-note-filters').innerHTML = noteTagList();
    if (focusSearch) search.focus();
  }

  document.addEventListener('input', (event) => {
    if (event.target.id !== 'lm-note-search') return;
    noteQuery = event.target.value;
    noteTag = '';
    updateNoteSearch();
  });
  app.action('notes-filter', ({ tag }) => {
    const nextTag = normalize(tag);
    noteQuery = noteTag === nextTag ? '' : tag;
    noteTag = noteQuery ? nextTag : '';
    updateNoteSearch();
    const activeTag = [...document.querySelectorAll('#lm-note-filters [data-tag]')].find((button) => button.dataset.tag === tag);
    activeTag?.focus();
  });
  app.action('notes-clear-search', () => {
    noteQuery = '';
    noteTag = '';
    updateNoteSearch(true);
  });

  function noteForm({ id } = {}) {
    const existing = app.state.notes.find((note) => note.id === id);
    if (id && !existing) return missingRecord(t('Nota', 'Note'), 'notes');
    const { title, content, tags } = existing || { title: '', content: '', tags: [] };
    return app.page({
      title: existing ? t('Editar nota', 'Edit note') : t('Nueva nota', 'New note'),
      back: true,
      body: `
        <form class="form-grid lm-form" data-form="note-save"${existing ? ` data-id="${esc(existing.id)}"` : ''}>
          <label class="field"><span>${t('Título', 'Title')}</span><input name="title" type="text" maxlength="120" placeholder="${t('Título de la nota', 'Note title')}" value="${esc(title)}" required></label>
          <label class="field"><span>${t('Contenido', 'Content')}</span><textarea name="content" rows="8" placeholder="${t('Escribe lo que quieras recordar…', 'Write what you want to remember…')}">${esc(content)}</textarea></label>
          <label class="field"><span>${t('Etiquetas', 'Tags')}</span><input name="tags" type="text" maxlength="180" placeholder="${t('Ej. Ideas, Personal', 'E.g. Ideas, Personal')}" value="${esc(tags.join(', '))}" aria-describedby="lm-tag-hint"><small id="lm-tag-hint">${t('Separa las etiquetas con comas.', 'Separate tags with commas.')}</small></label>
          <div class="form-actions lm-form-actions">
            <button class="btn btn-primary" type="submit">${t('Guardar nota', 'Save note')}</button>
            <button class="btn btn-secondary" type="button" data-action="money-notes-back">${t('Cancelar', 'Cancel')}</button>
          </div>
        </form>`,
    });
  }

  app.register('note-new', noteForm);
  app.register('note-edit', noteForm);
  app.form('note-save', (data, form) => {
    const title = data.get('title').trim();
    if (!title) {
      app.toast(t('Escribe un título para la nota', 'Enter a title for the note'));
      form.elements.title.focus();
      return;
    }
    const latest = app.state.notes.reduce((time, note) => Math.max(time, Date.parse(note.updatedAt) + 1), Date.now());
    const record = {
      id: form.dataset.id || app.id(),
      title,
      content: data.get('content').trim(),
      tags: readTags(data.get('tags')),
      updatedAt: new Date(latest).toISOString(),
    };
    updateRecord(app.state.notes, record);
    noteQuery = '';
    noteTag = '';
    app.go('notes', {}, { replace: true });
    app.save(t('Nota guardada', 'Note saved'));
  });
}
