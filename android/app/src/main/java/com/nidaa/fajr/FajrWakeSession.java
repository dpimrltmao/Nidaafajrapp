package com.nidaa.fajr;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;

/** One session owns the question, including while its activity is away or being recreated. */
final class FajrWakeSession {
    enum Phase { RINGING, ADHAN, QUIZ, COMPLETE }
    enum Outcome { ANSWERED, CONFIRMED, MISSED }

    private Phase phase = Phase.RINGING;
    private boolean answered;
    private boolean incorrect;
    private final int first;
    private final int second;
    private final List<Integer> choices;

    FajrWakeSession(Random random) {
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

    /** Returns true only for the initial transition that should start Adhan playback. */
    boolean beginAdhan(boolean pickedUp) {
        if (phase != Phase.RINGING) return false;
        answered = pickedUp;
        phase = pickedUp ? Phase.ADHAN : Phase.QUIZ;
        return true;
    }

    void showQuiz() {
        if (phase == Phase.ADHAN) phase = Phase.QUIZ;
    }

    boolean select(int choice) {
        if (phase != Phase.QUIZ || !choices.contains(choice)) return false;
        incorrect = choice != first + second;
        if (incorrect) return false;
        phase = Phase.COMPLETE;
        return true;
    }

    Outcome outcome() {
        if (phase != Phase.COMPLETE) return Outcome.MISSED;
        return answered ? Outcome.ANSWERED : Outcome.CONFIRMED;
    }
}
