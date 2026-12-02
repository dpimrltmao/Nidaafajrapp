package com.nidaa.fajr;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class FajrAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String id = intent.getStringExtra(FajrAlarmStorage.ID);
        if (FajrAlarmStorage.DELIVERY.equals(intent.getAction())) {
            FajrAlarmStorage.Alarm alarm = FajrAlarmStorage.claim(context,
                intent.getStringExtra(FajrAlarmStorage.SLOT), id);
            if (alarm != null) FajrCallService.start(context, alarm, false);
        } else if (FajrCallService.ANSWER.equals(intent.getAction())) {
            FajrCallService.act(id, intent.getAction());
        }
    }
}
