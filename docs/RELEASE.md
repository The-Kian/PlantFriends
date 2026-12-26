# Releasing and rolling back

Four things ship separately: the Android app, the iOS app, the Cloud Functions and the
Firestore rules.

## Backend (functions and rules)

Merging to `main` deploys by itself. When CI passes on `main`, **Deploy on
merge** (`.github/workflows/deploy.yml`) deploys:

- all Cloud Functions, if anything under `functions/` changed;
- `firestore.rules`, if it changed.

It compares with the last push whose CI passed, so if a push's CI failed, the
next green push deploys both. Watch it under Actions → **Deploy on merge**.

Before merging a change that the current app can't handle (for example a
rule that rejects what old builds write), ship the app first and wait until
every tester has it.

### App Check enforcement

Functions reject calls without an App Check token only when
`ENFORCE_APP_CHECK=true` in `functions/.env`. Change it in a pull request and
merge; the deploy picks it up. Turn it on only once every tester has a build
with App Check. Firestore enforcement is turned on in the Firebase console
(App Check → APIs → Cloud Firestore → Enforce).

### Roll back functions

1. Find the last good commit on `main` (its SHA or a tag).
2. Actions → **Deploy Cloud Functions** → Run workflow. Enter the functions
   (for example `searchPlants,deleteAccount,onPlantWritten`) and the good ref.
3. Revert the bad commit on `main` in a pull request, so the next merge
   doesn't deploy it again.

### Roll back rules

1. Actions → **Deploy Firestore rules** → Run workflow with the good ref.
2. Revert the bad commit on `main` in a pull request.

The Firebase console (Firestore → Rules) also keeps the history of published
rules, and can republish an older version straight away.

## Android app

### Release

1. Bump nothing: `eas.json` uses the remote app version with
   `autoIncrement`, so each production build gets a new version code. Change
   `version` in `app.config.js` for a new user-facing version.
2. Build: `eas build --platform android --profile production`.
3. Submit to the internal track: `eas submit --platform android --profile production`
   (needs `secrets/play-service-account.json`, which isn't in git).
4. In Play Console, promote the release from internal testing to the next
   track, with a staged rollout (for example 20%) for production.

Test builds for testers come from the **Build Android test app** workflow
(see `docs/ci-builds.md`).

### Roll back the app

Play doesn't let you go back to a lower version code.

1. Play Console → the release → **Halt rollout**. Nobody new gets it;
   people who already updated keep it.
2. Fix forward: revert the change on `main`, build again (it gets a higher
   version code) and release that.

If the problem is on the server side, roll back functions or rules instead;
that takes effect in minutes and needs nothing on the phones.

## iOS app

No Mac is needed: EAS builds in the cloud, and `eas-cli` runs on Windows.
The bundle ID is `com.thekian.plantfriends`. The build number comes from EAS
(`appVersionSource: remote`, `autoIncrement`), like Android's version code.

### Set up once

1. **Apple Developer Program.** Enrol at developer.apple.com (yearly fee).
   Note the Team ID (Membership details).
2. **Signing and push credentials.** Run
   `npx eas-cli credentials --platform ios`, sign in with your Apple ID and
   let EAS create the distribution certificate, the provisioning profile and
   an APNs push key. EAS also registers the bundle ID and turns on its
   capabilities (Sign in with Apple, push, App Attest) from the entitlements
   in `app.config.js`.
3. **App Store Connect API key**, so builds and submissions run without your
   Apple ID: App Store Connect → Users and Access → Integrations → App Store
   Connect API → generate a key with the App Manager role. In the same
   `eas credentials` menu choose App Store Connect API key → add it.
4. **App record.** App Store Connect → Apps → + → New App: iOS, name
   "Plant Friends", bundle ID `com.thekian.plantfriends`, SKU `plantfriends`.
   Copy its Apple ID (a number, under App Information) into
   `submit.production.ios.ascAppId` in `eas.json`.
5. **Firebase console.**
   - Authentication → Sign-in method → Apple: enabled, with the Services ID,
     Team ID, Key ID and private key from a Sign in with Apple key. Firebase
     needs the key to revoke Apple tokens when someone deletes their account,
     which App Review checks.
   - App Check → Apps → the iOS app: register **App Attest** and
     **DeviceCheck** (DeviceCheck needs a DeviceCheck key and the Team ID).
   - Push needs nothing in Firebase: pushes go through Expo's push service,
     which uses the APNs key from step 2.

### Release

1. Build: `eas build --platform ios --profile production`.
2. Submit to TestFlight: `eas submit --platform ios --profile production`
   (picks the latest build). Install it from the TestFlight app and run
   `docs/TEST_SCRIPT.md` on a real iPhone, including Sign in with Apple,
   Google sign-in, a watering reminder and Delete account.
3. In App Store Connect, fill in the listing from `docs/STORE_LISTING.md`,
   pick the build, and **Submit for Review**. Choose manual release if you
   want to pick the day it goes live.

### Screenshots without an iPhone

`eas build --platform ios --profile simulator` makes a simulator build. Run
it in the iOS Simulator (or Expo's hosted simulator) as an iPhone 16/17 Pro
Max and take the screenshots from `docs/STORE_LISTING.md`; they come out at
1320 × 2868.

### Roll back the app

App Store Connect can't go back to an older build either. Remove the version
from sale only in an emergency; otherwise fix forward with a new build and
ask for an expedited review if it's urgent. Server-side problems are rolled
back as above.
