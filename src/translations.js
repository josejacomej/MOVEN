const english = {
  Hoy: 'Today', Módulos: 'Modules', Notas: 'Notes', Dinero: 'Money', Gym: 'Gym', Nutrición: 'Nutrition', Hábitos: 'Habits',
  Recordatorios: 'Reminders', Medicación: 'Medication', Calendario: 'Calendar', 'Vida Fit': 'Fit Life', Configuración: 'Settings',
  'Balance y presupuestos': 'Balance and budgets', 'Rutinas y sesiones': 'Routines and sessions', 'Diario y recetas': 'Diary and recipes',
  'Seguimiento diario': 'Daily tracking', 'Ideas y apuntes': 'Ideas and notes', 'Pendientes y alertas': 'Tasks and alerts',
  'Horarios e historial': 'Schedules and history', 'Fechas y eventos': 'Dates and events', 'Sugerencias según tu actividad': 'Based on your activity',
  'Apariencia, datos y avisos': 'Appearance, data and alerts', 'Registrar movimiento': 'Add transaction', 'Iniciar sesión de gym': 'Start workout',
  'Registrar comida': 'Log meal', 'Crear recordatorio': 'Create reminder', 'Agregar evento': 'Add event', 'Agregar medicación': 'Add medication',
  'Escribir nota': 'Write note', Añadir: 'Add', Cerrar: 'Close', 'Cambios guardados': 'Changes saved',
  'Navegación principal': 'Main navigation', 'Saltar al contenido': 'Skip to content', 'Abrir calendario': 'Open calendar',
};

export function translateUI(language, es, en) {
  return language === 'en' ? en ?? english[es] ?? es : es;
}
