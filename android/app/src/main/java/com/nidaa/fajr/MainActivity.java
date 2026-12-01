package com.nidaa.fajr;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FajrCallPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
