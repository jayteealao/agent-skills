---
template-kind: android-play
---

# Seed values

```yaml
ship-meaning: publish
ship-environments:
  - { name: internal,   auto-promote: true }
  - { name: closed,     auto-promote: false }
  - { name: production, auto-promote: false }
ship-cadence: release-train

version-scheme: semver
version-source-of-truth:
  - { path: app/build.gradle.kts, field: android.defaultConfig.versionName }
  - { path: app/build.gradle.kts, field: android.defaultConfig.versionCode }   # an integer that only goes up
version-bump-rule: manual
version-bump-cmd: ""
prerelease-suffix: none
post-release-version: none
post-release-version-cmd: ""

ci-pipeline:
  pre-merge-checks: [assembleDebug, testDebugUnitTest, lint]
  release-trigger: tag-on-main
  release-workflow-file: ".github/workflows/release.yml"
  release-jobs: [build-bundle, sign, upload-internal]
  publish-dry-run-cmd: "./gradlew bundleRelease"
  publish-cmd: "fastlane supply --aab app/build/outputs/bundle/release/app-release.aab --track internal"
  required-secrets:
    - { name: UPLOAD_KEYSTORE_BASE64,   purpose: "The upload key (Play App Signing holds the app signing key)" }
    - { name: UPLOAD_KEYSTORE_PASSWORD, purpose: "The password of the upload keystore" }
    - { name: UPLOAD_KEY_ALIAS,         purpose: "The alias of the upload key" }
    - { name: UPLOAD_KEY_PASSWORD,      purpose: "The password of the upload key" }
    - { name: PLAY_SERVICE_ACCOUNT_JSON, purpose: "A Play Console service account with release rights" }
  secrets-staleness-threshold-days: 365

post-publish-checks:
  - kind: store-track
    cmd: "fastlane run google_play_track_version_codes track:internal"
    expect: "the new versionCode is on the track"
propagation-window-min-minutes: 10
propagation-window-max-minutes: 4320   # the review of a production release can take up to 3 days
poll-interval-seconds: 600

rollout-strategy: staged
rollout-stages: ["internal", "closed", "production 1%", "production 10%", "production 50%", "production 100%"]
rollback-mechanism: halt-rollout
rollback-time-estimate-min: 10
rollback-cmd: "fastlane supply --track production --rollout 0 --version_code <code>"   # halts the staged rollout
rollback-verify-cmd: "fastlane run google_play_track_rollout_percentages track:production"
prior-artifact-retention: "every uploaded bundle stays in the Play Console"
irreversible-steps: ["a versionCode, once uploaded, cannot be used again", "a release at 100% cannot be pulled back: ship a fix with a higher versionCode"]
db-migrations-reversible: n/a

recovery-playbooks:
  - id: crash-spike
    triggers: ["crash rate", "ANR rate", "vitals"]
    steps:
      - "Halt the staged rollout in the Play Console, or with the rollback command"
      - "Read the crash clusters of the new versionCode in Android vitals or the crash tool"
      - "Fix on a branch, raise versionCode, and start again at internal"
  - id: review-rejected
    triggers: ["rejected", "policy", "Play Console"]
    steps:
      - "Read the policy that the rejection names"
      - "Fix the listing, the permission or the code; upload a new versionCode"

announcement:
  channels: ["#releases"]
  template-path: ".ai/release-announcement-template.md"

additional-contracts:
  - id: mobile-app-store
    purpose: "Play Store tracks, review windows and the staged rollout"
    fields:
      store: google-play
      tracks: [internal, closed, production]
      review-wait-days: 3
      rollout-percentages: [1, 10, 50, 100]
      hold-between-stages-hours: 24
      halt-cmd: "fastlane supply --track production --rollout 0 --version_code <code>"
      release-notes-path: "fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt"   # 500 characters at most
    enforced-by: "the person, at each stage of /wf ship production"
```

# Inbound DX seed values

```yaml
code-quality:
  format-check: { tool: ktlint, cmd: "./gradlew ktlintCheck" }
  lint:         { tool: android-lint, cmd: "./gradlew lint" }
  type-check:   { tool: none, cmd: "" }
  test-coverage: { min-percent: 0, cmd: "./gradlew testDebugUnitTest" }
local-dx:
  runtime-version-files: [".java-version"]
  bootstrap-cmd: "./gradlew help"
```

# Notes for the author

- Play App Signing keeps the app signing key. The repo holds only the upload key, so a lost upload key can be reset in the Play Console.
- `versionCode` must rise on every upload, also for a release that never left internal.
- A staged rollout can be halted at any percentage below 100. Users who have the new version keep it; a fix ships as a new versionCode.
- Without fastlane, the Gradle Play Publisher plugin (`./gradlew publishReleaseBundle`) does the same uploads.
