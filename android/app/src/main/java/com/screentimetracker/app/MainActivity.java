package com.screentimetracker.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Our own native plugin must be registered before the bridge starts.
        registerPlugin(UsageStatsPlugin.class);
        // IMPORTANT: super.onCreate() must run before touching the window, or Android builds it with the
        // splash theme and shows a native title bar over the app.
        super.onCreate(savedInstanceState);
        // Draw behind the status + navigation bars; the web app pads itself with the safe-area insets.
        EdgeToEdge.enable(this);
    }
}
