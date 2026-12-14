package com.nidaa.fajr;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.util.Log;

import com.getcapacitor.JSObject;

/** Created after foreground promotion. Focus and volume are scoped to audible playback. */
final class WakeAudio implements AlarmVolume.Stream {
    private static final int ALARM = AudioManager.STREAM_ALARM;
    private static final int GAIN = AudioManager.AUDIOFOCUS_GAIN_TRANSIENT;
    private static final String TAG = "NidaaAlarm";
    private final AudioManager manager;
    private final AlarmVolume volume = new AlarmVolume(this);
    private final Handler handler;
    private final AudioManager.OnAudioFocusChangeListener listener;
    private final boolean maximum;
    private AudioFocusRequest request;
    private boolean focused;
    private boolean closed;
    private final Runnable monitor = new Runnable() {
        @Override public void run() {
            if (closed) return;
            volume.observe();
            handler.postDelayed(this, 500);
        }
    };

    WakeAudio(Context ctx, Handler handler, boolean maximum, Runnable lostFocus) {
        this.manager = ctx.getSystemService(AudioManager.class);
        this.handler = handler;
        this.maximum = maximum;
        this.listener = change -> {
            if (change < 0) handler.post(() -> { if (!closed) lostFocus.run(); });
        };
    }

    public int level() { return manager.getStreamVolume(ALARM); }
    public int max() { return manager.getStreamMaxVolume(ALARM); }
    public boolean fixed() { return manager.isVolumeFixed(); }
    public void set(int index) { manager.setStreamVolume(ALARM, index, 0); }

    @SuppressWarnings("deprecation")
    boolean start(AudioAttributes attributes) {
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                request = new AudioFocusRequest.Builder(GAIN).setAudioAttributes(attributes)
                    .setOnAudioFocusChangeListener(listener, handler).setWillPauseWhenDucked(true).build();
                focused = manager.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            } else {
                focused = manager.requestAudioFocus(listener, ALARM, GAIN) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            }
            if (focused) {
                checkLevel();
                if (maximum) handler.postDelayed(monitor, 500);
            }
        } catch (RuntimeException restricted) {
            Log.w(TAG, "Audio focus unavailable", restricted);
        }
        return focused;
    }

    void checkLevel() {
        int actual = volume.begin(maximum);
        try {
            Log.i(TAG, "Alarm stream " + actual + "/" + max() + ", maximum requested=" + maximum);
            if (actual <= 0 || (maximum && actual < max())) Log.w(TAG, "Alarm volume limited or unavailable");
        } catch (RuntimeException restricted) {
            Log.w(TAG, "Alarm volume unavailable");
        }
    }

    static void reportRoute(MediaPlayer player) {
        try {
            AudioDeviceInfo device = player.getRoutedDevice();
            Log.i(TAG, "Alarm output type " + (device == null ? "unknown" : device.getType()));
        } catch (RuntimeException unavailable) {
            Log.w(TAG, "Alarm route unavailable");
        }
    }

    @SuppressWarnings("deprecation")
    void close() {
        if (closed) return;
        closed = true;
        handler.removeCallbacks(monitor);
        volume.finish();
        if (!focused) return;
        try {
            if (Build.VERSION.SDK_INT >= 26) manager.abandonAudioFocusRequest(request);
            else manager.abandonAudioFocus(listener);
        } catch (RuntimeException restricted) {
            Log.w(TAG, "Could not abandon focus", restricted);
        }
    }

    static void status(Context context, JSObject result) {
        try {
            AudioManager audio = context.getSystemService(AudioManager.class);
            result.put("alarmLevel", audio.getStreamVolume(ALARM));
            result.put("alarmMax", audio.getStreamMaxVolume(ALARM));
            result.put("fixedVolume", audio.isVolumeFixed());
            result.put("interruptionFilter", context.getSystemService(NotificationManager.class)
                .getCurrentInterruptionFilter());
            boolean external = false;
            for (AudioDeviceInfo device : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                switch (device.getType()) {
                    case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
                        AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_BLE_SPEAKER,
                        AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET,
                        AudioDeviceInfo.TYPE_HEARING_AID, AudioDeviceInfo.TYPE_USB_HEADSET,
                        AudioDeviceInfo.TYPE_USB_DEVICE -> external = true;
                }
            }
            result.put("externalOutput", external);
        } catch (RuntimeException restricted) {
            result.put("volumeUnavailable", true);
        }
    }
}
