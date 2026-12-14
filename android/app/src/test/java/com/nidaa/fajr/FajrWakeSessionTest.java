package com.nidaa.fajr;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.HashSet;
import java.util.List;
import java.util.Random;
import org.junit.Test;

public class FajrWakeSessionTest {
    private final FajrWakeSession session = new FajrWakeSession(new Random(14));

    @Test public void oldSelectionsKeepDefaultsAndMigrateGentleToSeparateFlag() {
        for (String old : new String[]{"makkah", "madinah", "alaqsa", "dawn_chime", "unknown"}) {
            var voice = new FajrAlarmStorage.Voice("Fajr", "Adhan", old);
            assertTrue(voice.recitation());
            assertFalse(voice.maximum());
            assertEquals("dawn_chime".equals(old), voice.gentle());
            assertEquals("malmo", voice.muezzin());
        }
    }

    @Test public void recitationOffStillRequiresCorrectMathAndAllSteps() {
        FajrWakeSession off = new FajrWakeSession(new Random(14), false);
        assertTrue(off.beginAdhan(false));
        assertFalse(off.select(off.first() + off.second() - 2));
        assertEquals(FajrWakeSession.Phase.QUIZ, off.phase());
        assertTrue(off.select(off.first() + off.second()));
        assertEquals(FajrWakeSession.Phase.WALK, off.phase());
        assertFalse(off.advanceRecitation());
        off.startSteps(FajrStepCounter.Mode.DETECTOR, 100);
        for (int n = 1; n <= FajrStepCounter.GOAL; n++) {
            assertEquals(FajrWakeSession.Outcome.MISSED, off.outcome());
            assertTrue(off.stepEvent(100 + n, 1));
        }
        assertEquals(FajrWakeSession.Outcome.CONFIRMED, off.outcome());
        FajrWakeSession answered = new FajrWakeSession(new Random(14), false);
        assertTrue(answered.beginAdhan(true));
        assertEquals(FajrWakeSession.Phase.WALK, answered.phase());
    }

    @Test public void answerStartsAdhanOnceAndOpensWalkDirectly() {
        assertTrue(session.beginAdhan(true));
        assertEquals(FajrWakeSession.Phase.WALK, session.phase());
        assertFalse(session.beginAdhan(true));
        assertFalse(session.beginAdhan(false));
        assertFalse(session.select(correctAnswer()));
        assertFalse(session.countRecitation(0, 1_000));
        assertEquals(FajrWakeSession.Outcome.MISSED, session.outcome());
        completeWalk();
        assertEquals(FajrWakeSession.Outcome.ANSWERED, session.outcome());
    }

    @Test public void declineKeepsOneQuestionAndRequiresRecitationAndWalking() {
        assertTrue(session.beginAdhan(false));
        assertEquals(FajrWakeSession.Phase.QUIZ, session.phase());
        assertFalse(session.beginAdhan(false));
        assertFalse(session.beginAdhan(true));
        List<Integer> choices = session.choices();
        assertEquals(4, new HashSet<>(choices).size());
        assertTrue(choices.contains(correctAnswer()));

        assertFalse(session.select(correctAnswer() - 2));
        assertTrue(session.incorrect());
        assertEquals(choices, session.choices());
        assertEquals(FajrWakeSession.Phase.QUIZ, session.phase());
        assertTrue(session.select(correctAnswer()));
        assertEquals(FajrWakeSession.Phase.RECITATION, session.phase());
        assertFalse(session.select(correctAnswer()));
        session.startSteps(FajrStepCounter.Mode.DETECTOR, 10);
        assertFalse(session.stepEvent(11, 1));

        for (int surah = 0; surah < FajrWakeSession.SURAH_COUNT; surah++) {
            assertEquals(surah, session.surahIndex());
            assertEquals(0, session.repetitions());
            assertFalse(session.advanceRecitation());
            for (int repetition = 0; repetition < FajrWakeSession.RECITATIONS_PER_SURAH; repetition++) {
                int expected = surah * FajrWakeSession.RECITATIONS_PER_SURAH + repetition;
                long now = expected * 1_000L;
                assertTrue(session.countRecitation(expected, now));
                assertEquals(surah, session.surahIndex());
                assertEquals(repetition + 1, session.repetitions());
                assertEquals(expected + 1, session.recitations());
                assertFalse(session.countRecitation(expected, now));
                assertFalse(session.countRecitation(expected + 1, now + 100));
                assertEquals(surah, session.surahIndex());
                assertEquals(repetition + 1, session.repetitions());
            }
            assertFalse(session.countRecitation(session.recitations(), 50_000));
            assertTrue(session.advanceRecitation());
            assertFalse(session.advanceRecitation());
        }
        assertEquals(FajrWakeSession.Phase.WALK, session.phase());
        assertFalse(session.stepEvent(99, 1));
        assertEquals(FajrWakeSession.Outcome.MISSED, session.outcome());
        completeWalk();
        assertEquals(FajrWakeSession.Outcome.CONFIRMED, session.outcome());
    }

    @Test public void walkResumesAtTheSameCountEvenIfStartingIsRepeated() {
        session.beginAdhan(true);
        session.startSteps(FajrStepCounter.Mode.DETECTOR, 100);
        assertTrue(session.stepEvent(101, 1));
        session.startSteps(FajrStepCounter.Mode.DETECTOR, 200);
        assertEquals(1, session.steps());
        assertTrue(session.stepEvent(201, 1));
        assertEquals(2, session.steps());
    }

    @Test public void unavailableStepTrackingCannotConfirmWakeUp() {
        session.beginAdhan(true);
        assertFalse(session.stepEvent(200, 1));
        assertEquals(0, session.steps());
        assertEquals(FajrWakeSession.Outcome.MISSED, session.outcome());
    }

    @Test public void testAndPracticeOutcomesNeverAccessWakeHistory() {
        // Practice and Test Call both dispatch through the native TEST slot.
        FajrAlarmStorage.Alarm test = new FajrAlarmStorage.Alarm(
            "test", FajrAlarmStorage.TEST, 0, "",
            new FajrAlarmStorage.Voice("Fajr", "Adhan", "makkah"), false);
        for (FajrWakeSession.Outcome outcome : FajrWakeSession.Outcome.values()) {
            FajrAlarmStorage.recordOutcome(null, test, outcome);
        }
    }

    private int correctAnswer() {
        return session.first() + session.second();
    }

    private void completeWalk() {
        session.startSteps(FajrStepCounter.Mode.DETECTOR, 100);
        for (int step = 1; step < FajrStepCounter.GOAL; step++) {
            assertTrue(session.stepEvent(100 + step, 1));
            assertFalse(session.stepEvent(100 + step, 1));
        }
        assertEquals(FajrWakeSession.Phase.WALK, session.phase());
        assertEquals(FajrWakeSession.Outcome.MISSED, session.outcome());
        assertTrue(session.stepEvent(100 + FajrStepCounter.GOAL, 1));
        assertEquals(FajrStepCounter.GOAL, session.steps());
        assertEquals(FajrWakeSession.Phase.COMPLETE, session.phase());
        assertFalse(session.stepEvent(113, 1));
    }
}
