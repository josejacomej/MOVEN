package ec.moven.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/** Native RemoteViews. All record actions open MOVEN for confirmation; this widget never writes personal data. */
public class MovenTodayWidget extends AppWidgetProvider {
    private static final String REFRESH = "ec.moven.app.REFRESH_WIDGET";
    private static final int MIDNIGHT_REQUEST = 702;

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) update(context, manager, id);
        scheduleMidnight(context);
    }

    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        update(context, manager, id);
    }

    @Override public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (REFRESH.equals(action) || Intent.ACTION_DATE_CHANGED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action) || Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) || Intent.ACTION_CONFIGURATION_CHANGED.equals(action)) refreshAll(context);
    }

    @Override public void onDisabled(Context context) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager != null) manager.cancel(midnightIntent(context));
    }

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, MovenTodayWidget.class));
        for (int id : ids) update(context, manager, id);
        if (ids.length > 0) scheduleMidnight(context);
    }

    private static JSONObject state(Context context) {
        // @capacitor/preferences uses CapacitorStorage unless configure({group}) overrides it.
        String saved = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("moven-personal-v1", null);
        try {
            JSONObject envelope = new JSONObject(saved == null ? "{}" : saved);
            return envelope.optInt("version") == 1 && envelope.optJSONObject("state") != null ? envelope.getJSONObject("state") : new JSONObject();
        } catch (Exception ignored) { return new JSONObject(); }
    }

    private static JSONArray list(JSONObject object, String key) {
        JSONArray value = object.optJSONArray(key);
        return value == null ? new JSONArray() : value;
    }

    private static JSONObject object(JSONObject object, String key) {
        JSONObject value = object.optJSONObject(key);
        return value == null ? new JSONObject() : value;
    }

    private static void update(Context context, AppWidgetManager manager, int id) {
        JSONObject data = state(context);
        JSONObject settings = object(data, "settings");
        JSONObject sections = object(settings, "widget");
        boolean en = "en".equals(settings.optString("language", "es"));
        Locale locale = en ? Locale.US : Locale.forLanguageTag("es-EC");
        // Read the clock every update, including midnight, time-zone changes, boot and launcher resize.
        LocalDate today = LocalDate.now();
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_moven_today);
        views.setTextViewText(R.id.widget_title, en ? "MOVEN Today" : "MOVEN Hoy");
        views.setTextViewText(R.id.widget_date, today.format(DateTimeFormatter.ofPattern("EEE d MMM", locale)));
        views.setTextViewText(R.id.widget_add, en ? "+ Record" : "+ Registrar");
        views.setTextViewText(R.id.widget_gym_shortcut, "Gym");
        views.setTextViewText(R.id.widget_food_shortcut, en ? "Food" : "Comida");
        views.setContentDescription(R.id.widget_refresh, en ? "Refresh widget" : "Actualizar widget");
        views.setContentDescription(R.id.widget_habits_section, en ? "Open habits to log progress" : "Abrir hábitos para añadir avance");
        views.setContentDescription(R.id.widget_medication_section, en ? "Open medication to confirm a dose" : "Abrir medicación para confirmar una toma");
        views.setTextViewText(R.id.widget_balance_label, en ? "Available money · open accounts" : "Dinero disponible · ver cuentas");
        views.setTextViewText(R.id.widget_habits_label, en ? "Habits · log progress" : "Hábitos · añadir avance");
        views.setTextViewText(R.id.widget_reminder_label, en ? "Reminders · review" : "Recordatorios · revisar");
        views.setTextViewText(R.id.widget_medication_label, en ? "Medication · view and confirm" : "Medicación · ver y confirmar");
        views.setTextViewText(R.id.widget_activity_label, en ? "Activity" : "Actividad");
        views.setViewVisibility(R.id.widget_balance_section, sections.optBoolean("showBalance", true) ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_habits_section, sections.optBoolean("showHabits", true) ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_reminder_section, sections.optBoolean("showReminder", true) ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_medication_section, sections.optBoolean("showMedication", true) ? View.VISIBLE : View.GONE);
        int height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 400);
        boolean compact = height < 400;
        // Existing v3 widgets may still occupy 250dp until the user resizes them.
        views.setViewVisibility(R.id.widget_position, height < 360 ? View.GONE : View.VISIBLE);
        if (height < 320) views.setViewVisibility(R.id.widget_reminder_section, View.GONE);
        views.setViewVisibility(R.id.widget_activity_section, sections.optBoolean("showActivity", true) && !compact ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_encouragement, compact ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_balance, balance(data, settings, locale));
        views.setTextViewText(R.id.widget_position, financialPosition(data, settings, locale, en));
        HabitSummary habits = habits(data, today, en, locale);
        views.setTextViewText(R.id.widget_habits, habits.text);
        if (height < 320) {
            views.setInt(R.id.widget_habits, "setMaxLines", 1);
            views.setTextViewText(R.id.widget_habits, habits.text.replace('\n', ' '));
        }
        views.setContentDescription(R.id.widget_habit_progress, Math.round(habits.percent) + "% " + (en ? "daily habit progress" : "de avance diario en hábitos"));
        views.setTextViewText(R.id.widget_encouragement, habits.percent >= 100 ? (en ? "Today's habits complete. Well done!" : "Hábitos de hoy completos. ¡Bien hecho!") : habits.percent >= 50 ? (en ? "You're more than halfway there" : "Ya has recorrido la mitad del camino") : habits.percent > 0 ? (en ? "Every step counts. Keep moving." : "Cada avance cuenta. Sigue en movimiento.") : (en ? "A small step to start your day" : "Un pequeño paso para empezar tu día"));
        views.setTextViewText(R.id.widget_reminder, reminder(data, en, locale));
        MedicationSummary medication = medication(data, today, en);
        views.setTextViewText(R.id.widget_medication, medication.text);
        if (height < 320) {
            views.setInt(R.id.widget_medication, "setMaxLines", 1);
            views.setTextViewText(R.id.widget_medication, medication.text.replace('\n', ' '));
        }
        views.setViewVisibility(R.id.widget_medication_icon, medication.present ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.widget_activity, activity(data, today, en, locale));
        views.setOnClickPendingIntent(R.id.widget_root, open(context, "today", 710));
        views.setOnClickPendingIntent(R.id.widget_balance_section, open(context, "money", 711));
        views.setOnClickPendingIntent(R.id.widget_habits_section, open(context, "habits", 712));
        views.setOnClickPendingIntent(R.id.widget_reminder_section, open(context, "reminders", 713));
        views.setOnClickPendingIntent(R.id.widget_add, open(context, "capture", 714));
        views.setOnClickPendingIntent(R.id.widget_medication_section, open(context, "medication", 716));
        views.setOnClickPendingIntent(R.id.widget_activity_section, open(context, "gym", 717));
        views.setOnClickPendingIntent(R.id.widget_gym_shortcut, open(context, "gym", 718));
        views.setOnClickPendingIntent(R.id.widget_food_shortcut, open(context, "nutrition", 719));
        views.setOnClickPendingIntent(R.id.widget_refresh, PendingIntent.getBroadcast(context, 720, new Intent(context, MovenTodayWidget.class).setAction(REFRESH), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        MovenWidgetTheme.applyToday(context, views, settings, habits.percent, medication.icon);
        manager.updateAppWidget(id, views);
    }

    private static double integer(JSONObject row, String key) {
        Object value = row.opt(key);
        if (!(value instanceof Number)) return 0;
        double amount = ((Number) value).doubleValue();
        return Double.isFinite(amount) && Math.rint(amount) == amount && Math.abs(amount) <= 9007199254740991d ? amount : 0;
    }

    private static String currency(String value) {
        return "USD".equals(value) || "EUR".equals(value) || "COP".equals(value) || "MXN".equals(value)
                || "PEN".equals(value) || "ARS".equals(value) || "GBP".equals(value) ? value : "USD";
    }

    /** Matches finance-ledger accountBalance, including archived accounts and all dates. */
    private static double accountBalance(JSONObject data, JSONObject account) {
        String id = account.optString("id");
        double amount = integer(account, "openingBalanceCents");
        JSONArray movements = list(data, "movements");
        for (int i = 0; i < movements.length(); i++) {
            JSONObject row = movements.optJSONObject(i);
            if (row == null || !id.equals(row.optString("accountId"))) continue;
            if ("income".equals(row.optString("type"))) amount += integer(row, "cents");
            if ("expense".equals(row.optString("type"))) amount -= integer(row, "cents");
        }
        JSONArray adjustments = list(data, "balanceAdjustments");
        for (int i = 0; i < adjustments.length(); i++) {
            JSONObject row = adjustments.optJSONObject(i);
            if (row != null && id.equals(row.optString("accountId"))) amount += integer(row, "deltaCents");
        }
        JSONArray transfers = list(data, "moneyTransfers");
        for (int i = 0; i < transfers.length(); i++) {
            JSONObject row = transfers.optJSONObject(i);
            if (row == null) continue;
            if (id.equals(row.optString("fromAccountId"))) amount -= integer(row, "fromCents");
            if (id.equals(row.optString("toAccountId"))) amount += integer(row, "toCents");
        }
        return amount;
    }

    private static String balance(JSONObject data, JSONObject settings, Locale locale) {
        Map<String, Double> totals = new TreeMap<>();
        JSONArray accounts = list(data, "accounts");
        for (int i = 0; i < accounts.length(); i++) {
            JSONObject account = accounts.optJSONObject(i);
            if (account == null) continue;
            if ("credit".equals(account.optString("type"))) continue;
            String code = currency(account.optString("currency", "USD"));
            totals.put(code, totals.getOrDefault(code, 0d) + accountBalance(data, account));
        }
        if (accounts.length() == 0) {
            // Before account migration, every movement contributes once, regardless of its date.
            JSONArray movements = list(data, "movements");
            for (int i = 0; i < movements.length(); i++) {
                JSONObject row = movements.optJSONObject(i);
                if (row == null) continue;
                String type = row.optString("type");
                if (!"income".equals(type) && !"expense".equals(type)) continue;
                String code = currency(row.optString("currency", "USD"));
                double signed = integer(row, "cents") * ("income".equals(type) ? 1 : -1);
                totals.put(code, totals.getOrDefault(code, 0d) + signed);
            }
        }
        String code = currency(settings.optString("currency", "USD"));
        NumberFormat format = NumberFormat.getNumberInstance(locale);
        format.setMinimumFractionDigits(2); format.setMaximumFractionDigits(2);
        return code + " " + format.format(totals.getOrDefault(code, 0d) / 100.0);
    }

    /** Assets/debt are kept separate per currency; credit limits are never assets. */
    private static String financialPosition(JSONObject data, JSONObject settings, Locale locale, boolean en) {
        String code = currency(settings.optString("currency", "USD"));
        double assets = 0, debt = 0;
        JSONArray accounts = list(data, "accounts");
        for (int i = 0; i < accounts.length(); i++) {
            JSONObject account = accounts.optJSONObject(i);
            if (account == null || !code.equals(currency(account.optString("currency", "USD")))) continue;
            double amount = accountBalance(data, account);
            assets += Math.max(0, amount); debt += Math.max(0, -amount);
        }
        if (accounts.length() == 0) {
            double legacy = 0;
            JSONArray movements = list(data, "movements");
            for (int i = 0; i < movements.length(); i++) {
                JSONObject row = movements.optJSONObject(i);
                if (row == null || !code.equals(currency(row.optString("currency", "USD")))) continue;
                if ("income".equals(row.optString("type"))) legacy += integer(row, "cents");
                if ("expense".equals(row.optString("type"))) legacy -= integer(row, "cents");
            }
            assets = Math.max(0, legacy); debt = Math.max(0, -legacy);
        }
        NumberFormat format = NumberFormat.getNumberInstance(locale);
        format.setMinimumFractionDigits(2); format.setMaximumFractionDigits(2);
        return code + (en ? " · Assets " : " · Patrimonio ") + format.format(assets / 100) + (en ? " · Debt " : " · Deuda ") + format.format(debt / 100)
                + (en ? "\nNet " : "\nNeto ") + format.format((assets - debt) / 100);
    }

    private static double positive(double value, double fallback) { return Double.isFinite(value) && value > 0 ? value : fallback; }
    private static double nonnegative(double value) { return Double.isFinite(value) ? Math.max(0, value) : 0; }
    private static String unit(String value, String fallback) { return value.trim().isEmpty() ? fallback : value.trim(); }
    private static class HabitValue { double value, target, percent; String unit; boolean completed; }
    private static class HabitSummary { String text; double percent; }

    private static HabitValue habitValue(JSONObject habit, String day) {
        HabitValue result = new HabitValue();
        JSONObject log = object(habit, "logs").optJSONObject(day);
        boolean legacy = false;
        if (log == null) {
            JSONArray history = list(habit, "history");
            for (int i = 0; i < history.length(); i++) if (day.equals(history.optString(i))) legacy = true;
        }
        result.target = legacy ? 1 : positive(log == null ? Double.NaN : log.optDouble("target", Double.NaN), positive(habit.optDouble("target", 1), 1));
        result.value = legacy ? 1 : nonnegative(log == null ? 0 : log.optDouble("value", 0));
        result.unit = legacy ? "vez" : unit(log == null ? "" : log.optString("unit"), unit(habit.optString("unit"), "vez"));
        result.percent = Math.min(100, result.value / result.target * 100);
        result.completed = result.value >= result.target;
        return result;
    }

    private static HabitSummary habits(JSONObject data, LocalDate today, boolean en, Locale locale) {
        JSONArray habits = list(data, "habits");
        int done = 0, total = 0;
        double sum = 0;
        String next = "";
        NumberFormat number = NumberFormat.getNumberInstance(locale);
        number.setMaximumFractionDigits(12);
        for (int i = 0; i < habits.length(); i++) {
            JSONObject habit = habits.optJSONObject(i);
            if (habit == null) continue;
            total++;
            HabitValue value = habitValue(habit, today.toString());
            sum += value.percent;
            if (value.completed) done++;
            else if (next.isEmpty()) next = habit.optString("title") + " · " + number.format(value.value) + "/" + number.format(value.target) + " " + value.unit;
        }
        HabitSummary result = new HabitSummary();
        result.percent = total == 0 ? 0 : sum / total;
        result.text = total == 0 ? (en ? "Add your first habit" : "Agrega tu primer hábito")
                : done + "/" + total + (en ? " completed · " : " completados · ") + Math.round(result.percent) + "%" + (next.isEmpty() ? "" : "\n" + next);
        return result;
    }

    private static String reminder(JSONObject data, boolean en, Locale locale) {
        JSONArray reminders = list(data, "reminders");
        JSONObject selected = null;
        LocalDateTime selectedTime = null;
        for (int i = 0; i < reminders.length(); i++) {
            JSONObject item = reminders.optJSONObject(i);
            if (item == null || item.optBoolean("completed") || item.optBoolean("cancelled") || item.optBoolean("canceled") || item.optBoolean("archived") || item.optBoolean("deleted")) continue;
            try {
                LocalDateTime time = LocalDateTime.parse(item.optString("date") + "T" + item.optString("time"));
                if (selectedTime == null || time.isBefore(selectedTime)) { selected = item; selectedTime = time; }
            } catch (Exception ignored) { }
        }
        if (selected == null) return en ? "No pending reminders" : "Sin recordatorios pendientes";
        boolean overdue = selectedTime.isBefore(LocalDateTime.now());
        return (overdue ? (en ? "Overdue · " : "Vencido · ") : "") + selected.optString("title") + "\n" + selectedTime.format(DateTimeFormatter.ofPattern("d MMM · HH:mm", locale));
    }

    private static boolean inactive(JSONObject item) {
        return item.optBoolean("completed") || item.optBoolean("cancelled") || item.optBoolean("canceled") || item.optBoolean("archived") || item.optBoolean("deleted");
    }

    private static String medicationType(String value) {
        if (value.isEmpty() || "pill".equals(value)) return "pill";
        return "syrup".equals(value) || "cream".equals(value) || "injection".equals(value) || "drops".equals(value)
                || "inhaler".equals(value) || "patch".equals(value) ? value : "other";
    }

    private static int medicationIcon(String type) {
        switch (type) {
            case "syrup": return R.drawable.ic_medication_syrup;
            case "cream": return R.drawable.ic_medication_cream;
            case "injection": return R.drawable.ic_medication_injection;
            case "drops": return R.drawable.ic_medication_drops;
            case "inhaler": return R.drawable.ic_medication_inhaler;
            case "patch": return R.drawable.ic_medication_patch;
            case "other": return R.drawable.ic_medication_other;
            default: return R.drawable.ic_medication_pill;
        }
    }

    private static String medicationLabel(String type, boolean en) {
        switch (type) {
            case "syrup": return en ? "Syrup" : "Jarabe";
            case "cream": return en ? "Cream" : "Crema";
            case "injection": return en ? "Injection" : "Inyección";
            case "drops": return en ? "Drops" : "Gotas";
            case "inhaler": return en ? "Inhaler" : "Inhalador";
            case "patch": return en ? "Patch" : "Parche";
            case "other": return en ? "Other" : "Otro";
            default: return en ? "Pill" : "Pastilla";
        }
    }

    private static class MedicationSummary { String text; int icon = R.drawable.ic_medication_pill; boolean present = false; }

    private static MedicationSummary medication(JSONObject data, LocalDate today, boolean en) {
        String day = today.toString(), nextTime = "";
        long nextAt = Long.MAX_VALUE;
        JSONObject next = null;
        JSONArray medication = list(data, "medication");
        JSONObject logs = object(data, "medicationLog");
        for (int i = 0; i < medication.length(); i++) {
            JSONObject record = medication.optJSONObject(i);
            if (record == null || inactive(record)) continue;
            JSONObject active = null;
            JSONArray schedules = list(record, "schedules");
            for (int j = 0; j < schedules.length(); j++) {
                JSONObject schedule = schedules.optJSONObject(j);
                if (schedule == null) continue;
                String start = schedule.optString("start"), end = schedule.optString("end");
                if (!start.matches("\\d{4}-\\d{2}-\\d{2}") || start.compareTo(day) > 0 || (!end.isEmpty() && end.compareTo(day) < 0)) continue;
                if (active == null || start.compareTo(active.optString("start")) >= 0) active = schedule;
            }
            if (active == null) continue;
            JSONArray times = medicationTimes(active, today);
            for (int j = 0; j < times.length(); j++) {
                String time = times.optString(j);
                String status = logs.optString(record.optString("id") + "|" + day + "|" + time, "pending");
                if (!time.matches("(?:[01]\\d|2[0-3]):[0-5]\\d") || !"pending".equals(status)) continue;
                long at = medicationOrder(active, today, time);
                if (next == null || at < nextAt) { next = active; nextTime = time; nextAt = at; }
            }
        }
        MedicationSummary result = new MedicationSummary();
        JSONObject previous = previousMedication(data, today);
        if (next == null && previous == null) { result.text = en ? "No pending medication" : "Sin medicación pendiente"; return result; }
        if (next == null) {
            JSONObject schedule = object(previous, "schedule");
            String type = medicationType(schedule.optString("medicationType"));
            result.present = true;
            result.icon = medicationIcon(type);
            result.text = (en ? "Earlier pending · " : "Pendiente anterior · ") + previous.optString("day")
                    + "\n" + schedule.optString("name") + " · " + previous.optString("time");
            return result;
        }
        String type = medicationType(next.optString("medicationType"));
        result.present = true;
        result.icon = medicationIcon(type);
        String occurrence = medicationContext(next, nextTime, en);
        boolean overnight = java.time.Instant.ofEpochMilli(nextAt).atZone(ZoneId.systemDefault()).toLocalDate().isAfter(today);
        result.text = nextTime + (overnight ? (en ? " tomorrow" : " mañana") : "") + " · " + (occurrence.isEmpty() ? medicationLabel(type, en) : occurrence)
                + (previous == null ? "" : (en ? " · earlier pending" : " · anteriores pendientes")) + "\n" + next.optString("name");
        return result;
    }

    private static long medicationOrder(JSONObject schedule, LocalDate day, String time) {
        try {
            JSONObject timing = object(schedule, "timing");
            if ("wake-sleep".equals(schedule.optString("frequency")) && time.equals(timing.optString("sleepTime"))
                    && time.compareTo(timing.optString("wakeTime")) <= 0) day = day.plusDays(1);
            return day.atTime(LocalTime.parse(time)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        } catch (Exception ignored) { return Long.MAX_VALUE; }
    }

    /** Logical days stay pending after midnight. This only reads history; it never reschedules a dose. */
    private static JSONObject previousMedication(JSONObject data, LocalDate today) {
        JSONObject logs = object(data, "medicationLog"), result = null;
        JSONArray records = list(data, "medication");
        for (int i = 0; i < records.length(); i++) {
            JSONObject record = records.optJSONObject(i);
            if (record == null || inactive(record)) continue;
            JSONArray schedules = list(record, "schedules");
            LocalDate first = null, last = null;
            for (int j = 0; j < schedules.length(); j++) try {
                JSONObject schedule = schedules.optJSONObject(j);
                if (schedule == null) continue;
                LocalDate start = LocalDate.parse(schedule.optString("start"));
                if (!start.isBefore(today)) continue;
                LocalDate end = schedule.optString("end").isEmpty() ? today.minusDays(1) : LocalDate.parse(schedule.optString("end"));
                if (!end.isBefore(today)) end = today.minusDays(1);
                if (end.isBefore(start)) continue;
                if (first == null || start.isBefore(first)) first = start;
                if (last == null || end.isAfter(last)) last = end;
            } catch (Exception ignored) { }
            if (first == null || last == null) continue;
            for (LocalDate date = last; !date.isBefore(first); date = date.minusDays(1)) {
                String day = date.toString();
                // A more recent pending record is already represented.
                if (result != null && day.compareTo(result.optString("day")) < 0) break;
                JSONObject active = null;
                LocalDate previousEnd = null;
                for (int j = 0; j < schedules.length(); j++) try {
                    JSONObject schedule = schedules.optJSONObject(j);
                    if (schedule == null) continue;
                    String start = schedule.optString("start"), end = schedule.optString("end");
                    if (!end.isEmpty() && end.compareTo(day) < 0) {
                        LocalDate stopped = LocalDate.parse(end);
                        if (previousEnd == null || stopped.isAfter(previousEnd)) previousEnd = stopped;
                    }
                    if (start.compareTo(day) > 0 || (!end.isEmpty() && end.compareTo(day) < 0)) continue;
                    if (active == null || start.compareTo(active.optString("start")) >= 0) active = schedule;
                } catch (Exception ignored) { }
                if (active == null) {
                    // Jump over gaps between treatments instead of walking every empty day.
                    if (previousEnd == null) break;
                    date = previousEnd.plusDays(1);
                    continue;
                }
                JSONArray times = medicationTimes(active, date);
                String pendingTime = "";
                long pendingAt = Long.MAX_VALUE;
                for (int j = 0; j < times.length(); j++) {
                    String time = times.optString(j);
                    if (time.matches("(?:[01]\\d|2[0-3]):[0-5]\\d")
                            && "pending".equals(logs.optString(record.optString("id") + "|" + day + "|" + time, "pending"))
                            && (pendingTime.isEmpty() || medicationOrder(active, date, time) < pendingAt)) {
                        pendingTime = time;
                        pendingAt = medicationOrder(active, date, time);
                    }
                }
                if (!pendingTime.isEmpty()) {
                    if (result == null || day.compareTo(result.optString("day")) > 0
                            || day.equals(result.optString("day")) && pendingTime.compareTo(result.optString("time")) < 0) {
                        result = new JSONObject();
                        try { result.put("day", day); result.put("time", pendingTime); result.put("schedule", active); } catch (Exception ignored) { }
                    }
                    break;
                }
            }
        }
        return result;
    }

    private static String medicationContext(JSONObject schedule, String time, boolean en) {
        String frequency = schedule.optString("frequency");
        JSONObject timing = object(schedule, "timing");
        int hours = medicationIntervalHours(schedule);
        if (hours > 0) return en ? "Every " + hours + " hours" : "Cada " + hours + " horas";
        if ("wake-sleep".equals(frequency)) {
            if (time.equals(timing.optString("wakeTime"))) return en ? "On waking" : "Al despertar";
            if (time.equals(timing.optString("sleepTime"))) return en ? "At bedtime" : "Al dormir";
        }
        if ("after-meals".equals(frequency)) {
            JSONArray meals = list(timing, "meals");
            for (int i = 0; i < meals.length(); i++) try {
                JSONObject meal = meals.optJSONObject(i);
                if (meal == null || !time.equals(LocalTime.parse(meal.optString("time")).plusMinutes(meal.optInt("delayMinutes")).format(DateTimeFormatter.ofPattern("HH:mm")))) continue;
                switch (meal.optString("meal")) {
                    case "breakfast": return en ? "After breakfast" : "Tras el desayuno";
                    case "lunch": return en ? "After lunch" : "Tras el almuerzo";
                    case "dinner": return en ? "After dinner" : "Tras la cena";
                    default: break;
                }
            } catch (Exception ignored) { }
        }
        return "";
    }

    private static int medicationIntervalHours(JSONObject schedule) {
        switch (schedule.optString("frequency")) {
            case "every4h": return 4;
            case "every6h": return 6;
            case "every8h": return 8;
            case "every10h": return 10;
            case "every12h": return 12;
            default: return 0;
        }
    }

    /** Elapsed-hour cadence, matching medicationOccurrencesForDay across midnight and DST. */
    private static JSONArray medicationTimes(JSONObject schedule, LocalDate day) {
        int hours = medicationIntervalHours(schedule);
        if (hours == 0) return list(schedule, "times");
        JSONArray result = new JSONArray();
        try {
            JSONObject timing = object(schedule, "timing");
            LocalTime time = LocalTime.parse(timing.optString("anchorTime"));
            ZoneId zone = ZoneId.systemDefault();
            long origin;
            if (!timing.optString("anchorAt").isEmpty()) origin = java.time.Instant.parse(timing.optString("anchorAt")).toEpochMilli();
            else {
                ZonedDateTime anchor = LocalDate.parse(schedule.optString("start")).atTime(time).atZone(zone);
                if (!anchor.toLocalTime().equals(time)) return result;
                origin = anchor.toInstant().toEpochMilli();
            }
            long interval = hours * 60 * 60 * 1000L;
            long beginning = day.atStartOfDay(zone).toInstant().toEpochMilli(), end = day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
            long step = Math.max(0L, (long) Math.ceil((beginning - origin) / (double) interval));
            for (long instant = origin + step * interval; instant < end; instant += interval) result.put(java.time.Instant.ofEpochMilli(instant).atZone(zone).format(DateTimeFormatter.ofPattern("HH:mm")));
        } catch (Exception ignored) { }
        return result;
    }

    private static String activity(JSONObject data, LocalDate today, boolean en, Locale locale) {
        String first = today.minusDays(6).toString(), last = today.toString();
        int completed = 0, consumed = 0, known = 0;
        double calories = 0;
        boolean partial = false;
        JSONArray sessions = list(data, "sessions");
        for (int i = 0; i < sessions.length(); i++) {
            JSONObject session = sessions.optJSONObject(i);
            if (session == null) continue;
            String day = session.optString("date");
            if (day.compareTo(first) >= 0 && day.compareTo(last) <= 0) completed++;
        }
        JSONArray meals = list(data, "meals");
        for (int i = 0; i < meals.length(); i++) {
            JSONObject meal = meals.optJSONObject(i);
            if (meal == null || !last.equals(meal.optString("date")) || !meal.optBoolean("consumed")) continue;
            consumed++;
            Object stored = object(meal, "nutrients").opt("calories");
            if (stored instanceof Number && Double.isFinite(((Number) stored).doubleValue()) && ((Number) stored).doubleValue() >= 0) {
                known++; calories += ((Number) stored).doubleValue();
            }
            if ("estimate".equals(meal.optString("nutrientMode"))) {
                if (meal.has("nutrientComplete")) {
                    if (!meal.optBoolean("nutrientComplete") || meal.optDouble("nutrientCoverage", 0) < 1) partial = true;
                } else {
                    // Compatibility for snapshots saved before coverage metadata existed.
                    JSONArray foods = list(meal, "foods");
                    if (foods.length() == 0) partial = true;
                    for (int j = 0; j < foods.length(); j++) {
                        JSONObject food = foods.optJSONObject(j);
                        if (food == null || food.optString("foodId").isEmpty() || positive(food.optDouble("grams", 0), 0) == 0) partial = true;
                    }
                }
            }
        }
        NumberFormat number = NumberFormat.getNumberInstance(locale);
        number.setMaximumFractionDigits(0);
        String nutrition = known == 0 ? (en ? "No recorded kcal" : "Sin kcal registradas")
                : number.format(calories) + (en ? " kcal recorded" : " kcal registradas") + (partial || known < consumed ? (en ? " · partial" : " · parcial") : "");
        return "Gym · " + completed + (en ? " sessions / 7 days" : " sesiones / 7 días") + "\n" + nutrition;
    }

    private static PendingIntent open(Context context, String route, int request) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("moven://app/" + route), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, request, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent midnightIntent(Context context) {
        Intent intent = new Intent(context, MovenTodayWidget.class).setAction(REFRESH);
        return PendingIntent.getBroadcast(context, MIDNIGHT_REQUEST, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void scheduleMidnight(Context context) {
        long next = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        // Inexact updates need no special alarm privilege; launcher periodic updates are an additional fallback.
        if (manager != null) manager.setWindow(AlarmManager.RTC, next, 15 * 60 * 1000L, midnightIntent(context));
    }
}
