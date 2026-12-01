package com.nidaa.fajr;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class FajrCallPluginTest {
    private static final long NOW = 1_796_250_000_000L;

    @Test public void acceptsEpochMillisecondsParsedAsLongForShortTests() {
        Long fiveSeconds = NOW + 5_000;
        Long tenSeconds = NOW + 10_000;
        assertEquals(fiveSeconds, FajrCallPlugin.readTestTrigger(fiveSeconds, NOW));
        assertEquals(tenSeconds, FajrCallPlugin.readTestTrigger(tenSeconds, NOW));
    }

    @Test public void rejectsExpiredOrInvalidTimestamps() {
        assertNull(FajrCallPlugin.readTestTrigger(NOW, NOW));
        assertNull(FajrCallPlugin.readTestTrigger(NOW + 49 * 3_600_000L, NOW));
        assertNull(FajrCallPlugin.readTestTrigger(NOW + 5_000.5, NOW));
        assertNull(FajrCallPlugin.readTestTrigger(Double.NaN, NOW));
        assertNull(FajrCallPlugin.readTestTrigger(Long.toString(NOW + 5_000), NOW));
    }
}
