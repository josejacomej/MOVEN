package ec.moven.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The bridge never receives or edits user records. Widgets read the same saved envelope. */
@CapacitorPlugin(name = "MovenWidget")
public class MovenWidgetPlugin extends Plugin {
    @PluginMethod
    public void refresh(PluginCall call) {
        MovenTodayWidget.refreshAll(getContext());
        MovenQuickWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void requestPin(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        String kind = "quick".equals(call.getString("kind", "full")) ? "quick" : "full";
        Class<?> provider = "quick".equals(kind) ? MovenQuickWidget.class : MovenTodayWidget.class;
        boolean supported = manager.isRequestPinAppWidgetSupported();
        if (supported) supported = manager.requestPinAppWidget(new ComponentName(getContext(), provider), null, null);
        JSObject result = new JSObject();
        result.put("supported", supported);
        result.put("kind", kind);
        call.resolve(result);
    }
}
