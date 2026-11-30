package com.nidaa.fajr;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FajrCallPlugin.class);
        super.onCreate(savedInstanceState);
        handleCallLaunchIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleCallLaunchIntent(intent);
    }

    private void handleCallLaunchIntent(Intent intent) {
        if (intent == null) return;
        boolean incomingCall = intent.getBooleanExtra(FajrCallService.EXTRA_INCOMING_CALL, false);
        if (!incomingCall) return;

        applyLockScreenFlags();

        boolean answerImmediately = intent.getBooleanExtra(FajrCallService.EXTRA_ANSWER_IMMEDIATELY, false);
        if (answerImmediately) {
            FajrAlarmStorage.consumePendingTrigger(this);
        }
        String muezzin = intent.getStringExtra("muezzin");
        boolean isCallback = intent.getBooleanExtra("isCallback", false);
        FajrCallPlugin.emitCallTriggered(answerImmediately, muezzin, isCallback);
    }

    private void applyLockScreenFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) {
                km.requestDismissKeyguard(this, null);
            }
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                    | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                    | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            );
        }
    }
}
