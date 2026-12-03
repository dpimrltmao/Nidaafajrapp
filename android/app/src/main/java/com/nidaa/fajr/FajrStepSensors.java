package com.nidaa.fajr;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.os.Build;

/** Uses Android's hardware step sensors without GPS or motion-data storage. */
final class FajrStepSensors {
    private FajrStepSensors() {}

    static Sensor find(SensorManager manager) {
        if (manager == null) return null;
        Sensor sensor = manager.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR, true);
        if (sensor == null) sensor = manager.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
        if (sensor == null) sensor = manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER, true);
        if (sensor == null) sensor = manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        return sensor;
    }

    static FajrStepCounter.Availability availability(Context context, Sensor sensor) {
        boolean permitted = Build.VERSION.SDK_INT < 29
            || context.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
        return FajrStepCounter.Availability.check(sensor != null, permitted);
    }
}
