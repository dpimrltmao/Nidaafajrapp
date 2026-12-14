# Offline places

[GeoNames](https://www.geonames.org/) city and administrative data are redistributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app uses a filtered and reformatted copy with population ordering, regional labels and initial-letter files. Android search reads bundled assets. Automatic location asks the Android location providers and Google Play services to get an approximate fix. The nearby place name comes from the bundled directory and is a display label only. Nidaa uses the returned coordinates and the confirmed time zone for prayer times. Where the directory has no place within 30 km, the picker shows “Current area”.

The snapshot has 172,403 distinct IDs. Rebuild from the [GeoNames export](https://download.geonames.org/export/dump/) with `python3 scripts/build-places.py cities1000.zip countryInfo.txt admin1CodesASCII.txt`. Exports change regularly. The release inputs have these SHA-256 digests.

| Input | SHA-256 |
| --- | --- |
| cities1000.zip | e5b0046d6272e81a0a20b16e4157166f0033972677417fe8891acabf81af9b58 |
| countryInfo.txt | 79f8f59ea01cbb40438bf1856dd6c2ff201f03f8fc72d0530b2646aaf603ef04 |
| admin1CodesASCII.txt | 2e4867f5397acb056ea26377601b57af37cb4c81399770225018e9e439e91ad3 |

The device zone is an editable suggestion for coordinate entry. Users must check it, particularly near borders and while travelling. A chosen place stays pinned until changed. Legacy New York coordinates exactly match a previously auto-saved placeholder, so the app keeps the selection for confirmation and suspends daily calls. All other valid v1 places retain their coordinates. Reconfirm and re-enable if prompted.

Automatic calculation uses a regional starting method when the user confirms a location. The current mapping suggests Dubai Awqaf in the UAE, Umm al-Qura in Saudi Arabia, the Egyptian General Authority in Egypt, Karachi in Pakistan and ISNA in the United States and Canada. Other areas use Muslim World League as a starting point. Methods can vary between local timetables. A manual selection stays in effect when the location changes. Existing saved selections from versions without an Automatic setting migrate as manual. Select Automatic to opt in.

The 120 shared solar fixtures freeze TypeScript results for comparison with the independent Java implementation. They test parity, not agreement with any local authority. The inherited high-latitude rule uses one seventh of the night when the requested angle is unreachable. Polar sunrise/sunset substitutions are estimates. Select the appropriate local method and compare the displayed times to a trusted timetable.
