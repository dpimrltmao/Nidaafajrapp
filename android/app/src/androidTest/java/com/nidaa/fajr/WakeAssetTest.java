package com.nidaa.fajr;

import static org.junit.Assert.*;
import android.media.MediaPlayer;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class WakeAssetTest {
    @Test public void opensOfflineAdhanThroughNativeFileDescriptor() throws Exception {
        verifyRecording("malmo", 237_000);
        verifyRecording("bodufolhudhoo", 284_590);
    }

    private void verifyRecording(String id, int durationMs) throws Exception {
        var context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        MediaPlayer player = new MediaPlayer();
        try (var file = context.getAssets().openFd("public/audio/" + id + ".mp3")) {
            player.setDataSource(file.getFileDescriptor(), file.getStartOffset(), file.getLength());
            player.prepare();
            assertTrue(Math.abs(durationMs - player.getDuration()) < 500);
        } finally {
            player.release();
        }
    }
}
