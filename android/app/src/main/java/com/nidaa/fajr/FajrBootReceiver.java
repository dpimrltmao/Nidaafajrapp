package com.nidaa.fajr;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class FajrBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        long triggerAtMs = FajrAlarmStorage.getScheduledTriggerAtMs(context);
        if (triggerAtMs > System.currentTimeMillis() + 5000L) {
            FajrAlarmStorage.scheduleExactAlarm(context, triggerAtMs);
        }
    }
}
