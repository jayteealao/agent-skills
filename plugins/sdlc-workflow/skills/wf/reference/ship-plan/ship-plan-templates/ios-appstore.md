---
template-kind: ios-appstore
---

# Seed values

```yaml
ship-meaning: publish
ship-environments:
  - { name: testflight-internal, auto-promote: true }
  - { name: testflight-external, auto-promote: false }
  - { name: production,          auto-promote: false }
ship-cadence: release-train

version-scheme: semver
version-source-of-truth:
  - { path: "<App>.xcodeproj/project.pbxproj", field: MARKETING_VERSION }
  - { path: "<App>.xcodeproj/project.pbxproj", field: CURRENT_PROJECT_VERSION }   # the build number, which only goes up
version-bump-rule: manual
version-bump-cmd: "agvtool next-version -all"
prerelease-suffix: none
post-release-version: none
post-release-version-cmd: ""

ci-pipeline:
  pre-merge-checks: [build, test, swiftlint]
  release-trigger: tag-on-main
  release-workflow-file: ".github/workflows/release.yml"
  release-jobs: [archive, sign, upload-testflight]
  publish-dry-run-cmd: "fastlane gym --skip_package_ipa"
  publish-cmd: "fastlane pilot upload --ipa build/<App>.ipa"
  required-secrets:
    - { name: APP_STORE_CONNECT_API_KEY_ID,     purpose: "The key id of an App Store Connect API key" }
    - { name: APP_STORE_CONNECT_ISSUER_ID,      purpose: "The issuer id of that key" }
    - { name: APP_STORE_CONNECT_API_KEY_P8,     purpose: "The private key, base64" }
    - { name: MATCH_PASSWORD,                   purpose: "Decrypts the signing certificates and profiles of fastlane match" }
    - { name: MATCH_GIT_BASIC_AUTHORIZATION,    purpose: "Reads the private repo of match" }
  secrets-staleness-threshold-days: 365

post-publish-checks:
  - kind: store-build
    cmd: "fastlane pilot builds"
    expect: "the build number is processed and ready to test"
propagation-window-min-minutes: 15
propagation-window-max-minutes: 2880   # App Review usually ends within 48 hours
poll-interval-seconds: 600

rollout-strategy: staged
rollout-stages: ["testflight-internal", "testflight-external", "phased day 1 (1%)", "day 2 (2%)", "day 3 (5%)", "day 4 (10%)", "day 5 (20%)", "day 6 (50%)", "day 7 (100%)"]
rollback-mechanism: pause-phased-release
rollback-time-estimate-min: 10
rollback-cmd: ""   # pause the phased release in App Store Connect; it holds for up to 30 days
rollback-verify-cmd: ""
prior-artifact-retention: "every build stays in App Store Connect"
irreversible-steps: ["a version on the store cannot be pulled back to the one before: ship a fix as a new version", "an expedited review is a request, not a promise"]
db-migrations-reversible: n/a

recovery-playbooks:
  - id: crash-spike
    triggers: ["crash", "Xcode Organizer", "MetricKit"]
    steps:
      - "Pause the phased release in App Store Connect"
      - "Read the crash logs of the new build"
      - "Fix, raise the build number, and send it to review; ask for an expedited review when users are hurt"
  - id: review-rejected
    triggers: ["Guideline", "rejected", "Resolution Center"]
    steps:
      - "Read the guideline that the rejection names in the Resolution Center"
      - "Reply there, or fix and upload a new build"
  - id: signing-failure
    triggers: ["No profiles for", "code signing", "provisioning profile"]
    steps:
      - "Run fastlane match in readonly mode; renew the certificate when it expired"

announcement:
  channels: ["#releases"]
  template-path: ".ai/release-announcement-template.md"

additional-contracts:
  - id: mobile-app-store
    purpose: "TestFlight, App Review and the phased release"
    fields:
      store: app-store
      tracks: [testflight-internal, testflight-external, production]
      review-wait-days: 2
      rollout-percentages: [1, 2, 5, 10, 20, 50, 100]   # the fixed 7-day phased release of Apple
      halt-cmd: "pause the phased release in App Store Connect"
      release-notes-path: "fastlane/metadata/<locale>/release_notes.txt"   # "What's New", 4000 characters at most
    enforced-by: "the person, at each stage of /wf ship production"
```

# Inbound DX seed values

```yaml
code-quality:
  format-check: { tool: swiftformat, cmd: "swiftformat --lint ." }
  lint:         { tool: swiftlint, cmd: "swiftlint" }
  type-check:   { tool: none, cmd: "" }
  test-coverage: { min-percent: 0, cmd: "fastlane scan" }
local-dx:
  runtime-version-files: [".xcode-version"]
  bootstrap-cmd: "bundle install"
```

# Notes for the author

- External TestFlight testers need a short beta review the first time; internal testers do not.
- The phased release of Apple has fixed daily percentages over 7 days. You can pause it, or release to everyone at once; you cannot set other numbers.
- A build number must rise for every upload of the same version.
- Without fastlane, `xcodebuild -exportArchive` and `xcrun altool` (or the Transporter app) do the upload.
