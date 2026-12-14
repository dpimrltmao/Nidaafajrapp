package com.nidaa.fajr;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import java.util.HashMap;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;

public class FajrCallService extends Service {
    static final String STOP = "com.nidaa.fajr.STOP";
    static final String ANSWER = "com.nidaa.fajr.ANSWER";
    static final String DECLINE = "com.nidaa.fajr.DECLINE";
    static final String CHANNEL = "nidaa_fajr_alarm_v3";
    private static final int NOTIFICATION_ID = 5140;
    private static final long RING_LIMIT = 60_000;
    private static final long ADHAN_LIMIT = 6 * 60_000;
    private static final long RECITATION_ADVANCE_DELAY = 650;
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE;
    private static final AudioAttributes ALARM_AUDIO = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();

    // A start is accepted only after an OS delivery was claimed or a foreground user initiated a test.
    private static final Map<String, FajrAlarmStorage.Alarm> pending = new HashMap<>();
    private static final Set<Runnable> listeners = new CopyOnWriteArraySet<>();
    private static FajrCallService current;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private FajrAlarmStorage.Alarm session;
    private FajrWakeSession wakeSession;
    private boolean adhanPlaying;
    private int latestStartId;
    private MediaPlayer player;
    private WakeAudio audioSession;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private PowerManager.WakeLock stepWakeLock;
    private SensorManager sensors;
    private Sensor stepSensor;
    private FajrStepCounter.Availability stepAvailability;
    private boolean stepForeground;
    private boolean outcomeRecorded;
    private boolean closeAfterAdhan;
    private final Runnable adhanLimit = this::adhanFinished;
    private final SensorEventListener stepListener = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent event) {
            if (wakeSession == null || stepSensor == null || event.sensor.getType() != stepSensor.getType()
                    || event.values.length == 0
                    || !wakeSession.stepEvent(event.timestamp, event.values[0])) return;
            if (wakeSession.phase() == FajrWakeSession.Phase.COMPLETE) completeWalk();
            else notifyObservers();
        }

        @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };
    private final Runnable ringTimeout = () -> finishSession(true);

    static boolean start(Context ctx, FajrAlarmStorage.Alarm alarm, boolean openNow) {
        if (current != null && !current.canReplaceSession(alarm)) return false;
        synchronized (pending) {
            pending.put(alarm.id(), alarm);
        }
        try {
            ContextCompat.startForegroundService(ctx, new Intent(ctx, FajrCallService.class)
                .putExtra(FajrAlarmStorage.ID, alarm.id()).putExtra("openNow", openNow));
            return true;
        } catch (RuntimeException exception) {
            synchronized (pending) {
                pending.remove(alarm.id());
            }
            FajrAlarmStorage.recordOutcome(ctx, alarm, FajrWakeSession.Outcome.MISSED);
            Log.w("NidaaAlarm", "Could not start wake-up service", exception);
            return false;
        }
    }

    static void createChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Fajr wake-up calls",
                NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Ringing screen and actions for scheduled Fajr alarms");
            channel.setSound(null, null); // Playback is owned by the foreground service.
            channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            ctx.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }

    static FajrAlarmStorage.Alarm active(String id) {
        return current != null && current.session != null && current.session.id().equals(id)
            ? current.session : null;
    }

    static boolean playing(String id, boolean adhan) {
        return active(id) != null && current.adhanPlaying == adhan && current.player != null
            && current.player.isPlaying() && current.player.getCurrentPosition() > 0;
    }

    static int adhanDuration(String id) {
        return playing(id, true) ? current.player.getDuration() : 0;
    }

    static FajrWakeSession wakeSession(String id) {
        return active(id) == null ? null : current.wakeSession;
    }

    static FajrStepCounter.Availability stepAvailability(String id) {
        return active(id) == null ? FajrStepCounter.Availability.UNAVAILABLE : current.stepAvailability;
    }

    static void observe(Runnable listener) { listeners.add(listener); }
    static void unobserve(Runnable listener) { listeners.remove(listener); }

    static void act(String id, String action) {
        if (active(id) != null && STOP.equals(action)) {
            current.finishSession(false);
            return;
        }
        if (active(id) == null || (!ANSWER.equals(action) && !DECLINE.equals(action))) return;
        FajrCallService service = current;
        if (service.wakeSession.beginAdhan(ANSWER.equals(action))) service.startAdhan();
    }

    static void selectAnswer(String id, int choice) {
        if (active(id) == null || current.wakeSession.phase() != FajrWakeSession.Phase.QUIZ) return;
        if (current.wakeSession.select(choice)) {
            if (current.wakeSession.phase() == FajrWakeSession.Phase.WALK) current.startWalk();
            else current.updateNotification();
        }
        notifyObservers();
    }

    static void countRecitation(String id, int expectedCount) {
        if (active(id) == null) return;
        FajrCallService service = current;
        if (!service.wakeSession.countRecitation(expectedCount, SystemClock.elapsedRealtime())) return;
        if (service.wakeSession.repetitions() == FajrWakeSession.RECITATIONS_PER_SURAH) {
            service.handler.postDelayed(service::advanceRecitation, RECITATION_ADVANCE_DELAY);
        }
        notifyObservers();
    }

    private void advanceRecitation() {
        if (!wakeSession.advanceRecitation()) return;
        if (wakeSession.phase() == FajrWakeSession.Phase.WALK) startWalk();
        notifyObservers();
    }

    static void closeWakeScreen(String id) {
        if (active(id) == null) return;
        FajrCallService service = current;
        if (service.wakeSession.phase() == FajrWakeSession.Phase.COMPLETE) {
            if (service.adhanPlaying) service.closeAfterAdhan = true;
            else service.finishSession(false);
        } else if (service.wakeSession.phase() == FajrWakeSession.Phase.WALK
                && service.stepAvailability != FajrStepCounter.Availability.READY) {
            service.finishSession(false);
        }
    }

    private boolean canReplaceSession(FajrAlarmStorage.Alarm next) {
        return session == null || wakeSession.phase() == FajrWakeSession.Phase.COMPLETE
            || FajrAlarmStorage.DAILY.equals(next.slot())
            || (session.test() && !next.test());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        latestStartId = startId;
        String id = intent == null ? null : intent.getStringExtra(FajrAlarmStorage.ID);
        FajrAlarmStorage.Alarm next;
        synchronized (pending) {
            next = pending.remove(id);
        }
        if (next == null) {
            if (session == null) stopSelf(startId);
            return START_NOT_STICKY;
        }
        if (session != null) {
            if (!canReplaceSession(next)) {
                if (intent.getBooleanExtra("openNow", false)) {
                    android.widget.Toast.makeText(this, "A wake-up call is already active.",
                        android.widget.Toast.LENGTH_SHORT).show();
                }
                FajrAlarmStorage.recordOutcome(this, next, FajrWakeSession.Outcome.MISSED);
                return START_NOT_STICKY;
            }
            // Actual Fajr calls take precedence over previews, including a silent test quiz.
            recordSessionOutcome();
            clearSession();
        }
        session = next;
        wakeSession = new FajrWakeSession(new Random(), session.voice().recitation());
        sensors = getSystemService(SensorManager.class);
        stepSensor = FajrStepSensors.find(sensors);
        stepAvailability = FajrStepSensors.availability(this, stepSensor);
        current = this;
        createChannel(this);
        try {
            promote(true);
        } catch (RuntimeException exception) {
            Log.w("NidaaAlarm", "Could not promote wake-up service", exception);
            finishSession(false);
            return START_NOT_STICKY;
        }
        PowerManager pm = getSystemService(PowerManager.class);
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Nidaa:WakeCall");
        wakeLock.acquire(RING_LIMIT + ADHAN_LIMIT + 5_000);
        audioSession = new WakeAudio(this, handler, session.voice().maximum(), this::audioInterrupted);
        if (!audioSession.start(ALARM_AUDIO)) {
            releaseAudio();
            android.widget.Toast.makeText(this, "Android denied audio focus. Vibration only.",
                android.widget.Toast.LENGTH_LONG).show();
        }
        ring();
        handler.postDelayed(ringTimeout, RING_LIMIT);
        if (intent.getBooleanExtra("openNow", false)) {
            // Only requested by the Test Call button while the app is in the foreground.
            try {
                startActivity(activityIntent());
            } catch (RuntimeException exception) {
                Log.w("NidaaAlarm", "Could not open foreground test screen", exception);
            }
        }
        notifyObservers();
        return START_NOT_STICKY;
    }

    private Intent activityIntent() {
        return new Intent(this, FajrCallActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .setData(Uri.parse("nidaa://call/" + session.id()))
            .putExtra(FajrAlarmStorage.ID, session.id());
    }

    private void promote(boolean media) {
        int types = 0;
        if (media && Build.VERSION.SDK_INT >= 29) types = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
        if (stepForeground && Build.VERSION.SDK_INT >= 34) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH;
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(), types);
    }

    private android.app.Notification notification() {
        PendingIntent open = PendingIntent.getActivity(this, 0, activityIntent(), FLAGS);
        FajrWakeSession.Phase phase = wakeSession.phase();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle(session.test() ? "Nidaa · Test Call" :
                session.voice().early() ? "Nidaa · Pre-Fajr reminder" : "Nidaa · Fajr wake-up")
            .setContentText(switch (phase) {
                case RINGING -> "Incoming wake-up call";
                case QUIZ -> "Solve the maths quiz";
                case RECITATION -> "Continue the recitation counter";
                case WALK -> "Take your first steps toward wudu";
                case COMPLETE -> "You’re up. Take your time with wudu.";
            })
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(open);
        if (phase == FajrWakeSession.Phase.RINGING) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent()) {
                builder.setFullScreenIntent(open, true);
            }
            builder.addAction(android.R.drawable.ic_menu_call, "Answer",
                    PendingIntent.getActivity(this, 0, activityIntent().setAction(ANSWER), FLAGS))
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline",
                    PendingIntent.getActivity(this, 0, activityIntent().setAction(DECLINE), FLAGS));
        } else {
            builder.addAction(android.R.drawable.ic_menu_view, "Open wake-up", open);
        }
        builder.addAction(android.R.drawable.ic_media_pause, "Stop alarm",
            PendingIntent.getActivity(this, 0, activityIntent().setAction(STOP), FLAGS));
        return builder.build();
    }

    @SuppressWarnings("deprecation")
    private void ring() {
        // The settings URI lets MediaPlayer resolve Android's cached copy of the selected incoming ringtone.
        Uri ringtone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (audioSession != null) {
            if (play(0, true, ringtone, this::playBundledRingtone)) {
                Log.i("NidaaAlarm", "Ringing with the Android phone ringtone");
            } else {
                playBundledRingtone();
            }
        }
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager manager = getSystemService(VibratorManager.class);
            vibrator = manager != null ? manager.getDefaultVibrator() : null;
        } else {
            vibrator = getSystemService(Vibrator.class);
        }
        long[] pattern = {0, 600, 350, 600, 1300};
        if (vibrator != null && vibrator.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= 33) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0),
                    android.os.VibrationAttributes.createForUsage(android.os.VibrationAttributes.USAGE_ALARM));
            } else if (Build.VERSION.SDK_INT >= 26) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), ALARM_AUDIO);
            } else {
                vibrator.vibrate(pattern, 0, ALARM_AUDIO);
            }
        }
    }

    private void updateNotification() {
        try {
            getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, notification());
        } catch (RuntimeException exception) {
            Log.w("NidaaAlarm", "Could not update wake-up notification", exception);
        }
    }

    private void startAdhan() {
        handler.removeCallbacks(ringTimeout);
        if (vibrator != null) vibrator.cancel();
        stopAudio();
        // Keep the user-started wake-up flow foreground so walking works with the screen off.
        if (stepAvailability == FajrStepCounter.Availability.READY) {
            stepForeground = true;
            try {
                promote(true);
            } catch (RuntimeException exception) {
                stepForeground = false;
                stepAvailability = FajrStepCounter.Availability.UNAVAILABLE;
                Log.w("NidaaAlarm", "Could not enable foreground step tracking", exception);
            }
        }
        // Early calls are reminders only. Never announce prayer time in advance.
        if (audioSession != null) audioSession.checkLevel();
        if (session.voice().early() || audioSession == null) {
            adhanPlaying = false;
        } else if (!play(0, false, null, this::adhanFinished)) {
            android.widget.Toast.makeText(this, "Unable to play the bundled Adhan.", android.widget.Toast.LENGTH_LONG).show();
        } else {
            adhanPlaying = true;
            handler.postDelayed(adhanLimit, ADHAN_LIMIT);
        }
        if (adhanPlaying && !session.voice().maximum() && session.voice().gentle()) {
            MediaPlayer fading = player;
            fading.setVolume(0.1f, 0.1f);
            for (int step = 1; step <= 8; step++) {
                float volume = 0.1f + 0.9f * step / 8;
                handler.postDelayed(() -> {
                    if (player == fading) fading.setVolume(volume, volume);
                }, step * 500L);
            }
        }
        if (!adhanPlaying) adhanFinished();
        if (wakeSession.phase() == FajrWakeSession.Phase.WALK) startWalk();
        updateNotification();
        notifyObservers();
    }

    private void startWalk() {
        if (stepAvailability == FajrStepCounter.Availability.READY) {
            FajrStepCounter.Mode mode = stepSensor.getType() == Sensor.TYPE_STEP_DETECTOR
                ? FajrStepCounter.Mode.DETECTOR : FajrStepCounter.Mode.COUNTER;
            wakeSession.startSteps(mode, SystemClock.elapsedRealtimeNanos());
            try {
                if (!sensors.registerListener(stepListener, stepSensor, SensorManager.SENSOR_DELAY_NORMAL, handler)) {
                    stepAvailability = FajrStepCounter.Availability.UNAVAILABLE;
                } else if (!stepSensor.isWakeUpSensor()) {
                    stepWakeLock = getSystemService(PowerManager.class)
                        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Nidaa:WalkToWudu");
                    stepWakeLock.acquire(10 * 60_000L);
                }
            } catch (RuntimeException exception) {
                stepAvailability = FajrStepCounter.Availability.UNAVAILABLE;
                Log.w("NidaaAlarm", "Could not register the step sensor", exception);
            }
            if (stepAvailability != FajrStepCounter.Availability.READY) endStepTracking();
        }
        updateNotification();
    }

    private void stopStepTracking() {
        if (sensors != null) sensors.unregisterListener(stepListener);
        if (stepWakeLock != null && stepWakeLock.isHeld()) stepWakeLock.release();
        stepWakeLock = null;
    }

    @SuppressWarnings("deprecation")
    private void completeWalk() {
        endStepTracking();
        recordSessionOutcome();
        if (vibrator != null && vibrator.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= 26) {
                vibrator.vibrate(VibrationEffect.createOneShot(130, VibrationEffect.DEFAULT_AMPLITUDE), ALARM_AUDIO);
            } else {
                vibrator.vibrate(130, ALARM_AUDIO);
            }
        }
        updateNotification();
        notifyObservers();
    }

    private void endStepTracking() {
        stopStepTracking();
        stepForeground = false;
        if (!adhanPlaying) stopForeground(STOP_FOREGROUND_DETACH);
        else {
            try {
                promote(true);
            } catch (RuntimeException exception) {
                Log.w("NidaaAlarm", "Could not release the foreground step tracking type", exception);
            }
        }
    }

    private void adhanFinished() {
        if (session == null) return;
        handler.removeCallbacks(adhanLimit);
        releaseAudio();
        releaseWakeLock();
        if (closeAfterAdhan) {
            finishSession(false);
            return;
        }
        if (stepForeground) {
            try {
                promote(false);
            } catch (RuntimeException exception) {
                // Keep the existing foreground session so navigation and step events can continue.
                Log.w("NidaaAlarm", "Could not update the foreground service type", exception);
            }
        } else {
            stopForeground(STOP_FOREGROUND_DETACH);
        }
        updateNotification();
        notifyObservers();
    }

    // An offline fallback also covers custom ringtones that are unavailable before first unlock.
    private void playBundledRingtone() {
        Log.i("NidaaAlarm", "Phone ringtone unavailable. Ringing with the built-in fallback");
        if (!play(R.raw.fajr_ring, true, null, this::playAlarmSoundFallback)) playAlarmSoundFallback();
    }

    private void playAlarmSoundFallback() {
        if (!play(0, true, Settings.System.DEFAULT_ALARM_ALERT_URI, this::releaseAudio)) releaseAudio();
    }

    private boolean play(int audio, boolean looping, Uri soundUri, Runnable onError) {
        MediaPlayer candidate = new MediaPlayer();
        try {
            candidate.setAudioAttributes(ALARM_AUDIO);
            if (soundUri != null) {
                candidate.setDataSource(this, soundUri);
            } else {
                try (android.content.res.AssetFileDescriptor file = audio == 0
                        ? getAssets().openFd("public/audio/" + session.voice().muezzin() + ".mp3")
                        : getResources().openRawResourceFd(audio)) {
                    candidate.setDataSource(file.getFileDescriptor(), file.getStartOffset(), file.getLength());
                }
            }
            candidate.setLooping(looping);
            candidate.setOnCompletionListener(completed -> {
                if (player == completed) adhanFinished();
            });
            candidate.setOnErrorListener((failed, what, extra) -> {
                if (player == failed) {
                    Log.w("NidaaAlarm", "Wake-up audio failed: " + what + "/" + extra);
                    player = null;
                    failed.release();
                    if (onError != null) onError.run();
                }
                return true;
            });
            candidate.addOnRoutingChangedListener((android.media.AudioRouting.OnRoutingChangedListener)
                router -> { if (player == candidate) WakeAudio.reportRoute(candidate); }, handler);
            candidate.prepare();
            candidate.start();
            player = candidate;
            WakeAudio.reportRoute(candidate);
            return true;
        } catch (Exception exception) {
            candidate.release();
            Log.w("NidaaAlarm", "Could not play wake-up audio", exception);
            return false;
        }
    }

    private void audioInterrupted() {
        if (session == null) return;
        if (adhanPlaying) adhanFinished();
        else releaseAudio(); // Keep the vibration and Stop controls until ring timeout.
    }

    private void releaseAudio() {
        stopAudio();
        if (audioSession != null) audioSession.close();
        audioSession = null;
    }

    private void stopAudio() {
        adhanPlaying = false;
        if (player != null) {
            player.release();
            player = null;
        }
    }

    private void recordSessionOutcome() {
        if (session != null && !outcomeRecorded) {
            outcomeRecorded = true;
            FajrAlarmStorage.recordOutcome(this, session, wakeSession.outcome());
        }
    }

    private void finishSession(boolean allowCallback) {
        if (session != null) {
            recordSessionOutcome();
            if (allowCallback && session.callback() && FajrAlarmStorage.DAILY.equals(session.slot())) {
                FajrAlarmStorage.schedule(this, FajrAlarmStorage.CALLBACK, System.currentTimeMillis() + 120_000,
                    session.date(), session.voice(), false);
            }
        }
        clearSession();
        stopForeground(STOP_FOREGROUND_REMOVE);
        getSystemService(NotificationManager.class).cancel(NOTIFICATION_ID);
        stopSelf(latestStartId);
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
    }

    private void clearSession() {
        handler.removeCallbacksAndMessages(null);
        if (vibrator != null) vibrator.cancel();
        releaseAudio();
        releaseWakeLock();
        stopStepTracking();
        stepForeground = false;
        outcomeRecorded = false;
        closeAfterAdhan = false;
        stepSensor = null;
        session = null;
        wakeSession = null;
        if (current == this) current = null;
        notifyObservers();
    }

    private static void notifyObservers() {
        for (Runnable listener : listeners) listener.run();
    }

    @Override public void onDestroy() {
        if (session != null) {
            recordSessionOutcome();
            getSystemService(NotificationManager.class).cancel(NOTIFICATION_ID);
        }
        clearSession();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
