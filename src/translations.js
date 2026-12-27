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

// Keep the original Spanish keys so English lookup and user-entered content stay intact.
const quiteno = {
  'Cambios guardados':'De una, tus cambios quedaron guardados',
  'Movimiento guardado':'De una, movimiento guardado',
  'Nota guardada':'De una, tu nota quedó guardada',
  'Presupuesto guardado':'Listo, presupuesto guardado',
  'Comida registrada':'De una, comida registrada',
  'Avance guardado':'De una, avance guardado',
  'Objetivo alcanzado. ¡Buen avance!':'¡De una, alcanzaste tu objetivo!',
  'Sesión guardada en el historial':'De una, tu sesión quedó en el historial',
  'Configuración guardada':'Listo, MOVEN quedó a tu gusto',
  'Horario guardado':'Listo, horario guardado',
  'Evento guardado':'De una, fecha guardada',
  'Encuentra tus registros y planifica tu día.':'Todo a mano, ñaño. Elige por dónde seguimos.',
  'Haz que MOVEN se adapte a tu día.':'Pon MOVEN a tu gusto, de una.',
  'Ordena los bloques y elige cuáles mostrar.':'Primero lo que más usas. Ordena y muestra los bloques a tu gusto.',
  'Horarios y seguimiento de medicación.':'Tus horarios y registros, a mano. Confirma lo que ocurrió.',
  'Fechas importantes, rutinas y recordatorios.':'Que no se te pase: tus fechas, rutinas y pendientes, aquí.',
  'Ideas para continuar con tus registros y revisar tu progreso.':'Mira cómo vas y elige por dónde seguir, a tu ritmo.',
  'Sin comidas registradas.':'¿Ya comiste? Cuando puedas, anótalo aquí.',
  'Sin comidas planificadas.':'Todavía no hay comidas en el plan. Añade la que tienes en mente.',
  'Crea tu primera rutina para empezar.':'Arma tu rutina o empieza con una plantilla, de una.',
  'Crea tu primer hábito diario.':'Empieza con algo que sí te sirva en el día a día.',
  'Agrega una fecha y una hora para tu próximo pendiente.':'Ponle fecha y hora para tenerlo presente.',
  'Guarda una copia completa o recupera tus registros.':'Cuida tus datos: guarda una copia o recupera tus registros.',
  'Exporta todo y restaura tus registros desde una copia.':'Llévate tus datos o recupéralos desde una copia. Tú los controlas.',
  'Conoce MOVEN':'Date una vuelta por MOVEN',
  'Tu día, en un vistazo':'Tu día a mano, ñaño',
  'Captura antes de que se te olvide':'Anótalo de una, antes de que se te pase',
  'El progreso también va de a poco':'De a poquito también se avanza',
  'Dale un lugar a tu dinero':'Pon tus cuentas en orden, de una',
  'Guarda la idea, encuéntrala luego':'Guarda esa idea; luego la encontramos',
  'Hazla tuya y cuida tus datos':'Ponla a tu gusto y cuida tus datos',
};
export function translateUI(language, es, en) {
  return language === 'en' ? en ?? english[es] ?? es : quiteno[es] ?? es;
}
