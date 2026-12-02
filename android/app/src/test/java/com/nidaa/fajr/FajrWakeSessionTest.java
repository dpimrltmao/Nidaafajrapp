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

    @Test public void declineStartsAdhanOnceAndShowsOneQuestion() {
        assertTrue(session.beginAdhan(false));
        assertEquals(FajrWakeSession.Phase.QUIZ, session.phase());
        int sum = session.first() + session.second();
        List<Integer> choices = session.choices();
        assertEquals(4, new HashSet<>(choices).size());
        assertTrue(choices.contains(sum));
        assertFalse(session.beginAdhan(false));
        assertFalse(session.beginAdhan(true));
        session.showQuiz(); // Playback ended while the quiz was visible.
        assertEquals(choices, session.choices());
        assertEquals(FajrWakeSession.Phase.QUIZ, session.phase());
    }

    @Test public void wrongAnswerKeepsQuestionAndCorrectAnswerRecordsDeclineConfirmation() {
        session.beginAdhan(false);
        int sum = session.first() + session.second();
        assertFalse(session.select(sum - 2));
        assertTrue(session.incorrect());
        assertEquals(FajrWakeSession.Outcome.MISSED, session.outcome());
        assertTrue(session.select(sum));
        assertEquals(FajrWakeSession.Phase.COMPLETE, session.phase());
        assertEquals(FajrWakeSession.Outcome.CONFIRMED, session.outcome());
        assertFalse(session.select(sum));
    }

    @Test public void answeringRequiresEndOrAdhanCompletionBeforeQuiz() {
        assertTrue(session.beginAdhan(true));
        assertEquals(FajrWakeSession.Phase.ADHAN, session.phase());
        int sum = session.first() + session.second();
        assertFalse(session.select(sum));
        assertFalse(session.beginAdhan(true));
        session.showQuiz();
        session.showQuiz();
        assertEquals(FajrWakeSession.Phase.QUIZ, session.phase());
        assertTrue(session.select(sum));
        assertEquals(FajrWakeSession.Outcome.ANSWERED, session.outcome());
    }
}
