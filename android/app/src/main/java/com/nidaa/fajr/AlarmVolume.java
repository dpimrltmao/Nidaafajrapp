package com.nidaa.fajr;

/** Tracks one playback session. Never write to any stream except the alarm stream. */
final class AlarmVolume {
    interface Stream {
        int level();
        int max();
        boolean fixed();
        void set(int level);
    }

    private final Stream stream;
    private int before = -1;
    private int applied = -1;
    private boolean started;
    private boolean restore;

    AlarmVolume(Stream stream) { this.stream = stream; }

    /** Called once when ringing starts and again on the switch to the Adhan. */
    int begin(boolean authorized) {
        if (started) return observe();
        started = true;
        try {
            before = stream.level();
            int limit = stream.max();
            if (authorized && !stream.fixed() && before >= 0 && before < limit) {
                stream.set(limit);
                applied = stream.level();
                restore = applied > before;
                return applied;
            }
            return before;
        } catch (RuntimeException restricted) {
            return observe();
        }
    }

    int observe() {
        try {
            int level = stream.level();
            if (level != applied) restore = false;
            return level;
        } catch (RuntimeException restricted) { return -1; }
    }

    void finish() {
        if (!restore) return;
        restore = false;
        try {
            if (!stream.fixed() && stream.level() == applied) stream.set(before);
        } catch (RuntimeException restricted) {
            // System policy may change mid-call. Never retry or override a restriction.
        }
    }
}
