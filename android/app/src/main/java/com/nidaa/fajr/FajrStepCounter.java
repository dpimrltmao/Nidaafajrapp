package com.nidaa.fajr;

/** Counts events from one sensor registration in elapsed-realtime order. */
final class FajrStepCounter {
    static final int GOAL = 12;
    enum Mode { DETECTOR, COUNTER }
    enum Availability {
        READY, NO_SENSOR, PERMISSION_REQUIRED, UNAVAILABLE;

        static Availability check(boolean hasSensor, boolean permitted) {
            if (!hasSensor) return NO_SENSOR;
            return permitted ? READY : PERMISSION_REQUIRED;
        }
    }

    private final Mode mode;
    private long lastEventNanos;
    private long lastTotal = -1;
    private int steps;

    FajrStepCounter(Mode mode, long startedAtNanos) {
        this.mode = mode;
        lastEventNanos = startedAtNanos;
    }

    int steps() { return steps; }

    boolean accept(long timestampNanos, float value) {
        if (steps == GOAL || timestampNanos <= lastEventNanos || !Float.isFinite(value) || value < 0) {
            return false;
        }
        lastEventNanos = timestampNanos;
        long increase;
        if (mode == Mode.DETECTOR) {
            if (value != 1f) return false;
            increase = 1;
        } else {
            long total = (long) value;
            increase = lastTotal < 0 || total < lastTotal ? 0 : total - lastTotal;
            lastTotal = total;
        }
        if (increase == 0) return false;
        steps += (int) Math.min(increase, GOAL - steps);
        return true;
    }
}
