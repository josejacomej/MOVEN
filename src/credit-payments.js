import { accountBalance } from './finance-ledger.js';
import { validReminderDate } from './reminder-validation.js';

/** Derived dates only: current debt is not the statement balance or minimum payment. */
export function creditPayments(state, { from, to } = {}) {
  if (!validReminderDate(from) || !validReminderDate(to) || from > to) return [];
  const payments = [];
  for (const account of state.accounts ?? []) {
    if (account.type !== 'credit' || account.archived || account.deleted || account.cancelled || account.canceled || account.completed
      || !Number.isInteger(account.paymentDay) || account.paymentDay < 1 || account.paymentDay > 31 || accountBalance(state, account.id) >= 0) continue;
    const month = new Date(`${from.slice(0, 7)}-01T12:00:00Z`);
    while (month.toISOString().slice(0, 7) <= to.slice(0, 7)) {
      const last = new Date(month); last.setUTCMonth(last.getUTCMonth() + 1, 0);
      const date = `${month.toISOString().slice(0, 7)}-${String(Math.min(account.paymentDay, last.getUTCDate())).padStart(2, '0')}`;
      if (date >= from && date <= to) payments.push({
        id: `credit-payment|${account.id}|${date}`, accountId: account.id, date, name: account.name, currency: account.currency,
        signature: JSON.stringify([account.name, account.paymentDay]),
      });
      if (month.toISOString().slice(0, 7) === to.slice(0, 7)) break;
      month.setUTCMonth(month.getUTCMonth() + 1);
    }
  }
  return payments.sort((a, b) => a.date.localeCompare(b.date) || a.accountId.localeCompare(b.accountId));
}
