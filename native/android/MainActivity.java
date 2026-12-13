package com.fletbox.dr.music.fletbox;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // A local plugin: it ships in this app, not in a Capacitor package.
        registerPlugin(YtDlpPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
