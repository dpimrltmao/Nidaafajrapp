package com.nidaa.fajr;

import static org.junit.Assert.*;
import static org.junit.Assume.assumeTrue;

import android.app.Instrumentation;
import android.app.KeyguardManager;
import android.os.PowerManager;
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry;
import androidx.test.runner.lifecycle.Stage;
import android.content.Context;
import android.media.AudioManager;
import android.os.SystemClock;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Run only on the opt-in, disposable CI emulator. Never raise a tester's volume by default. */
@RunWith(AndroidJUnit4.class)
public class FastFajrPlaybackTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private final Context ctx = instrumentation.getTargetContext();

    private void await(String message, BooleanSupplier condition) {
        long deadline = SystemClock.elapsedRealtime() + 15000;
        AtomicBoolean passed = new AtomicBoolean();
        do {
            instrumentation.runOnMainSync(() -> passed.set(condition.getAsBoolean()));
            if (passed.get()) return;
            SystemClock.sleep(150);
        } while (SystemClock.elapsedRealtime() < deadline);
        fail(message);
    }

    @Test public void alarmClockToAdhanWithVolumeAndQuiz() {
        assumeTrue("true".equals(InstrumentationRegistry.getArguments().getString("disposableEmulator")));
        assertTrue("Alarms & reminders required", FajrAlarmStorage.exactAllowed(ctx));
        var prefs = ctx.createDeviceProtectedStorageContext().getSharedPreferences("nidaa_wake_v2", Context.MODE_PRIVATE);
        var audio = ctx.getSystemService(AudioManager.class);
        int stream = AudioManager.STREAM_ALARM;
        int prior = audio.getStreamVolume(stream);
        int media = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
        int ring = audio.getStreamVolume(AudioManager.STREAM_RING);
        String history = FajrAlarmStorage.history(ctx).toString();
        boolean locked = "true".equals(InstrumentationRegistry.getArguments().getString("locked"));
        var power = ctx.getSystemService(PowerManager.class);
        var keyguard = ctx.getSystemService(KeyguardManager.class);
        if (locked) {
            assertFalse("Screen must start off", power.isInteractive());
            assertTrue("Keyguard must start locked", keyguard.isKeyguardLocked());
        }
        assertFalse(audio.isVolumeFixed());
        try {
            audio.setStreamVolume(stream, 1, 0);
            await("Low alarm precondition", () -> audio.getStreamVolume(stream) == 1);
            boolean maldives = "bodufolhudhoo".equals(InstrumentationRegistry.getArguments().getString("recording"));
            String recording = maldives ? "bodufolhudhoo" : "malmo";
            int expectedDuration = maldives ? 284_590 : 237_000;
            var voice = new FajrAlarmStorage.Voice("Test", "Fajr", recording, true, false, true, false);
            FajrAlarmStorage.setPreferences(ctx, true, false);
            assertTrue(FajrAlarmStorage.schedule(ctx, "test", System.currentTimeMillis() + 5000, "", voice, false));
            String id = prefs.getString("testId", null);
            assertNotNull(id);
            assertEquals(recording, prefs.getString("testVoice", ""));
            try {
                FajrAlarmStorage.reconcile(ctx, true);
                await("Fast Fajr did not ring", () -> FajrCallService.playing(id, false));
                assertEquals(audio.getStreamMaxVolume(stream), audio.getStreamVolume(stream));
                if (locked) {
                    await("Call did not appear over lock screen", () -> power.isInteractive()
                        && ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED)
                            .stream().anyMatch(activity -> activity instanceof FajrCallActivity));
                }
                assertEquals(media, audio.getStreamVolume(AudioManager.STREAM_MUSIC));
                assertEquals(ring, audio.getStreamVolume(AudioManager.STREAM_RING));
                instrumentation.runOnMainSync(() -> FajrCallService.act(id, FajrCallService.DECLINE));
                await("Selected Adhan did not advance", () ->
                    Math.abs(expectedDuration - FajrCallService.adhanDuration(id)) < 500);
                assertEquals(audio.getStreamMaxVolume(stream), audio.getStreamVolume(stream));
                instrumentation.runOnMainSync(() -> {
                    var session = FajrCallService.wakeSession(id);
                    FajrCallService.selectAnswer(id, session.first() + session.second());
                });
                await("Recitation-off should go to walking",
                    () -> FajrCallService.wakeSession(id).phase() == FajrWakeSession.Phase.WALK);
            } finally {
                instrumentation.runOnMainSync(() -> FajrCallService.act(id, FajrCallService.STOP));
            }
            await("Prior volume was not restored", () -> audio.getStreamVolume(stream) == 1);
            assertEquals(history, FajrAlarmStorage.history(ctx).toString());
        } finally {
            FajrAlarmStorage.cancel(ctx, "test");
            FajrAlarmStorage.setPreferences(ctx, false, true);
            audio.setStreamVolume(stream, prior, 0);
        }
    }
}
