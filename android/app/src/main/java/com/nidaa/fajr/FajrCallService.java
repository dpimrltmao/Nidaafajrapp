package com.nidaa.fajr;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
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
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;

public class FajrCallService extends Service {
    static final String ANSWER = "com.nidaa.fajr.ANSWER";
    static final String DISMISS = "com.nidaa.fajr.DISMISS";
    static final String SNOOZE = "com.nidaa.fajr.SNOOZE";
    static final String END = "com.nidaa.fajr.END";
    static final String CHANNEL = "nidaa_fajr_alarm_v3";
    private static final int NOTIFICATION_ID = 5140;
    private static final long RING_LIMIT = 60_000;
    private static final long ADHAN_LIMIT = 6 * 60_000;
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE;
    private static final AudioAttributes ALARM_AUDIO = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();

    // A start is accepted only after an OS delivery was claimed or a foreground user initiated a test.
    private static final Map<String, FajrAlarmStorage.Alarm> pending = new HashMap<>();
    private static final Set<Runnable> listeners = new CopyOnWriteArraySet<>();
    private static FajrCallService current;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private FajrAlarmStorage.Alarm session;
    private boolean answered;
    private int latestStartId;
    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private final Runnable timeout = () -> finishSession(true);

    static boolean start(Context ctx, FajrAlarmStorage.Alarm alarm, boolean openNow) {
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
            FajrAlarmStorage.recordOutcome(ctx, alarm, false);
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

    static boolean isAnswered(String id) {
        return active(id) != null && current.answered;
    }

    static void observe(Runnable listener) { listeners.add(listener); }
    static void unobserve(Runnable listener) { listeners.remove(listener); }

    static void act(String id, String action) {
        if (active(id) == null) return;
        FajrCallService service = current;
        if (ANSWER.equals(action) && !service.answered) service.answer();
        else if (DISMISS.equals(action) && !service.answered) service.finishSession(true);
        else if (END.equals(action) && service.answered) service.finishSession(false);
        else if (SNOOZE.equals(action) && !service.answered) {
            FajrAlarmStorage.Alarm alarm = service.session;
            String slot = alarm.test() ? FajrAlarmStorage.TEST_SNOOZE : FajrAlarmStorage.SNOOZE;
            boolean scheduled = FajrAlarmStorage.schedule(service, slot,
                System.currentTimeMillis() + 5 * 60_000, alarm.date(), alarm.voice(), false);
            if (scheduled) service.finishSession(false);
            else android.widget.Toast.makeText(service, "Snooze unavailable. Check exact alarm access.",
                android.widget.Toast.LENGTH_LONG).show();
        }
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
            if (!FajrAlarmStorage.DAILY.equals(next.slot())) {
                if (intent.getBooleanExtra("openNow", false)) {
                    android.widget.Toast.makeText(this, "A wake-up call is already active.",
                        android.widget.Toast.LENGTH_SHORT).show();
                }
                FajrAlarmStorage.recordOutcome(this, next, false);
                return START_NOT_STICKY;
            }
            // The actual daily alarm takes precedence over a test or a follow-up.
            clearSession();
        }
        session = next;
        current = this;
        createChannel(this);
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(),
                Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0);
        } catch (RuntimeException exception) {
            Log.w("NidaaAlarm", "Could not promote wake-up service", exception);
            finishSession(false);
            return START_NOT_STICKY;
        }
        PowerManager pm = getSystemService(PowerManager.class);
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Nidaa:WakeCall");
        wakeLock.acquire(RING_LIMIT + ADHAN_LIMIT + 5_000);
        ring();
        handler.postDelayed(timeout, RING_LIMIT);
        if (intent.getBooleanExtra("openNow", false)) {
            // Only requested by the Test Call button while the app is in the foreground.
            try {
                startActivity(activityIntent().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (RuntimeException exception) {
                Log.w("NidaaAlarm", "Could not open foreground test screen", exception);
            }
        }
        notifyObservers();
        return START_NOT_STICKY;
    }

    private Intent activityIntent() {
        return new Intent(this, FajrCallActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).setData(Uri.parse("nidaa://call/" + session.id()))
            .putExtra(FajrAlarmStorage.ID, session.id());
    }

    private PendingIntent action(String name) {
        Intent intent = new Intent(this, FajrAlarmReceiver.class).setAction(name)
            .setData(Uri.parse("nidaa://call/" + session.id())).putExtra(FajrAlarmStorage.ID, session.id());
        return PendingIntent.getBroadcast(this, 0, intent, FLAGS);
    }

    private android.app.Notification notification() {
        PendingIntent open = PendingIntent.getActivity(this, 0, activityIntent(), FLAGS);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle(session.test() ? "Nidaa · Test Call" : "Nidaa · Fajr wake-up")
            .setContentText(answered ? "Playing the Adhan" : "Incoming wake-up call")
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(open);
        if (answered) {
            builder.addAction(android.R.drawable.ic_menu_close_clear_cancel, "End", action(END));
        } else {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent()) {
                builder.setFullScreenIntent(open, true);
            }
            builder.addAction(android.R.drawable.ic_menu_call, "Answer", action(ANSWER))
                .addAction(android.R.drawable.ic_menu_recent_history, "Snooze", action(SNOOZE))
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Dismiss", action(DISMISS));
        }
        return builder.build();
    }

    @SuppressWarnings("deprecation")
    private void ring() {
        // The settings URI lets MediaPlayer resolve Android's cached copy of the selected incoming ringtone.
        Uri ringtone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (!play(0, true, ringtone, this::playBundledRingtone)) playBundledRingtone();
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

    private void answer() {
        answered = true;
        FajrAlarmStorage.recordOutcome(this, session, true);
        handler.removeCallbacks(timeout);
        stopAudio();
        try {
            getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, notification());
        } catch (RuntimeException exception) {
            Log.w("NidaaAlarm", "Could not update Adhan notification", exception);
        }
        int audio = switch (session.voice().muezzin()) {
            case "madinah" -> R.raw.adhan_madinah;
            case "alaqsa", "dawn_chime" -> R.raw.adhan_fajr;
            default -> R.raw.adhan_makkah;
        };
        if (!play(audio, false, null, () -> finishSession(false))) {
            android.widget.Toast.makeText(this, "Unable to play the bundled Adhan.", android.widget.Toast.LENGTH_LONG).show();
            finishSession(false);
            return;
        }
        if ("dawn_chime".equals(session.voice().muezzin())) {
            MediaPlayer fading = player;
            fading.setVolume(0.1f, 0.1f);
            for (int step = 1; step <= 8; step++) {
                float volume = 0.1f + 0.9f * step / 8;
                handler.postDelayed(() -> {
                    if (player == fading) fading.setVolume(volume, volume);
                }, step * 500L);
            }
        }
        handler.postDelayed(timeout, ADHAN_LIMIT);
        notifyObservers();
    }

    // An offline fallback also covers custom ringtones that are unavailable before first unlock.
    private void playBundledRingtone() {
        if (!play(R.raw.fajr_ring, true, null, this::playAlarmSoundFallback)) playAlarmSoundFallback();
    }

    private void playAlarmSoundFallback() {
        play(0, true, Settings.System.DEFAULT_ALARM_ALERT_URI, null);
    }

    private boolean play(int audio, boolean looping, Uri soundUri, Runnable onError) {
        MediaPlayer candidate = new MediaPlayer();
        try {
            candidate.setAudioAttributes(ALARM_AUDIO);
            if (soundUri != null) {
                candidate.setDataSource(this, soundUri);
            } else {
                try (android.content.res.AssetFileDescriptor file = getResources().openRawResourceFd(audio)) {
                    candidate.setDataSource(file.getFileDescriptor(), file.getStartOffset(), file.getLength());
                }
            }
            candidate.setLooping(looping);
            candidate.setOnCompletionListener(completed -> {
                if (player == completed) finishSession(false);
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
            candidate.prepare();
            candidate.start();
            player = candidate;
            return true;
        } catch (Exception exception) {
            candidate.release();
            Log.w("NidaaAlarm", "Could not play wake-up audio", exception);
            return false;
        }
    }

    private void stopAudio() {
        if (vibrator != null) vibrator.cancel();
        if (player != null) {
            player.release();
            player = null;
        }
    }

    private void finishSession(boolean allowCallback) {
        if (session != null && !answered) {
            FajrAlarmStorage.recordOutcome(this, session, false);
            if (allowCallback && session.callback() && FajrAlarmStorage.DAILY.equals(session.slot())) {
                FajrAlarmStorage.schedule(this, FajrAlarmStorage.SNOOZE, System.currentTimeMillis() + 120_000,
                    session.date(), session.voice(), false);
            }
        }
        clearSession();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf(latestStartId);
    }

    private void clearSession() {
        handler.removeCallbacksAndMessages(null);
        stopAudio();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
        session = null;
        answered = false;
        if (current == this) current = null;
        notifyObservers();
    }

    private static void notifyObservers() {
        for (Runnable listener : listeners) listener.run();
    }

    @Override public void onDestroy() {
        clearSession();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
