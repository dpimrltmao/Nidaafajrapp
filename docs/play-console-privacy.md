# Nidaa Fajr Play Console declarations

These answers apply to Android 1.0.23 (version code 23, `com.nidaa.fajr`) with approximate location, local fonts, and the bundled privacy policy. Internal test version 1.0.21 (code 21, commit `cb35ae7ed05b8db513c4a65f848e8b5fa86d532d`) uses Google-hosted fonts.

## Data safety

| Field | Answer for build 23 | Evidence or condition |
|---|---|---|
| Does your app collect or share any of the required user data types? | **No**, for this build. | Google defines collection as transmission off-device. This build uses local assets, has no app backend or embedded tracking SDK, and keeps the following data on the phone. Confirm the set of builds covered by your Play listing before submitting a package-wide answer. |
| Location | **Do not select approximate or precise location as collected or shared** for build 23. | Optional Android geolocation is requested when the user taps Use approximate location. Coordinates are matched to a bundled city list and passed to the native alarm scheduler for local calculation. Users can choose a city manually. |
| Health and fitness | **Do not select Health info or Fitness info as collected or shared** for build 23. | The app uses a local Android step detector or counter during Walk to Wudu. Raw readings and counts are held in session memory. Recent real daily alarm outcomes and their timestamps are saved locally. |
| Personal info, app activity, device IDs and diagnostics | **Do not select these as collected or shared** for build 23. | Caller labels, alarm and reciter settings, and recent wake history stay on-device. The app does not implement accounts, advertising, analytics, a crash-reporting SDK, or an in-app support form. An email sent from the mail app is separate correspondence covered by the policy. |
| Is all collected data encrypted in transit? | **Skip if Play hides this after No.** | No app collection in build 23. The privacy-policy website must use HTTPS. |
| Account creation | **My app does not allow users to create an account**, if shown. | There is no Nidaa login. The testing invitation uses Google Play accounts independently of the app. |
| Deletion | **Explain local deletion in the privacy policy.** | Android Settings → Apps → Nidaa → Storage → Clear storage, or uninstall. Both reset alarm setup. There is no app account or developer database to delete. If Console asks about deletion requests for collected data, answer based on the final set of distributed builds and actual support process. |

### Confirm which versions Play covers

Google describes Data safety as one declaration across all versions currently distributed on Play. Its help page also exempts apps exclusively active on internal testing tracks. Version 21 requests Google Fonts CSS and font files from `fonts.googleapis.com` and `fonts.gstatic.com`. Google can receive the request IP address, browser headers, and referrer. Nidaa's code does not put coordinates, step data, or wake history in those requests. Do not use the build-23-only answer as a blanket package declaration while version 21 remains distributed without checking its scope. One option is to use build 23 on both tracks, then verify no older build is still offered. If retaining version 21, verify Google's handling and Play's applicable data types rather than assuming the requests qualify as ephemeral processing or a service-provider exception.

[Google Play Data safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469) · [Google Fonts privacy FAQ](https://developers.google.com/fonts/faq/privacy)

## Health apps declaration

| Field | Answer |
|---|---|
| Does the app offer health features or access health data to support another feature? | **Yes.** Walk to Wudu uses step data to support a wake-up alarm. |
| Which Health and fitness feature applies? | Select **Activity and Fitness** for the step-count feature. |
| Other health categories | Leave unselected for the audited build. It provides no medical services or advice, sleep-stage monitoring, or Health Connect integration. |
| Feature description, if requested | “Walk to Wudu uses Android’s on-device step sensor during a Fajr wake-up session. The app checks whether the user has reached 12 steps. Step readings stay on the device and are not stored as a separate step history.” |
| Privacy policy | Use the approved public HTTPS policy URL. The Android app links to its bundled copy in the footer. |

Google's Health declaration covers access to health data for a non-health feature even when the readings are processed locally. The feature declaration is separate from permissions and foreground service review.

[Google Play Health apps declaration guidance](https://support.google.com/googleplay/android-developer/answer/14738291)

## Other Play app-content prompts

- **Physical activity** is the Android runtime permission for the step sensor on supported Android versions. Users can end a wake-up session without a step confirmation when tracking is unavailable.
- **Foreground service types** are `mediaPlayback` for ringtone and Adhan and `health` for keeping the user-started step session active while the screen is off. If Play requests a declaration or recording, describe and show each use separately.
- **Full-screen intent** presents the scheduled Fajr alarm as an incoming-call-style screen on the lock screen when Android permits it. The app uses local notifications and does not place a telephone call. **Exact alarm access** schedules daily Fajr and Fast Fajr alarms. These permissions do not by themselves imply off-device collection.

- **Location** is optional. Build 23 requests only `ACCESS_COARSE_LOCATION` for a single location lookup when requested. Manual city selection remains available. Check for older active bundles if Play still flags precise location.
