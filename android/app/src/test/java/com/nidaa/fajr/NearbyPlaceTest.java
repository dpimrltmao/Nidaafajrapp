package com.nidaa.fajr;

import java.io.BufferedReader;
import java.io.StringReader;
import org.junit.Test;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

public class NearbyPlaceTest {
    @Test public void labelsOnlyNearbyPlaces() throws Exception {
        String tsv = "1\tLondon\t\tGB\tUnited Kingdom\tENG\tEngland\t51.5074\t-0.1278\tEurope/London\n"
            + "2\tWarwick\t\tGB\tUnited Kingdom\tENG\tEngland\t52.2833\t-1.5833\tEurope/London";
        var local = new NearbyPlace();
        local.scan(new BufferedReader(new StringReader(tsv)), 52.18, -1.57);
        assertEquals(new NearbyPlace.Label("Warwick", "United Kingdom"), local.closest());
        var far = new NearbyPlace();
        far.scan(new BufferedReader(new StringReader(tsv)), 49, -1.57);
        assertNull(far.closest());
    }
}
