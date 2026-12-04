export const medicationTypes = Object.freeze([
  { type: 'pill', es: 'Pastilla', en: 'Pill' },
  { type: 'syrup', es: 'Jarabe', en: 'Syrup' },
  { type: 'cream', es: 'Crema', en: 'Cream' },
  { type: 'injection', es: 'Inyección', en: 'Injection' },
  { type: 'drops', es: 'Gotas', en: 'Drops' },
  { type: 'inhaler', es: 'Inhalador', en: 'Inhaler' },
  { type: 'patch', es: 'Parche', en: 'Patch' },
  { type: 'other', es: 'Otro', en: 'Other' },
]);

export function normalizeMedicationType(type) {
  if (type == null || type === '') return 'pill';
  return medicationTypes.some((entry) => entry.type === type) ? type : 'other';
}

const shapes = {
  pill: '<path d="m8.2 4.8-3.4 3.4a6 6 0 0 0 8.5 8.5l3.4-3.4a6 6 0 0 0-8.5-8.5Z"/><path d="m7 7 10 10"/>',
  syrup: '<path d="M9 3h6v4H9zM8 7h8l2 4v9a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-9z"/><path d="M6 12h12M9 15h6M9 18h4"/>',
  cream: '<path d="M7 3h10l-1 13-2 3v2h-4v-2l-2-3z"/><path d="M7 6h10M8 15h8M10 19h4M10 10h4"/>',
  injection: '<path d="m14 3 7 7M17.5 6.5l-3 3M12 6l6 6-8 8H4v-6zM4 20l-2 2M8 10l3 3M11 7l3 3"/>',
  drops: '<path d="M10 2h4v4l2 3v4H8V9l2-3zM8 13h8v8H8z"/><path d="M12 15s-1.5 2-1.5 2.8a1.5 1.5 0 0 0 3 0C13.5 17 12 15 12 15Z"/>',
  inhaler: '<path d="M9 3h7v10h4v8H6V9h3z"/><path d="M9 6h7M9 13h7M9 17h7M6 21v-4"/>',
  patch: '<rect x="3" y="5" width="18" height="14" rx="4"/><rect x="9" y="8" width="6" height="8" rx="1"/><path d="M6 9v.01M6 12v.01M6 15v.01M18 9v.01M18 12v.01M18 15v.01"/>',
  other: '<rect x="4" y="4" width="16" height="17" rx="3"/><path d="M9 2h6v4H9zM12 10v6M9 13h6"/>',
};

export function medicationIcon(type, size = 20) {
  const dimension = Number.isFinite(Number(size)) ? Math.max(12, Math.min(96, Number(size))) : 20;
  return `<svg class="medication-type-icon" width="${dimension}" height="${dimension}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[normalizeMedicationType(type)]}</svg>`;
}

export function medicationPresentation(type, language = 'es') {
  const canonical = normalizeMedicationType(type);
  const english = String(language).startsWith('en');
  const label = medicationTypes.find((entry) => entry.type === canonical)[english ? 'en' : 'es'];
  const application = ['cream', 'injection', 'drops', 'patch'].includes(canonical);
  const inhalation = canonical === 'inhaler';
  const neutral = canonical === 'other';
  const occurrence = english ? (application ? 'Application' : inhalation ? 'Inhalation' : neutral ? 'Record' : 'Dose') : (application ? 'Aplicación' : inhalation ? 'Inhalación' : neutral ? 'Registro' : 'Toma');
  return { type: canonical, label, occurrence,
    confirmLabel: english ? `Confirm ${occurrence.toLowerCase()}` : `Confirmar ${occurrence.toLowerCase()}`,
    confirmedLabel: english ? `${occurrence} confirmed` : `${occurrence} ${neutral ? 'confirmado' : 'confirmada'}`,
    takenLabel: english ? (application ? 'Applied' : inhalation ? 'Confirmed' : neutral ? 'Recorded' : 'Taken') : (application ? 'Aplicada' : inhalation ? 'Confirmada' : neutral ? 'Registrado' : 'Tomada'),
    pendingLabel: english ? 'Pending' : 'Pendiente',
    omittedLabel: english ? 'Skipped' : (neutral ? 'Omitido' : 'Omitida'),
  };
}
