package com.nidaa.fajr;

import android.content.res.AssetManager;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

final class NearbyPlace {
    record Label(String name, String country) {}

    private double distanceKm = 30;
    private Label closest;

    static Label find(AssetManager assets, double latitude, double longitude) throws IOException {
        var search = new NearbyPlace();
        for (String asset : assets.list("public/places")) {
            if (!asset.endsWith(".tsv")) continue;
            try (var rows = new BufferedReader(new InputStreamReader(
                    assets.open("public/places/" + asset), StandardCharsets.UTF_8))) {
                search.scan(rows, latitude, longitude);
            }
        }
        return search.closest;
    }

    void scan(BufferedReader rows, double latitude, double longitude) throws IOException {
        for (String row; (row = rows.readLine()) != null;) {
            var fields = row.split("\t", 10);
            if (fields.length != 10) continue;
            try {
                double lat = Double.parseDouble(fields[7]);
                // A 30 km circle never spans more than 0.3 degrees of latitude.
                if (Math.abs(lat - latitude) > 0.3) continue;
                double lon = Double.parseDouble(fields[8]);
                if (!PrayerLocation.valid(lat, lon, "UTC")) continue;
                double dLat = Math.toRadians(lat - latitude);
                double dLon = Math.toRadians(lon - longitude);
                double h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(Math.toRadians(latitude))
                    * Math.cos(Math.toRadians(lat)) * Math.pow(Math.sin(dLon / 2), 2);
                double km = 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, h)));
                if (km < distanceKm) {
                    distanceKm = km;
                    closest = new Label(fields[1], fields[4].replaceFirst("^The ", ""));
                }
            } catch (NumberFormatException ignored) {
                // Skip malformed records. Coordinates still work without a display label.
            }
        }
    }

    Label closest() { return closest; }
}
