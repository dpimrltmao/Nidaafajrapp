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
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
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

    private static final String CHANNEL_ID = "nidaa_fajr_incoming_call_v1";
    private static final int NOTIFICATION_ID = 5140;

    private PowerManager.WakeLock wakeLock;
    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private String currentMuezzin = "makkah";
    private boolean isMuted = false;
    private boolean isSpeaker = true;

    @Override
    public void onCreate() {
        super.onCreate();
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
            stopAudioAndVibration();
            releaseWakeLock();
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
            playAdhanAudio(currentMuezzin);
            return START_STICKY;
        }

        if (ACTION_MUTE.equals(action)) {
            isMuted = intent.getBooleanExtra("muted", false);
            applyVolume();
            return START_STICKY;
        }

        if (ACTION_SPEAKER.equals(action)) {
            isSpeaker = intent.getBooleanExtra("speaker", true);
            applyVolume();
            return START_STICKY;
        }

        // ACTION_START_CALL: Wake screen + launch Full-Screen Intent + start audio
        acquireWakeLock();

        String callerName = intent.getStringExtra("callerName");
        if (callerName == null) callerName = FajrAlarmStorage.getCallerName(this);

        String callerSubtitle = intent.getStringExtra("callerSubtitle");
        if (callerSubtitle == null) callerSubtitle = FajrAlarmStorage.getCallerSubtitle(this);

        String ringBehavior = intent.getStringExtra("ringBehavior");
        if (ringBehavior == null) ringBehavior = FajrAlarmStorage.getRingBehavior(this);

        String muezzin = intent.getStringExtra("muezzin");
        if (muezzin != null) currentMuezzin = muezzin;

        Notification notification = buildIncomingCallNotification(callerName, callerSubtitle, currentMuezzin);
        int serviceType = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            serviceType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, serviceType);

        // Bring MainActivity directly over lock screen
        Intent fullScreen = new Intent(this, MainActivity.class);
        fullScreen.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        fullScreen.putExtra(EXTRA_INCOMING_CALL, true);
        startActivity(fullScreen);

        if ("direct_adhan".equals(ringBehavior)) {
            playAdhanAudio(currentMuezzin);
        } else {
            playPhoneRingtone();
            startCallVibration();
        }

        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Fajr Incoming Wake Call",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Full-screen incoming Fajr call alerts over lock screen");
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
        String muezzin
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
        PendingIntent fullScreenPi = PendingIntent.getActivity(this, 6001, fullScreenIntent, piFlags);

        Intent answerIntent = new Intent(this, MainActivity.class);
        answerIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        answerIntent.putExtra(EXTRA_INCOMING_CALL, true);
        answerIntent.putExtra(EXTRA_ANSWER_IMMEDIATELY, true);
        answerIntent.putExtra("muezzin", muezzin);
        PendingIntent answerPi = PendingIntent.getActivity(this, 6002, answerIntent, piFlags);

        Intent declineIntent = new Intent(this, FajrCallService.class);
        declineIntent.setAction(ACTION_STOP_CALL);
        PendingIntent declinePi = PendingIntent.getService(this, 6003, declineIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle(callerName)
            .setContentText(callerSubtitle + " · Tap to answer")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setFullScreenIntent(fullScreenPi, true)
            .setContentIntent(fullScreenPi)
            .addAction(android.R.drawable.ic_menu_call, "Answer", answerPi)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePi)
            .build();
    }

    private void acquireWakeLock() {
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "NidaaFajr::IncomingCallWakeLock"
                );
            }
        }
        if (wakeLock != null && !wakeLock.isHeld()) {
            wakeLock.acquire(10 * 60 * 1000L);
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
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
        try {
            Uri ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            if (ringtoneUri == null) {
                ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            }
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
            mediaPlayer.setDataSource(this, ringtoneUri);
            mediaPlayer.setLooping(true);
            mediaPlayer.prepare();
            applyVolume();
            mediaPlayer.start();
        } catch (Exception e) {
            // Fallback directly to Fajr Adhan if device has no ringtone URI
            playAdhanAudio(currentMuezzin);
        }
    }

    private void playAdhanAudio(String muezzin) {
        stopMediaPlayer();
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
        if (mediaPlayer == null) return;
        float vol = isMuted ? 0.0f : (isSpeaker ? 1.0f : 0.45f);
        try {
            mediaPlayer.setVolume(vol, vol);
        } catch (Exception ignored) {}
    }

    private void stopMediaPlayer() {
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

    private void stopAudioAndVibration() {
        stopMediaPlayer();
        stopVibration();
    }

    @Override
    public void onDestroy() {
        stopAudioAndVibration();
        releaseWakeLock();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
