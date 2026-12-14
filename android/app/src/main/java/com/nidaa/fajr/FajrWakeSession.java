package com.nidaa.fajr;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;

/** Wake-up progress lives in the service while the activity is away or being recreated. */
final class FajrWakeSession {
    enum Phase { RINGING, QUIZ, RECITATION, WALK, COMPLETE }
    enum Outcome { ANSWERED, CONFIRMED, MISSED }

    static final int SURAH_COUNT = 3;
    static final int RECITATIONS_PER_SURAH = 3;
    private static final long MIN_COUNT_INTERVAL_MS = 650;

    private Phase phase = Phase.RINGING;
    private final boolean recitationEnabled;
    private boolean answered;
    private boolean incorrect;
    private int recitations;
    private int surahIndex;
    private long lastRecitationMs;
    private FajrStepCounter counter;
    private final int first;
    private final int second;
    private final List<Integer> choices;

    FajrWakeSession(Random random) {
        this(random, true);
    }

    FajrWakeSession(Random random, boolean recitationEnabled) {
        this.recitationEnabled = recitationEnabled;
        first = 12 + random.nextInt(7);
        second = 6 + random.nextInt(8);
        int sum = first + second;
        List<Integer> options = new ArrayList<>();
        Collections.addAll(options, sum, sum - 2, sum + 1, sum + 3);
        Collections.shuffle(options, random);
        choices = Collections.unmodifiableList(options);
    }

    Phase phase() { return phase; }
    int first() { return first; }
    int second() { return second; }
    List<Integer> choices() { return choices; }
    boolean incorrect() { return incorrect; }
    int recitations() { return recitations; }
    int surahIndex() { return surahIndex; }
    int repetitions() { return recitations - surahIndex * RECITATIONS_PER_SURAH; }
    int steps() { return counter == null ? 0 : counter.steps(); }

    /** Returns true only for the initial transition that should start Adhan playback. */
    boolean beginAdhan(boolean pickedUp) {
        if (phase != Phase.RINGING) return false;
        answered = pickedUp;
        phase = pickedUp ? Phase.WALK : Phase.QUIZ;
        return true;
    }

    boolean select(int choice) {
        if (phase != Phase.QUIZ || !choices.contains(choice)) return false;
        incorrect = choice != first + second;
        if (incorrect) return false;
        phase = recitationEnabled ? Phase.RECITATION : Phase.WALK;
        return true;
    }

    boolean countRecitation(int expectedCount, long nowMs) {
        if (phase != Phase.RECITATION || expectedCount != recitations || repetitions() == RECITATIONS_PER_SURAH
                || (recitations > 0 && nowMs - lastRecitationMs < MIN_COUNT_INTERVAL_MS)) {
            return false;
        }
        lastRecitationMs = nowMs;
        recitations++;
        return true;
    }

    boolean advanceRecitation() {
        if (phase != Phase.RECITATION || repetitions() != RECITATIONS_PER_SURAH) return false;
        if (++surahIndex == SURAH_COUNT) phase = Phase.WALK;
        return true;
    }

    void startSteps(FajrStepCounter.Mode mode, long startedAtNanos) {
        if (phase == Phase.WALK && counter == null) counter = new FajrStepCounter(mode, startedAtNanos);
    }

    boolean stepEvent(long timestampNanos, float value) {
        if (phase != Phase.WALK || counter == null || !counter.accept(timestampNanos, value)) return false;
        if (counter.steps() == FajrStepCounter.GOAL) phase = Phase.COMPLETE;
        return true;
    }

    Outcome outcome() {
        if (phase != Phase.COMPLETE) return Outcome.MISSED;
        return answered ? Outcome.ANSWERED : Outcome.CONFIRMED;
    }
}
