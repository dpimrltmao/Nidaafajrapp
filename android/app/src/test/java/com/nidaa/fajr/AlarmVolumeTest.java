package com.nidaa.fajr;

import org.junit.Test;
import static org.junit.Assert.*;

public class AlarmVolumeTest {
    static class Stream implements AlarmVolume.Stream {
        int value = 1, limit = 7, writes;
        boolean fixed, restricted;
        public int level() { return value; }
        public int max() { return 7; }
        public boolean fixed() { return fixed; }
        public void set(int next) {
            writes++;
            if (restricted) throw new SecurityException();
            value = Math.min(next, limit);
        }
    }
    private final Stream stream = new Stream();
    private final AlarmVolume volume = new AlarmVolume(stream);

    @Test public void maxAtRingAndAdhanRestoresOnce() {
        assertEquals(7, volume.begin(true));
        assertEquals(7, volume.begin(true));
        assertEquals(1, stream.writes);
        volume.finish();
        volume.finish();
        assertEquals(1, stream.value);
        assertEquals(2, stream.writes);
    }
    @Test public void noOptInDoesNotWrite() {
        assertEquals(1, volume.begin(false));
        volume.finish();
        assertEquals(0, stream.writes);
    }
    @Test public void leaveHardwareChangesAloneEvenWhenUserReturnsToMax() {
        volume.begin(true);
        stream.value = 3;
        assertEquals(3, volume.begin(true));
        stream.value = 7;
        volume.finish();
        assertEquals(7, stream.value);
        assertEquals(1, stream.writes);
    }
    @Test public void intentionalChangeImmediatelyBeforeStopSurvives() {
        volume.begin(true);
        stream.value = 2;
        volume.finish();
        assertEquals(2, stream.value);
    }
    @Test public void readsBackPolicyCapAndRestoresMutedVolume() {
        stream.value = 0;
        stream.limit = 4;
        assertEquals(4, volume.begin(true));
        volume.finish();
        assertEquals(0, stream.value);
    }
    @Test public void fixedDevicesAreReadOnly() {
        stream.fixed = true;
        assertEquals(1, volume.begin(true));
        volume.finish();
        assertEquals(0, stream.writes);
    }
    @Test public void deniedWriteDoesNotCrashOrRetry() {
        stream.restricted = true;
        assertEquals(1, volume.begin(true));
        assertEquals(1, volume.begin(true));
        volume.finish();
        assertEquals(1, stream.writes);
    }
}
