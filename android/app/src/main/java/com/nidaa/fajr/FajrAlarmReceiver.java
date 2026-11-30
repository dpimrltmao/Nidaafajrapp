package com.nidaa.fajr;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;

public class FajrAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            PowerManager.WakeLock wl = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "NidaaFajr::ReceiverWakeLock"
            );
            wl.acquire(15_000L);
        }

        FajrAlarmStorage.setPendingTrigger(context, true);

        Intent serviceIntent = new Intent(context, FajrCallService.class);
        serviceIntent.setAction(FajrCallService.ACTION_START_CALL);
        serviceIntent.putExtra(
            "callerName",
            intent.getStringExtra("callerName") != null
                ? intent.getStringExtra("callerName")
                : FajrAlarmStorage.getCallerName(context)
        );
        serviceIntent.putExtra(
            "callerSubtitle",
            intent.getStringExtra("callerSubtitle") != null
                ? intent.getStringExtra("callerSubtitle")
                : FajrAlarmStorage.getCallerSubtitle(context)
        );
        serviceIntent.putExtra(
            "ringBehavior",
            intent.getStringExtra("ringBehavior") != null
                ? intent.getStringExtra("ringBehavior")
                : FajrAlarmStorage.getRingBehavior(context)
        );
        serviceIntent.putExtra(
            "muezzin",
            intent.getStringExtra("muezzin") != null
                ? intent.getStringExtra("muezzin")
                : FajrAlarmStorage.getMuezzin(context)
        );
        serviceIntent.putExtra(
            "isCallback",
            intent.getBooleanExtra("isCallback", FajrAlarmStorage.getIsCallback(context))
        );

        try {
            ContextCompat.startForegroundService(context, serviceIntent);
        } catch (Exception ignored) {}
    }
}
