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
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Currency;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/** Native RemoteViews: no WebView, no launcher JavaScript, no writes to personal data. */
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
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) refreshAll(context);
    }

    @Override public void onDisabled(Context context) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        manager.cancel(midnightIntent(context));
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
        views.setTextViewText(R.id.widget_balance_label, en ? "Cycle balance" : "Balance del ciclo");
        views.setTextViewText(R.id.widget_habits_label, en ? "Today's habits" : "Hábitos de hoy");
        views.setTextViewText(R.id.widget_reminder_label, en ? "Reminder" : "Recordatorio");
        views.setViewVisibility(R.id.widget_balance_section, sections.optBoolean("showBalance", true) ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_habits_section, sections.optBoolean("showHabits", true) ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_reminder_section, sections.optBoolean("showReminder", true) ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.widget_balance, balance(data, settings, today, locale));
        views.setTextViewText(R.id.widget_habits, habits(data, today, en));
        views.setTextViewText(R.id.widget_reminder, reminder(data, en, locale));
        views.setOnClickPendingIntent(R.id.widget_root, open(context, "today", 710));
        views.setOnClickPendingIntent(R.id.widget_balance_section, open(context, "money", 711));
        views.setOnClickPendingIntent(R.id.widget_habits_section, open(context, "habits", 712));
        views.setOnClickPendingIntent(R.id.widget_reminder_section, open(context, "today", 713));
        views.setOnClickPendingIntent(R.id.widget_add, open(context, "capture", 714));
        manager.updateAppWidget(id, views);
    }

    private static String balance(JSONObject data, JSONObject settings, LocalDate today, Locale locale) {
        int first = Math.max(1, Math.min(31, settings.optInt("monthStartsOn", 1)));
        YearMonth month = YearMonth.from(today);
        LocalDate start = month.atDay(Math.min(first, month.lengthOfMonth()));
        if (today.isBefore(start)) {
            month = month.minusMonths(1);
            start = month.atDay(Math.min(first, month.lengthOfMonth()));
        }
        YearMonth next = month.plusMonths(1);
        LocalDate end = next.atDay(Math.min(first, next.lengthOfMonth()));
        Map<String, Long> totals = new TreeMap<>();
        JSONArray movements = list(data, "movements");
        for (int i = 0; i < movements.length(); i++) {
            JSONObject movement = movements.optJSONObject(i);
            if (movement == null) continue;
            try {
                LocalDate date = LocalDate.parse(movement.optString("date"));
                if (date.isBefore(start) || !date.isBefore(end)) continue;
                String currency = movement.optString("currency", "USD");
                if (!currency.matches("[A-Z]{3}")) continue;
                long amount = movement.optLong("cents", 0);
                if (!"income".equals(movement.optString("type"))) amount = -amount;
                totals.put(currency, totals.getOrDefault(currency, 0L) + amount);
            } catch (Exception ignored) { /* Invalid individual rows never hide the rest of the widget. */ }
        }
        if (totals.isEmpty()) totals.put(settings.optString("currency", "USD"), 0L);
        StringBuilder result = new StringBuilder();
        for (Map.Entry<String, Long> entry : totals.entrySet()) {
            if (result.length() > 0) result.append("\n");
            NumberFormat format = NumberFormat.getNumberInstance(locale);
            format.setMinimumFractionDigits(2);
            format.setMaximumFractionDigits(2);
            result.append(entry.getKey()).append(" ").append(format.format(entry.getValue() / 100.0));
        }
        return result.toString();
    }

    private static String habits(JSONObject data, LocalDate today, boolean en) {
        JSONArray habits = list(data, "habits");
        int done = 0;
        String next = "";
        String day = today.toString();
        for (int i = 0; i < habits.length(); i++) {
            JSONObject habit = habits.optJSONObject(i);
            if (habit == null) continue;
            JSONArray history = list(habit, "history");
            boolean completed = false;
            for (int j = 0; j < history.length(); j++) if (day.equals(history.optString(j))) completed = true;
            if (completed) done++;
            else if (next.isEmpty()) next = habit.optString("title");
        }
        if (habits.length() == 0) return en ? "Add your first habit" : "Agrega tu primer hábito";
        return done + " / " + habits.length() + (en ? " completed" : " completados") + (next.isEmpty() ? "" : "\n" + next);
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
        manager.setWindow(AlarmManager.RTC, next, 15 * 60 * 1000L, midnightIntent(context));
    }
}
