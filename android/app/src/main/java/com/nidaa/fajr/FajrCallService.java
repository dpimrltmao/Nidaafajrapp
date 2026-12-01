package com.nidaa.fajr;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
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
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class FajrCallService extends Service {
    public static final String ACTION_START_CALL = "com.nidaa.fajr.ACTION_START_CALL";
    public static final String ACTION_ANSWER_CALL = "com.nidaa.fajr.ACTION_ANSWER_CALL";
    public static final String ACTION_STOP_CALL = "com.nidaa.fajr.ACTION_STOP_CALL";
    public static final String ACTION_MUTE = "com.nidaa.fajr.ACTION_MUTE";
    public static final String ACTION_SPEAKER = "com.nidaa.fajr.ACTION_SPEAKER";
    public static final String EXTRA_INCOMING_CALL = "incoming_fajr_call";
    public static final String EXTRA_ANSWER_IMMEDIATELY = "answer_immediately";

    private static final String CHANNEL_ID = "nidaa_fajr_incoming_call_v2";
    private static final int NOTIFICATION_ID = 5140;

    private PowerManager.WakeLock wakeLock;
    private PowerManager.WakeLock screenWakeLock;
    private MediaPlayer mediaPlayer;
    private Ringtone systemRingtone;
    private Vibrator vibrator;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;

    private String currentMuezzin = "makkah";
    private boolean isMuted = false;
    private boolean isSpeaker = true;
    private boolean isRinging = false;
    private Uri activeRingtoneUri = null;
    private int ringWatchdogMisses = 0;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable ringWatchdog = new Runnable() {
        @Override
        public void run() {
            if (!isRinging) return;
            if (systemRingtone != null) {
                if (!systemRingtone.isPlaying()) {
                    ringWatchdogMisses += 1;
                    if (ringWatchdogMisses >= 2) {
                        stopSystemRingtone();
                        playRingtoneViaMediaPlayer(activeRingtoneUri);
                        return;
                    }
                    try {
                        systemRingtone.play();
                    } catch (Exception ignored) {}
                } else {
                    ringWatchdogMisses = 0;
                }
            }
            mainHandler.postDelayed(this, 1200L);
        }
    };

    private int originalAlarmVolume = -1;
    private int originalRingVolume = -1;
    private int originalInterruptionFilter = -1;
    private boolean didOverrideDnd = false;

    @Override
    public void onCreate() {
        super.onCreate();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP_CALL.equals(action)) {
            teardownCallResources();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_ANSWER_CALL.equals(action)) {
            String muezzin = intent.getStringExtra("muezzin");
            if (muezzin != null) {
                currentMuezzin = muezzin;
            }
            stopVibration();
            ensureBypassDndAndFullAlarmVolume();
            updateNotificationForConnectedCall();
            playAdhanAudio(currentMuezzin);
            return START_NOT_STICKY;
        }

        if (ACTION_MUTE.equals(action)) {
            isMuted = intent.getBooleanExtra("muted", false);
            applyVolume();
            return START_NOT_STICKY;
        }

        if (ACTION_SPEAKER.equals(action)) {
            isSpeaker = intent.getBooleanExtra("speaker", true);
            applyVolume();
            return START_NOT_STICKY;
        }

        // ACTION_START_CALL: Promote to foreground immediately, then wake screen & play ringtone/Adhan
        String callerName = intent.getStringExtra("callerName");
        if (callerName == null) callerName = FajrAlarmStorage.getCallerName(this);

        String callerSubtitle = intent.getStringExtra("callerSubtitle");
        if (callerSubtitle == null) callerSubtitle = FajrAlarmStorage.getCallerSubtitle(this);

        String ringBehavior = intent.getStringExtra("ringBehavior");
        if (ringBehavior == null) ringBehavior = FajrAlarmStorage.getRingBehavior(this);

        String muezzin = intent.getStringExtra("muezzin");
        if (muezzin != null) currentMuezzin = muezzin;

        boolean isCallback = intent.getBooleanExtra("isCallback", FajrAlarmStorage.getIsCallback(this));

        Notification notification = buildIncomingCallNotification(callerName, callerSubtitle, currentMuezzin, isCallback);
        int serviceType = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            serviceType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
        }
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, serviceType);
        } catch (Exception fgsError) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.notify(NOTIFICATION_ID, notification);
            }
        }

        acquireWakeLock();
        ensureBypassDndAndFullAlarmVolume();

        // Also attempt direct activity launch for devices that allow it alongside FullScreenIntent
        try {
            Intent fullScreen = new Intent(this, MainActivity.class);
            fullScreen.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
            );
            fullScreen.putExtra(EXTRA_INCOMING_CALL, true);
            fullScreen.putExtra("muezzin", currentMuezzin);
            fullScreen.putExtra("isCallback", isCallback);
            startActivity(fullScreen);
        } catch (Exception ignored) {}

        if ("direct_adhan".equals(ringBehavior)) {
            playAdhanAudio(currentMuezzin);
        } else {
            playPhoneRingtone();
            startCallVibration();
        }

        return START_NOT_STICKY;
    }

    private void ensureBypassDndAndFullAlarmVolume() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null && nm.isNotificationPolicyAccessGranted()) {
            try {
                int currentFilter = nm.getCurrentInterruptionFilter();
                if (currentFilter != NotificationManager.INTERRUPTION_FILTER_ALL) {
                    if (originalInterruptionFilter == -1) {
                        originalInterruptionFilter = currentFilter;
                    }
                    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL);
                    didOverrideDnd = true;
                }
            } catch (SecurityException ignored) {}
        }

        if (audioManager != null) {
            requestAlarmAudioFocus();
            try {
                if (originalAlarmVolume == -1) {
                    originalAlarmVolume = audioManager.getStreamVolume(AudioManager.STREAM_ALARM);
                }
                int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM);
                if (!isMuted && isSpeaker) {
                    audioManager.setStreamVolume(AudioManager.STREAM_ALARM, maxVol, 0);
                }
            } catch (SecurityException ignored) {}

            // Boost STREAM_RING too when DND access allows it so OEM Ringtone implementations are never muted
            if (nm != null && nm.isNotificationPolicyAccessGranted()) {
                try {
                    if (originalRingVolume == -1) {
                        originalRingVolume = audioManager.getStreamVolume(AudioManager.STREAM_RING);
                    }
                    int maxRing = audioManager.getStreamMaxVolume(AudioManager.STREAM_RING);
                    if (!isMuted && isSpeaker) {
                        audioManager.setStreamVolume(AudioManager.STREAM_RING, maxRing, 0);
                    }
                } catch (SecurityException ignored) {}
            }
        }
    }

    private void restoreDndAndAlarmVolume() {
        abandonAlarmAudioFocus();

        if (audioManager != null && originalAlarmVolume >= 0) {
            try {
                audioManager.setStreamVolume(AudioManager.STREAM_ALARM, originalAlarmVolume, 0);
            } catch (SecurityException ignored) {}
            originalAlarmVolume = -1;
        }

        if (audioManager != null && originalRingVolume >= 0) {
            try {
                audioManager.setStreamVolume(AudioManager.STREAM_RING, originalRingVolume, 0);
            } catch (SecurityException ignored) {}
            originalRingVolume = -1;
        }

        if (didOverrideDnd && originalInterruptionFilter != -1) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null && nm.isNotificationPolicyAccessGranted()) {
                try {
                    nm.setInterruptionFilter(originalInterruptionFilter);
                } catch (SecurityException ignored) {}
            }
            didOverrideDnd = false;
            originalInterruptionFilter = -1;
        }
    }

    private void requestAlarmAudioFocus() {
        if (audioManager == null) return;
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest == null) {
                audioFocusRequest = new AudioFocusRequest.Builder(
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE
                )
                    .setAudioAttributes(attrs)
                    .setWillPauseWhenDucked(false)
                    .build();
            }
            audioManager.requestAudioFocus(audioFocusRequest);
        } else {
            audioManager.requestAudioFocus(
                null,
                AudioManager.STREAM_ALARM,
                AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE
            );
        }
    }

    private void abandonAlarmAudioFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
                audioFocusRequest = null;
            }
        } else {
            audioManager.abandonAudioFocus(null);
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Fajr Incoming Wake Call",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Full-screen incoming Fajr call alerts over lock screen and Do Not Disturb");
            channel.setBypassDnd(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            channel.enableVibration(true);
            channel.setSound(null, null); // Service plays audio via USAGE_ALARM directly

            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildIncomingCallNotification(
        String callerName,
        String callerSubtitle,
        String muezzin,
        boolean isCallback
    ) {
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent fullScreenIntent = new Intent(this, MainActivity.class);
        fullScreenIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        fullScreenIntent.putExtra(EXTRA_INCOMING_CALL, true);
        fullScreenIntent.putExtra("muezzin", muezzin);
        fullScreenIntent.putExtra("isCallback", isCallback);
        PendingIntent fullScreenPi = PendingIntent.getActivity(this, 6001, fullScreenIntent, piFlags);

        Intent answerIntent = new Intent(this, MainActivity.class);
        answerIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        answerIntent.putExtra(EXTRA_INCOMING_CALL, true);
        answerIntent.putExtra(EXTRA_ANSWER_IMMEDIATELY, true);
        answerIntent.putExtra("muezzin", muezzin);
        answerIntent.putExtra("isCallback", isCallback);
        PendingIntent answerPi = PendingIntent.getActivity(this, 6002, answerIntent, piFlags);

        Intent declineIntent = new Intent(this, FajrCallService.class);
        declineIntent.setAction(ACTION_STOP_CALL);
        PendingIntent declinePi = PendingIntent.getService(this, 6003, declineIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle(callerName)
            .setContentText(callerSubtitle + " · Tap to answer")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setFullScreenIntent(fullScreenPi, true)
            .setContentIntent(fullScreenPi)
            .addAction(android.R.drawable.ic_menu_call, "Answer", answerPi)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePi)
            .build();
    }

    private void updateNotificationForConnectedCall() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return;

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 6004, openIntent, piFlags);

        Intent endIntent = new Intent(this, FajrCallService.class);
        endIntent.setAction(ACTION_STOP_CALL);
        PendingIntent endPi = PendingIntent.getService(this, 6005, endIntent, piFlags);

        Notification connected = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle(FajrAlarmStorage.getCallerName(this))
            .setContentText("Connected · Fajr Adhan Playing")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(openPi)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "End Call", endPi)
            .build();

        nm.notify(NOTIFICATION_ID, connected);
    }

    @SuppressWarnings("deprecation")
    private void acquireWakeLock() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;

        if (wakeLock == null) {
            wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "NidaaFajr::IncomingCallWakeLock"
            );
        }
        if (!wakeLock.isHeld()) {
            wakeLock.acquire(10 * 60 * 1000L);
        }

        try {
            if (screenWakeLock == null) {
                screenWakeLock = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                        | PowerManager.ACQUIRE_CAUSES_WAKEUP
                        | PowerManager.ON_AFTER_RELEASE,
                    "NidaaFajr::ScreenWakeLock"
                );
            }
            if (!screenWakeLock.isHeld()) {
                screenWakeLock.acquire(20_000L);
            }
        } catch (Exception ignored) {}
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {}
        }
        if (screenWakeLock != null && screenWakeLock.isHeld()) {
            try {
                screenWakeLock.release();
            } catch (Exception ignored) {}
        }
    }

    private void startCallVibration() {
        long[] pattern = new long[] { 0, 600, 400, 600, 1200 };
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            if (vm != null) {
                vibrator = vm.getDefaultVibrator();
            }
        } else {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        }
        if (vibrator != null && vibrator.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
            } else {
                vibrator.vibrate(pattern, 0);
            }
        }
    }

    private void stopVibration() {
        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {}
        }
    }

    private void playPhoneRingtone() {
        stopMediaPlayer();
        ringWatchdogMisses = 0;
        Uri ringtoneUri = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_RINGTONE);
        if (ringtoneUri == null) {
            ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        }
        if (ringtoneUri == null) {
            ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        }
        activeRingtoneUri = ringtoneUri;

        // Prefer Android's system Ringtone player first so user-chosen custom/OEM ringtones always play cleanly
        if (ringtoneUri != null) {
            try {
                Ringtone ringtone = RingtoneManager.getRingtone(this, ringtoneUri);
                if (ringtone != null) {
                    ringtone.setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    );
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        ringtone.setLooping(true);
                    }
                    systemRingtone = ringtone;
                    isRinging = true;
                    applyVolume();
                    ringtone.play();
                    applyVolume();
                    mainHandler.removeCallbacks(ringWatchdog);
                    mainHandler.postDelayed(ringWatchdog, 1200L);
                    return;
                }
            } catch (Exception ignored) {
                stopSystemRingtone();
            }
        }

        playRingtoneViaMediaPlayer(ringtoneUri);
    }

    private void playRingtoneViaMediaPlayer(@Nullable Uri preferredUri) {
        Uri[] candidates = new Uri[] {
            preferredUri,
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
        };
        for (Uri candidate : candidates) {
            if (candidate == null) continue;
            try {
                mediaPlayer = new MediaPlayer();
                mediaPlayer.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
                mediaPlayer.setDataSource(this, candidate);
                mediaPlayer.setLooping(true);
                mediaPlayer.prepare();
                isRinging = true;
                applyVolume();
                mediaPlayer.start();
                return;
            } catch (Exception ignored) {
                stopMediaPlayer();
            }
        }
        // Final fallback to Fajr Adhan if device has no accessible ringtone
        playAdhanAudio(currentMuezzin);
    }

    private void playAdhanAudio(String muezzin) {
        stopMediaPlayer();
        isRinging = false;
        int rawResId = R.raw.adhan_makkah;
        if ("madinah".equals(muezzin)) {
            rawResId = R.raw.adhan_madinah;
        } else if ("alaqsa".equals(muezzin) || "dawn_chime".equals(muezzin)) {
            rawResId = R.raw.adhan_fajr;
        }

        try {
            AssetFileDescriptor afd = getResources().openRawResourceFd(rawResId);
            if (afd == null) return;
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            );
            mediaPlayer.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            mediaPlayer.setLooping(false);
            mediaPlayer.prepare();
            applyVolume();
            mediaPlayer.start();
        } catch (Exception ignored) {}
    }

    private void applyVolume() {
        if (audioManager != null) {
            try {
                int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM);
                int targetStreamVol = isMuted ? 0 : (isSpeaker ? maxVol : Math.max(1, maxVol / 2));
                audioManager.setStreamVolume(AudioManager.STREAM_ALARM, targetStreamVol, 0);
            } catch (SecurityException ignored) {}
        }

        float vol = isMuted ? 0.0f : (isSpeaker ? 1.0f : 0.45f);
        if (systemRingtone != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                systemRingtone.setVolume(vol);
            } catch (Exception ignored) {}
        }
        if (mediaPlayer != null) {
            try {
                mediaPlayer.setVolume(vol, vol);
            } catch (Exception ignored) {}
        }
    }

    private void stopSystemRingtone() {
        isRinging = false;
        mainHandler.removeCallbacks(ringWatchdog);
        if (systemRingtone != null) {
            try {
                if (systemRingtone.isPlaying()) {
                    systemRingtone.stop();
                }
            } catch (Exception ignored) {}
            systemRingtone = null;
        }
    }

    private void stopMediaPlayer() {
        stopSystemRingtone();
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private void teardownCallResources() {
        stopMediaPlayer();
        stopVibration();
        restoreDndAndAlarmVolume();
        releaseWakeLock();
    }

    @Override
    public void onDestroy() {
        teardownCallResources();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
