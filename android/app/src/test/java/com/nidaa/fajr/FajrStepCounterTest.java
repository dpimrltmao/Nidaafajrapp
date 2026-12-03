package com.nidaa.fajr;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class FajrStepCounterTest {
    @Test public void detectorOnlyCountsNewDistinctSteps() {
        FajrStepCounter counter = new FajrStepCounter(FajrStepCounter.Mode.DETECTOR, 100);
        assertFalse(counter.accept(99, 1));
        assertFalse(counter.accept(100, 1));
        assertFalse(counter.accept(101, Float.NaN));
        assertTrue(counter.accept(102, 1));
        assertFalse(counter.accept(102, 1));
        assertFalse(counter.accept(101, 1));
        assertFalse(counter.accept(103, 0));
        assertTrue(counter.accept(104, 1));
        assertEquals(2, counter.steps());
    }

    @Test public void cumulativeSensorSubtractsItsStartingTotalAndHandlesReset() {
        FajrStepCounter counter = new FajrStepCounter(FajrStepCounter.Mode.COUNTER, 100);
        assertFalse(counter.accept(99, 128));
        assertFalse(counter.accept(101, 140));
        assertEquals(0, counter.steps());
        assertTrue(counter.accept(102, 147));
        assertEquals(7, counter.steps());
        assertFalse(counter.accept(101, 149));
        assertFalse(counter.accept(103, 1));
        assertEquals(7, counter.steps());
        assertTrue(counter.accept(104, 9));
        assertEquals(FajrStepCounter.GOAL, counter.steps());
        assertFalse(counter.accept(105, 14));
    }

    @Test public void availabilityDistinguishesHardwareAndPermission() {
        assertEquals(FajrStepCounter.Availability.NO_SENSOR, FajrStepCounter.Availability.check(false, false));
        assertEquals(FajrStepCounter.Availability.NO_SENSOR, FajrStepCounter.Availability.check(false, true));
        assertEquals(FajrStepCounter.Availability.PERMISSION_REQUIRED, FajrStepCounter.Availability.check(true, false));
        assertEquals(FajrStepCounter.Availability.READY, FajrStepCounter.Availability.check(true, true));
    }
}
