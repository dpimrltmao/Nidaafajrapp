# Wake audio audit

## Included recording

[Eid al-Fitr Fajr azan at Malmö Mosque, 19 August 2012](https://commons.wikimedia.org/?curid=69511708) by [Islamic Center Malmö](https://www.youtube.com/watch?v=0IHfm4Y82xA), licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The Commons page records a YouTube license review. Attribution, source, license and edits are also in the Muezzin screen and MP3 tags. The app identifies the recording by mosque. It makes no claim about the identity of the caller.

On 14 December 2026 the owner confirmed by listening to the source that the full Fajr Adhan includes **الصلاة خير من النوم** twice, around 03:08 and 03:17. Automated Arabic transcriptions were inconsistent on the final word. The listening confirmation is the evidence for the wording. The recording continues through the closing takbirs and final testimony. The 237-second excerpt ends before the subsequent speech. It has no internal cuts, retiming or added speech.

* Source WebM SHA-256 `899a3325aafb03e09381b3e40149e88d06b00b40ce2b1eeb09d63e594c9c1742`
* Excerpt MP3 SHA-256 `e6735b2be6baa0cc0a3cd9b453c547371b6f45df6bb7b2a40eba6f2489e14dd1`
* FFmpeg conversion took 0–237 s, mixed to mono, applied −1 dB and encoded with libmp3lame at 112 kb/s. Decoded EBU R128 measurement was −15.3 LUFS integrated, −1.3 dBTP. No digital peak overload measured. This does not measure a phone speaker.

The web player and native MediaPlayer open the same MP3. Run `npm run cap:sync` before building Android. Old generated web files have been removed from version control to prevent accidental packaging of obsolete recordings. The native service uses the uncompressed APK asset directly. All legacy voice IDs migrate to `malmo`. The old `dawn_chime` preference enables gentle start unless Maximum Wake-Up Volume is enabled. A pre-Fajr lead time selects one earlier reminder without announcing Fajr. Choose At Fajr for the prayer-time call.

## Removed recordings

The three copies of each old MP3 in web, generated assets and Android resources had identical hashes. No documented redistribution grant was found. The transcripts below are screening evidence only.

| Original file | Duration | LUFS / dBTP | Evidence |
| --- | --- | --- | --- |
| adhan-fajr.mp3 | 147.30 s | −21.8 / −4.1 | One dawn phrase in a 21-second transcript segment. Count unresolved. Both alaqsa and dawn_chime used this file. |
| adhan-madinah.mp3 | 183.54 s | −9.5 / −2.7 | Transcript went from the calls to success to the closing takbirs. Two dawn phrases unverified. |
| adhan-makkah.mp3 | 154.07 s | −9.3 / −2.6 | No reliable two-phrase transcript. No verified attribution. |

The other candidates reviewed were a 21-second Internet Archive clip and a Doha recording bearing a Public Domain Mark without a clear grant from the recordist. Neither was included. Additional distinct muezzins remain outstanding.

## Ringtone

The original three-second fallback measured −10.1 LUFS / −0.9 dBTP over four loops. The original synthesis in `scripts/build-ring.py` produces three bursts with short click-prevention windows. Four loops measured −9.6 LUFS / −2.0 dBTP. Maximum mode chooses this file directly. Normal mode still prefers the selected phone ringtone with the bundled fallback. An opt-in level change applies only to STREAM_ALARM while playback owns focus. An observed hardware change prevents restoration. Abrupt process termination can prevent cleanup.
