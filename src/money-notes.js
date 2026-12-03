const categories = {
  expense: ['Alimentación', 'Transporte', 'Salud', 'Casa', 'Compras', 'Ocio', 'Otros gastos'],
  income: ['Sueldo', 'Trabajo independiente', 'Reembolso', 'Otros ingresos'],
};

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

export function getMoneyTotals(movements, day) {
  let income = 0;
  let expenses = 0;
  const month = day.slice(0, 7);
  for (const movement of movements) {
    if (movement.date.slice(0, 7) !== month) continue;
    if (movement.type === 'income') income += movement.cents;
    else expenses += movement.cents;
  }
  return { income, expenses, balance: income - expenses };
}

export function getBudgetSummaries(budgets, movements, month) {
  const spending = new Map();
  for (const movement of movements) {
    if (movement.type !== 'expense' || !movement.date.startsWith(month + '-')) continue;
    spending.set(movement.category, (spending.get(movement.category) ?? 0) + movement.cents);
  }
  return budgets.filter((budget) => budget.month === month).map((budget) => {
    const spent = spending.get(budget.category) ?? 0;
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
  const currentMonth = () => app.today.slice(0, 7);
  let noteQuery = '';
  let noteTag = '';

  app.state.budgets ??= [];
  app.moneyTotals = () => getMoneyTotals(app.state.movements, app.today);

  const addButton = (label, route, params) => `
    <button type="button" class="btn btn-primary" ${nav(route, params)}>
      ${icon('plus', 18)}<span>${label}</span>
    </button>`;

  const updateRecord = (records, record) => {
    const index = records.findIndex(({ id }) => id === record.id);
    if (index === -1) records.unshift(record);
    else records[index] = record;
  };

  function moneyParams(month, view) {
    return { ...(month !== currentMonth() && { month }), ...(view === 'budgets' && { view }) };
  }

  function showMoney(month, view) {
    app.go('money', moneyParams(month, view), { replace: true });
  }

  function budgetCard({ id, category, limit, spent, available }) {
    return `<button type="button" class="card lm-budget-card" ${nav('budget-edit', { id })}>
      <span class="lm-budget-heading"><span class="leading mint">${icon('target', 19)}</span>
        <span class="row-copy"><strong class="row-title">${esc(category)}</strong><span class="row-meta">Límite ${esc(app.currency(limit))}</span></span>
        <span class="lm-movement-chevron">${icon('chevron-right', 16)}</span>
      </span>
      <progress class="lm-budget-meter${available < 0 ? ' over-limit' : ''}" max="${limit}" value="${Math.min(spent, limit)}" aria-label="${esc('Presupuesto usado de ' + category)}"></progress>
      <span class="lm-budget-amounts"><span>Gastado <strong>${esc(app.currency(spent))}</strong></span>
        <span class="${available < 0 ? 'negative' : 'positive'}">${available < 0 ? 'Excedido' : 'Disponible'} <strong>${esc(app.currency(Math.abs(available)))}</strong></span></span>
    </button>`;
  }

  app.register('money', ({ month = currentMonth(), view = 'movements' } = {}) => {
    const { income, expenses, balance } = getMoneyTotals(app.state.movements, month);
    const label = app.date(`${month}-01`, 'month');
    const budgetView = view === 'budgets';
    const movements = app.state.movements.filter((record) => record.date.startsWith(month + '-'))
      .sort((a, b) => b.date.localeCompare(a.date));
    const movementRows = movements.map((movement) => {
      const isIncome = movement.type === 'income';
      const metadata = [movement.memo && movement.category, app.date(movement.date)].filter(Boolean).join(' · ');
      return `
        <button type="button" class="list-row lm-movement-row" ${nav('movement-edit', { id: movement.id, month })}>
          <span class="leading ${isIncome ? 'lm-money-income' : 'lm-money-expense'}">${icon(isIncome ? 'arrow-down-left' : 'arrow-up-right', 19)}</span>
          <span class="row-copy"><span class="row-title">${esc(movement.memo || movement.category)}</span><span class="row-meta">${esc(metadata)}</span></span>
          <span class="lm-movement-amount ${isIncome ? 'positive' : ''}">${isIncome ? '+' : '−'}${esc(app.currency(movement.cents))}</span>
          <span class="lm-movement-chevron">${icon('chevron-right', 16)}</span>
        </button>`;
    }).join('');
    const budgets = budgetView ? getBudgetSummaries(app.state.budgets, app.state.movements, month) : [];

    return app.page({
      title: 'Dinero',
      body: `
        <div class="lm-money-views segment" aria-label="Vistas de Dinero">
          <button type="button" data-action="money-view" data-month="${esc(month)}" data-view="movements" aria-pressed="${!budgetView}">Resumen</button>
          <button type="button" data-action="money-view" data-month="${esc(month)}" data-view="budgets" aria-pressed="${budgetView}">Presupuestos</button>
        </div>
        <div class="card lm-money-month-picker">
          <button class="icon-btn" type="button" data-action="money-month" data-month="${esc(month)}" data-view="${view}" data-step="-1" aria-label="Mes anterior">${icon('chevron-left', 19)}</button>
          <strong>${esc(label)}</strong>
          <button class="icon-btn" type="button" data-action="money-month" data-month="${esc(month)}" data-view="${view}" data-step="1" aria-label="Mes siguiente">${icon('chevron-right', 19)}</button>
        </div>
        ${budgetView ? `<section class="lm-budget-section" aria-label="Presupuestos">
          ${app.heading('Por categoría')}
          ${budgets.length ? budgets.map(budgetCard).join('') : app.empty('target', 'Sin presupuestos este mes', 'Define un límite para una categoría de gastos.')}
          <div class="lm-wide-action">${addButton('Nuevo presupuesto', 'budget-new', { month })}</div>
        </section>` : `<section class="card lm-money-summary" aria-label="Resumen de ${esc(label)}">
          <div class="lm-money-balance-head">
            <div><div class="lm-money-label">Balance del mes</div><div class="lm-money-balance">${esc(app.currency(balance))}</div></div>
            <span class="lm-money-wallet" aria-hidden="true">${icon('wallet', 23)}</span>
          </div>
          <div class="lm-money-split">
            <div><div class="lm-money-stat-label">${icon('arrow-down-left', 16)} Ingresos</div><div class="lm-money-stat-value">${esc(app.currency(income))}</div></div>
            <div><div class="lm-money-stat-label">${icon('arrow-up-right', 16)} Gastos</div><div class="lm-money-stat-value">${esc(app.currency(expenses))}</div></div>
          </div>
        </section>
        <div class="lm-wide-action">${addButton('Registrar movimiento', 'movement-new', { month })}</div>
        <section aria-label="Movimientos">
          ${app.heading('Movimientos')}
          ${movementRows ? `<div class="list-card lm-movements">${movementRows}</div>` : app.empty('receipt', 'Todavía no hay movimientos', 'Registra un ingreso o un gasto para comenzar.')}
        </section>`}`,
    });
  });

  app.action('money-view', ({ month, view }) => showMoney(month, view));
  app.action('money-month', ({ month, step, view }) => showMoney(shiftMonth(month, Number(step)), view));

  function categoryOptions(type, category = '') {
    const labels = categories[type].includes(category) || !category ? categories[type] : [category, ...categories[type]];
    return `
      <option value="" disabled${!category ? ' selected' : ''}>Selecciona una categoría</option>
      ${labels.map((label) => `<option${category === label ? ' selected' : ''}>${esc(label)}</option>`).join('')}`;
  }

  function amountField(label, cents = 0) {
    return `<label class="field lm-money-input"><span>${label}</span><input name="amount" type="text" inputmode="decimal" pattern="([0-9]{1,9}([.,][0-9]{1,2})?|[.,][0-9]{1,2})" title="Usa hasta dos decimales, separados por punto o coma." placeholder="0.00" value="${cents ? (cents / 100).toFixed(2) : ''}" required></label>`;
  }

  function amountCents(data, form) {
    const cents = Math.round(Number(data.get('amount').replace(',', '.')) * 100);
    if (Number.isSafeInteger(cents) && cents > 0) return cents;
    app.toast('Ingresa un monto mayor a cero');
    form.elements.amount.focus();
    return null;
  }

  function movementForm({ id, month = currentMonth() } = {}) {
    const existing = app.state.movements.find((movement) => movement.id === id);
    if (id && !existing) return missingRecord('Movimiento', 'money');
    const defaultDate = month === currentMonth() ? app.today : `${month}-01`;
    const { type, cents, category, date, memo } = existing || { type: 'expense', cents: 0, category: '', date: defaultDate, memo: '' };
    return app.page({
      title: existing ? 'Editar movimiento' : 'Nuevo movimiento',
      back: true,
      body: `
        <form class="form-grid lm-form" data-form="movement-save"${existing ? ` data-id="${esc(existing.id)}"` : ''}>
          <fieldset class="lm-type-field">
            <legend>Tipo de movimiento</legend>
            <div class="segment lm-money-type">
              <label><input type="radio" name="type" value="expense" ${type === 'expense' ? 'checked' : ''}>${icon('arrow-up-right', 17)} Gasto</label>
              <label><input type="radio" name="type" value="income" ${type === 'income' ? 'checked' : ''}>${icon('arrow-down-left', 17)} Ingreso</label>
            </div>
          </fieldset>
          ${amountField('Monto (USD)', cents)}
          <label class="field"><span>Categoría</span><select name="category" required>${categoryOptions(type, category)}</select></label>
          <label class="field"><span>Fecha</span><input name="date" type="date" value="${esc(date)}" required></label>
          <label class="field"><span>Descripción <small>(opcional)</small></span><input name="memo" type="text" value="${esc(memo || '')}" placeholder="Ej. Supermercado" maxlength="100"></label>
          <div class="form-actions lm-form-actions">
            <button class="btn btn-primary" type="submit">Guardar movimiento</button>
            <button class="btn btn-secondary" type="button" data-action="money-notes-back">Cancelar</button>
          </div>
          ${existing ? `<button class="btn btn-text lm-delete-trigger" type="button" data-action="movement-delete-open">${icon('trash', 18)} Eliminar movimiento</button>` : ''}
        </form>
        ${existing ? `
          <dialog class="lm-delete-dialog" id="lm-delete-movement" aria-labelledby="lm-delete-title">
            <div class="lm-delete-symbol" aria-hidden="true">${icon('trash', 22)}</div>
            <h2 id="lm-delete-title">¿Eliminar movimiento?</h2>
            <p>${esc(memo || category)} · ${esc(app.currency(cents))}</p>
            <div class="form-actions lm-form-actions">
              <button type="button" class="btn btn-danger" data-action="movement-delete-confirm" data-id="${esc(existing.id)}">Eliminar</button>
              <button type="button" class="btn btn-secondary" data-action="movement-delete-cancel" autofocus>Cancelar</button>
            </div>
          </dialog>` : ''}`,
    });
  }

  function missingRecord(kind, route) {
    return app.page({
      title: kind,
      back: true,
      body: app.empty('search', 'No se encontró', 'Es posible que este elemento se haya eliminado.', `<button class="btn btn-secondary" ${nav(route)}>Volver a la lista</button>`),
    });
  }

  app.register('movement-new', movementForm);
  app.register('movement-edit', movementForm);
  document.addEventListener('change', ({ target }) => {
    if (target.name !== 'type' || target.form?.dataset.form !== 'movement-save') return;
    target.form.elements.category.innerHTML = categoryOptions(target.value);
  });
  app.action('money-notes-back', () => app.back());
  app.action('movement-delete-open', () => document.getElementById('lm-delete-movement').showModal());
  app.action('movement-delete-cancel', () => document.getElementById('lm-delete-movement').close());
  app.action('movement-delete-confirm', ({ id }) => {
    const index = app.state.movements.findIndex((movement) => movement.id === id);
    if (index === -1) return;
    const month = app.state.movements[index].date.slice(0, 7);
    app.state.movements.splice(index, 1);
    showMoney(month, 'movements');
    app.save('Movimiento eliminado');
  });

  app.form('movement-save', (data, form) => {
    const cents = amountCents(data, form);
    if (cents === null) return;
    const record = {
      id: form.dataset.id || app.id(),
      type: data.get('type'),
      cents,
      category: data.get('category'),
      date: data.get('date'),
      memo: data.get('memo').trim(),
    };
    updateRecord(app.state.movements, record);
    showMoney(record.date.slice(0, 7), 'movements');
    app.save('Movimiento guardado');
  });

  function budgetForm({ id, month = currentMonth() } = {}) {
    const existing = app.state.budgets.find((budget) => budget.id === id);
    if (id && !existing) return missingRecord('Presupuesto', 'money');
    const period = existing?.month ?? month;
    const category = existing?.category ?? '';
    return app.page({
      title: existing ? 'Editar presupuesto' : 'Nuevo presupuesto',
      subtitle: app.date(`${period}-01`, 'month'),
      back: true,
      body: `<form class="form-grid lm-form" data-form="budget-save" data-month="${esc(period)}" data-id="${esc(id)}">
        <label class="field"><span>Categoría de gasto</span><select name="category" required>${categoryOptions('expense', category)}</select></label>
        ${amountField('Límite mensual (USD)', existing?.limit)}
        <div class="form-actions lm-form-actions">
          <button class="btn btn-primary" type="submit">Guardar presupuesto</button>
          <button class="btn btn-secondary" type="button" data-action="money-notes-back">Cancelar</button>
        </div>
        ${existing ? `<button class="btn btn-text lm-delete-trigger" type="button" data-action="budget-delete-open">${icon('trash', 18)} Eliminar presupuesto</button>` : ''}
      </form>
      ${existing ? `<dialog class="lm-delete-dialog" id="lm-delete-budget" aria-labelledby="lm-delete-budget-title">
        <div class="lm-delete-symbol" aria-hidden="true">${icon('trash', 22)}</div>
        <h2 id="lm-delete-budget-title">¿Eliminar presupuesto?</h2><p>${esc(category)} · ${esc(app.currency(existing.limit))}</p>
        <div class="form-actions lm-form-actions">
          <button type="button" class="btn btn-danger" data-action="budget-delete-confirm" data-id="${esc(id)}">Eliminar</button>
          <button type="button" class="btn btn-secondary" data-action="budget-delete-cancel" autofocus>Cancelar</button>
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
    const category = data.get('category');
    if (app.state.budgets.some((budget) => budget.id !== id && budget.month === month && budget.category === category)) {
      app.toast('Esta categoría ya tiene presupuesto en el mes');
      form.elements.category.focus();
      return;
    }
    updateRecord(app.state.budgets, { id: id || app.id(), month, category, limit });
    showMoney(month, 'budgets');
    app.save('Presupuesto guardado');
  });
  app.action('budget-delete-open', () => document.getElementById('lm-delete-budget').showModal());
  app.action('budget-delete-cancel', () => document.getElementById('lm-delete-budget').close());
  app.action('budget-delete-confirm', ({ id }) => {
    const index = app.state.budgets.findIndex((budget) => budget.id === id);
    if (index === -1) return;
    const [removed] = app.state.budgets.splice(index, 1);
    showMoney(removed.month, 'budgets');
    app.save('Presupuesto eliminado');
  });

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
        ? app.empty('search', 'No encontramos notas', 'Prueba con otra palabra o etiqueta.')
        : app.empty('notebook', 'Tu próxima idea va aquí', 'Crea una nota para guardar lo que quieras recordar.');
    }
    return `
      <p class="lm-results-count">${notes.length} ${notes.length === 1 ? 'nota' : 'notas'}</p>
      <div class="lm-notes-list">
        ${notes.map((note) => `
          <article class="card lm-note-card">
            <button type="button" class="lm-note-open" ${nav('note-edit', { id: note.id })}>
              <span class="leading lm-note-symbol">${icon('notebook', 19)}</span>
              <span class="lm-note-copy">
                <span class="row-title">${esc(note.title)}</span>
                <span class="lm-note-excerpt">${esc(note.content || 'Sin contenido')}</span>
              </span>
              <span class="lm-note-chevron">${icon('chevron-right', 16)}</span>
            </button>
            ${note.tags.length ? `<div class="lm-note-card-tags" aria-label="Etiquetas">${note.tags.map((tag) => tagButton(tag, 'lm-tag-small')).join('')}</div>` : ''}
          </article>`).join('')}
      </div>`;
  }

  function noteTagList() {
    const tags = new Map();
    for (const note of app.state.notes) {
      for (const tag of note.tags) tags.set(normalize(tag), tag);
    }
    if (!tags.size) return '';
    return [...tags.values()].sort((a, b) => a.localeCompare(b, 'es')).map((tag) => tagButton(tag)).join('');
  }

  app.register('notes', () => app.page({
    title: 'Notas',
    body: `
      <div class="lm-note-search" role="search" aria-label="Buscar notas">
        ${icon('search', 20)}
        <input type="search" id="lm-note-search" aria-label="Buscar por texto o etiqueta" placeholder="Buscar por texto o etiqueta" value="${esc(noteQuery)}" autocomplete="off">
        <button type="button" class="icon-btn lm-clear-search" data-action="notes-clear-search" aria-label="Limpiar búsqueda"${noteQuery ? '' : ' hidden'}>${icon('x', 18)}</button>
      </div>
      <div class="lm-note-filters" id="lm-note-filters" aria-label="Filtrar por etiqueta">${noteTagList()}</div>
      <div class="lm-wide-action">${addButton('Escribir nota', 'note-new')}</div>
      <section id="lm-note-results" aria-label="Lista de notas" aria-live="polite">${renderNoteResults()}</section>`,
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
    if (id && !existing) return missingRecord('Nota', 'notes');
    const { title, content, tags } = existing || { title: '', content: '', tags: [] };
    return app.page({
      title: existing ? 'Editar nota' : 'Nueva nota',
      back: true,
      body: `
        <form class="form-grid lm-form" data-form="note-save"${existing ? ` data-id="${esc(existing.id)}"` : ''}>
          <label class="field"><span>Título</span><input name="title" type="text" maxlength="120" placeholder="Título de la nota" value="${esc(title)}" required></label>
          <label class="field"><span>Contenido</span><textarea name="content" rows="8" placeholder="Escribe lo que quieras recordar…">${esc(content)}</textarea></label>
          <label class="field"><span>Etiquetas</span><input name="tags" type="text" maxlength="180" placeholder="Ej. Ideas, Personal" value="${esc(tags.join(', '))}" aria-describedby="lm-tag-hint"><small id="lm-tag-hint">Separa las etiquetas con comas.</small></label>
          <div class="form-actions lm-form-actions">
            <button class="btn btn-primary" type="submit">Guardar nota</button>
            <button class="btn btn-secondary" type="button" data-action="money-notes-back">Cancelar</button>
          </div>
        </form>`,
    });
  }

  app.register('note-new', noteForm);
  app.register('note-edit', noteForm);
  app.form('note-save', (data, form) => {
    const title = data.get('title').trim();
    if (!title) {
      app.toast('Escribe un título para la nota');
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
    app.save('Nota guardada');
  });
}
