package com.screentimetracker.app;

import android.Manifest;
import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Reads Android's own usage records (the same source Digital Wellbeing uses).
 * All maths happens in the web layer (src/tracking/engine.ts, unit-tested); this class only
 * hands over the raw events, app names/icons and which apps are home-screen launchers.
 */
@CapacitorPlugin(name = "UsageStats")
public class UsageStatsPlugin extends Plugin {

    // UsageEvents.Event types we care about (numeric so they compile on every SDK level).
    private static final int ACTIVITY_RESUMED = 1;
    private static final int ACTIVITY_PAUSED = 2;
    private static final int SCREEN_INTERACTIVE = 15;
    private static final int SCREEN_NON_INTERACTIVE = 16;
    private static final int KEYGUARD_SHOWN = 17;
    private static final int KEYGUARD_HIDDEN = 18;
    private static final int ACTIVITY_STOPPED = 23;
    private static final int DEVICE_SHUTDOWN = 26;
    private static final int DEVICE_STARTUP = 27;

    private static boolean wanted(int type) {
        switch (type) {
            case ACTIVITY_RESUMED:
            case ACTIVITY_PAUSED:
            case SCREEN_INTERACTIVE:
            case SCREEN_NON_INTERACTIVE:
            case KEYGUARD_SHOWN:
            case KEYGUARD_HIDDEN:
            case ACTIVITY_STOPPED:
            case DEVICE_SHUTDOWN:
            case DEVICE_STARTUP:
                return true;
            default:
                return false;
        }
    }

    private boolean hasUsageAccess() {
        Context ctx = getContext();
        AppOpsManager ops = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        int mode;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            mode = ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        } else {
            mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        }
        if (mode == AppOpsManager.MODE_DEFAULT) {
            return ctx.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED;
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasUsageAccess());
        call.resolve(ret);
    }

    /** Opens Settings → Usage access (straight to this app's switch where the phone supports it). */
    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        Context ctx = getContext();
        Intent direct = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + ctx.getPackageName()));
        direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            ctx.startActivity(direct);
        } catch (ActivityNotFoundException e) {
            Intent list = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(list);
        }
        call.resolve();
    }

    /** Opens this app's App info page (where "Allow restricted settings" lives on newer Android). */
    @PluginMethod
    public void openAppInfo(PluginCall call) {
        Context ctx = getContext();
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
        call.resolve();
    }

    /**
     * Raw events between start and end (ms). Returned column-wise to keep the payload small:
     * t[i] = time, e[i] = event type, p[i] / c[i] = index into pkgs / classes.
     */
    @PluginMethod
    public void queryEvents(PluginCall call) {
        if (!hasUsageAccess()) {
            call.reject("Usage access is off", "NO_ACCESS");
            return;
        }
        long start = call.getData().optLong("start", 0);
        long end = call.getData().optLong("end", System.currentTimeMillis());
        try {
            UsageStatsManager usm = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
            UsageEvents events = usm.queryEvents(start, end);
            JSArray t = new JSArray();
            JSArray e = new JSArray();
            JSArray p = new JSArray();
            JSArray c = new JSArray();
            JSArray pkgs = new JSArray();
            JSArray classes = new JSArray();
            Map<String, Integer> pkgIdx = new HashMap<>();
            Map<String, Integer> clsIdx = new HashMap<>();
            UsageEvents.Event ev = new UsageEvents.Event();
            long first = -1;
            int count = 0;
            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(ev);
                if (first < 0) first = ev.getTimeStamp();
                int type = ev.getEventType();
                if (!wanted(type)) continue;
                String pkg = ev.getPackageName() == null ? "" : ev.getPackageName();
                String cls = ev.getClassName() == null ? "" : ev.getClassName();
                Integer pi = pkgIdx.get(pkg);
                if (pi == null) {
                    pi = pkgIdx.size();
                    pkgIdx.put(pkg, pi);
                    pkgs.put(pkg);
                }
                Integer ci = clsIdx.get(cls);
                if (ci == null) {
                    ci = clsIdx.size();
                    clsIdx.put(cls, ci);
                    classes.put(cls);
                }
                t.put(ev.getTimeStamp());
                e.put(type);
                p.put(pi.intValue());
                c.put(ci.intValue());
                count++;
            }
            JSObject ret = new JSObject();
            ret.put("t", t);
            ret.put("e", e);
            ret.put("p", p);
            ret.put("c", c);
            ret.put("pkgs", pkgs);
            ret.put("classes", classes);
            ret.put("count", count);
            ret.put("firstAny", first);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not read usage events: " + ex.getMessage(), "QUERY_FAILED", ex);
        }
    }

    /** App names (and small icons as PNG data URLs) for the given package names. */
    @PluginMethod
    public void getAppInfo(PluginCall call) {
        JSArray list = call.getArray("packages", new JSArray());
        int size = call.getData().optInt("iconSize", 96);
        PackageManager pm = getContext().getPackageManager();
        JSObject apps = new JSObject();
        for (int i = 0; i < list.length(); i++) {
            String pkg = list.optString(i, "");
            if (pkg.isEmpty()) continue;
            JSObject info = new JSObject();
            try {
                ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                info.put("label", String.valueOf(pm.getApplicationLabel(ai)));
                info.put("system", (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0);
                info.put("installed", true);
                try {
                    Drawable d = pm.getApplicationIcon(ai);
                    Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
                    Canvas canvas = new Canvas(b);
                    d.setBounds(0, 0, size, size);
                    d.draw(canvas);
                    ByteArrayOutputStream os = new ByteArrayOutputStream();
                    b.compress(Bitmap.CompressFormat.PNG, 100, os);
                    info.put("icon", "data:image/png;base64," + Base64.encodeToString(os.toByteArray(), Base64.NO_WRAP));
                } catch (Exception iconErr) {
                    // no icon: the UI shows a letter instead
                }
            } catch (PackageManager.NameNotFoundException nf) {
                info.put("label", pkg);
                info.put("installed", false);
            }
            apps.put(pkg, info);
        }
        JSObject ret = new JSObject();
        ret.put("apps", apps);
        call.resolve(ret);
    }

    /** Home-screen launchers (e.g. One UI Home). Time on the home screen isn't counted as app time. */
    @PluginMethod
    public void getHomePackages(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Intent home = new Intent(Intent.ACTION_MAIN);
        home.addCategory(Intent.CATEGORY_HOME);
        Set<String> out = new HashSet<>();
        List<ResolveInfo> all = pm.queryIntentActivities(home, 0);
        for (ResolveInfo ri : all) {
            if (ri.activityInfo != null) out.add(ri.activityInfo.packageName);
        }
        ResolveInfo def = pm.resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY);
        String defaultPkg = def != null && def.activityInfo != null ? def.activityInfo.packageName : "";
        JSArray arr = new JSArray();
        for (String s : out) arr.put(s);
        JSObject ret = new JSObject();
        ret.put("packages", arr);
        ret.put("default", defaultPkg);
        call.resolve(ret);
    }
}
