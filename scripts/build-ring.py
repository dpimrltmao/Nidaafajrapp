"""Synthesize Nidaa's offline triple ring. No third-party samples."""
import math
import struct
import wave

rate = 32000
frames = bytearray()
for i in range(3 * rate):
    t = i / rate
    sample = 0.
    for start in (0, 0.84, 1.68):
        seconds = t - start
        if 0 <= seconds < 0.65:
            # Short edge windows avoid clicks, with no gradual wake-up ramp.
            edge = min(1., seconds / .005, (.65 - seconds) / .008)
            phase = seconds * 2 * math.pi
            sample = edge * (.45 * math.sin(764 * phase) + .29 * math.sin(963 * phase)
                             + .13 * math.sin(1528 * phase))
    frames.extend(struct.pack('<h', round(32767 * sample)))

with wave.open('android/app/src/main/res/raw/fajr_ring.wav', 'wb') as output:
    output.setparams((1, 2, rate, 0, 'NONE', 'NONE'))
    output.writeframes(frames)
