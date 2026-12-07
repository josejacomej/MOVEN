package ec.moven.app;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.drawable.Drawable;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Appearance shared by both widgets. Original notification and launcher icons stay unchanged. */
final class MovenWidgetTheme {
    private MovenWidgetTheme() { }

    private static final class Palette {
        final int background, button, accent, onAccent, text, muted, track;
        final boolean dark;

        Palette(boolean dark, int background, int button, String accent, String onAccent) {
            this.dark = dark;
            this.background = background;
            this.button = button;
            this.accent = Color.parseColor(accent);
            this.onAccent = Color.parseColor(onAccent);
            this.text = Color.parseColor(dark ? "#F1F5FA" : "#172A3B");
            this.muted = Color.parseColor(dark ? "#C3CFDA" : "#4C6172");
            this.track = Color.argb(dark ? 52 : 32, Color.red(this.accent), Color.green(this.accent), Color.blue(this.accent));
        }
    }

    private static Palette resolve(Context context, JSONObject settings) {
        String mode = settings.optString("theme", "system");
        boolean dark = "dark".equals(mode) || ("system".equals(mode)
                && (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
        switch (settings.optString("palette", "teal")) {
            case "ocean": return dark
                    ? new Palette(true, R.drawable.widget_ocean_dark, R.drawable.widget_button_ocean_dark, "#93CCFF", "#102F4C")
                    : new Palette(false, R.drawable.widget_ocean_light, R.drawable.widget_button_ocean_light, "#175DA1", "#FFFFFF");
            case "violet": return dark
                    ? new Palette(true, R.drawable.widget_violet_dark, R.drawable.widget_button_violet_dark, "#D4B5FF", "#342047")
                    : new Palette(false, R.drawable.widget_violet_light, R.drawable.widget_button_violet_light, "#6B3DB5", "#FFFFFF");
            case "sunset": return dark
                    ? new Palette(true, R.drawable.widget_sunset_dark, R.drawable.widget_button_sunset_dark, "#FFBD93", "#492A16")
                    : new Palette(false, R.drawable.widget_sunset_light, R.drawable.widget_button_sunset_light, "#9C471F", "#FFFFFF");
            default: return dark
                    ? new Palette(true, R.drawable.widget_teal_dark, R.drawable.widget_button_teal_dark, "#8DE0BD", "#082E24")
                    : new Palette(false, R.drawable.widget_teal_light, R.drawable.widget_button_teal_light, "#086052", "#FFFFFF");
        }
    }

    /** The quick shortcut only needs saved appearance settings, never record contents. */
    private static JSONObject savedSettings(Context context) {
        String saved = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("moven-personal-v1", null);
        try {
            JSONObject envelope = new JSONObject(saved == null ? "{}" : saved);
            JSONObject state = envelope.optInt("version") == 1 ? envelope.optJSONObject("state") : null;
            JSONObject settings = state == null ? null : state.optJSONObject("settings");
            return settings == null ? new JSONObject() : settings;
        } catch (Exception ignored) { return new JSONObject(); }
    }

    static void applyToday(Context context, RemoteViews views, JSONObject settings, double habitPercent, int medicationIcon) {
        Palette palette = resolve(context, settings);
        views.setInt(R.id.widget_root, "setBackgroundResource", palette.background);
        for (int section : new int[]{R.id.widget_balance_section, R.id.widget_habits_section, R.id.widget_reminder_section, R.id.widget_medication_section, R.id.widget_activity_section}) {
            views.setInt(section, "setBackgroundResource", palette.dark ? R.drawable.widget_card_dark : R.drawable.widget_card_light);
        }
        for (int label : new int[]{R.id.widget_title, R.id.widget_encouragement, R.id.widget_refresh, R.id.widget_gym_shortcut, R.id.widget_food_shortcut, R.id.widget_balance_section_arrow, R.id.widget_habits_section_arrow, R.id.widget_reminder_section_arrow, R.id.widget_medication_section_arrow, R.id.widget_activity_section_arrow}) {
            views.setTextColor(label, palette.accent);
        }
        for (int label : new int[]{R.id.widget_balance, R.id.widget_habits, R.id.widget_reminder, R.id.widget_medication, R.id.widget_activity}) views.setTextColor(label, palette.text);
        for (int label : new int[]{R.id.widget_date, R.id.widget_position, R.id.widget_balance_label, R.id.widget_habits_label, R.id.widget_reminder_label, R.id.widget_medication_label, R.id.widget_activity_label}) views.setTextColor(label, palette.muted);
        views.setInt(R.id.widget_add, "setBackgroundResource", palette.button);
        views.setTextColor(R.id.widget_add, palette.onAccent);
        views.setInt(R.id.widget_medication_icon, "setBackgroundResource", palette.button);
        views.setImageViewBitmap(R.id.widget_medication_icon, glyph(context, medicationIcon, palette.onAccent));
        views.setImageViewBitmap(R.id.widget_habit_progress, progress(habitPercent, palette));
    }

    static void applyQuick(Context context, RemoteViews views) {
        Palette palette = resolve(context, savedSettings(context));
        views.setInt(R.id.widget_quick_root, "setBackgroundResource", palette.button);
        views.setImageViewBitmap(R.id.widget_quick_icon, glyph(context, R.drawable.ic_widget_plus, palette.onAccent));
        views.setTextColor(R.id.widget_quick_label, palette.onAccent);
    }

    // Rendering into tiny bitmaps uses supported RemoteViews APIs. Tint setters are not remotable.
    private static Bitmap glyph(Context context, int resource, int color) {
        Bitmap bitmap = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888);
        Drawable drawable = context.getDrawable(resource);
        if (drawable != null) {
            drawable = drawable.mutate();
            drawable.setTint(color);
            drawable.setBounds(0, 0, bitmap.getWidth(), bitmap.getHeight());
            drawable.draw(new Canvas(bitmap));
        }
        return bitmap;
    }

    private static Bitmap progress(double percent, Palette palette) {
        Bitmap bitmap = Bitmap.createBitmap(600, 12, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(palette.track);
        canvas.drawRoundRect(0, 0, 600, 12, 6, 6, paint);
        double bounded = Double.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
        if (bounded > 0) {
            paint.setColor(palette.accent);
            canvas.drawRoundRect(0, 0, (float) (600 * bounded / 100), 12, 6, 6, paint);
        }
        return bitmap;
    }
}
