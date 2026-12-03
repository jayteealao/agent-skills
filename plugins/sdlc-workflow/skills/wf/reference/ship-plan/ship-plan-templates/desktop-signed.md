---
template-kind: desktop-signed
---

# Seed values

```yaml
ship-meaning: publish
ship-environments:
  - { name: beta,       auto-promote: false }
  - { name: production, auto-promote: false }
ship-cadence: on-demand

version-scheme: semver
version-source-of-truth:
  - { path: package.json, field: version }   # or Cargo.toml (Tauri), or the project file of the app
version-bump-rule: conventional-commits
version-bump-cmd: "npm version <level> --no-git-tag-version"
prerelease-suffix: -beta
post-release-version: none
post-release-version-cmd: ""

ci-pipeline:
  pre-merge-checks: [build, test, lint]
  release-trigger: tag-on-main
  release-workflow-file: ".github/workflows/release.yml"
  release-jobs: [build-macos, build-windows, build-linux, sign, notarize, publish]
  publish-dry-run-cmd: "npx electron-builder --publish never"
  publish-cmd: "npx electron-builder --publish always"
  required-secrets:
    - { name: MACOS_CERTIFICATE_P12,  purpose: "The Developer ID Application certificate, base64" }
    - { name: MACOS_CERTIFICATE_PASSWORD, purpose: "The password of that certificate" }
    - { name: APPLE_ID,               purpose: "The Apple account that notarizes" }
    - { name: APPLE_APP_PASSWORD,     purpose: "An app-specific password for notarytool" }
    - { name: APPLE_TEAM_ID,          purpose: "The team of the certificate" }
    - { name: WINDOWS_SIGNING,        purpose: "The code signing certificate or the cloud signing service credentials (Authenticode)" }
    - { name: UPDATE_SIGNING_KEY,     purpose: "Signs the update feed, when the updater checks a signature" }
  secrets-staleness-threshold-days: 365

post-publish-checks:
  - kind: github-release
    cmd: "gh release view v$VERSION"
    expect: "an installer for each platform, and the update feed (latest.yml, latest-mac.yml)"
  - kind: signature
    cmd: "spctl --assess --type execute -v <App>.app"
    expect: "accepted, source=Notarized Developer ID"
propagation-window-min-minutes: 5
propagation-window-max-minutes: 60
poll-interval-seconds: 60

rollout-strategy: staged
rollout-stages: ["beta channel", "production 10%", "production 50%", "production 100%"]   # electron-updater stagingPercentage
rollback-mechanism: update-feed-revert
rollback-time-estimate-min: 15
rollback-cmd: ""   # point the update feed back to the prior version, or set stagingPercentage to 0
rollback-verify-cmd: ""
prior-artifact-retention: "every GitHub release stays"
irreversible-steps: ["an installed update stays installed: a fix ships as a newer version"]
db-migrations-reversible: n/a

recovery-playbooks:
  - id: notarization-failed
    triggers: ["notarization", "notarytool", "Invalid"]
    steps:
      - "Read the log: xcrun notarytool log <submission-id>"
      - "Fix the hardened runtime or the entitlements, sign again, and notarize again"
  - id: bad-update
    triggers: ["crash on start", "update loop"]
    steps:
      - "Set the staging percentage to 0, or point the feed back to the prior version"
      - "Ship a fix as a newer version; users on the bad version update to it"

announcement:
  channels: ["#releases"]
  template-path: ".ai/release-announcement-template.md"

additional-contracts:
  - id: mobile-app-store
    purpose: "Signed desktop installers, the update feed and an optional store"
    fields:
      store: "<direct | mac-app-store | microsoft-store>"
      tracks: [beta, production]
      review-wait-days: 0   # 1 to 3 for the Mac App Store or the Microsoft Store
      rollout-percentages: [10, 50, 100]
      halt-cmd: "set stagingPercentage to 0 in the update feed"
      release-notes-path: "CHANGELOG.md"
    enforced-by: "the person, at each stage of /wf ship production"
```

# Inbound DX seed values

```yaml
code-quality:
  format-check: { tool: prettier, cmd: "npx prettier --check ." }
  lint:         { tool: eslint,   cmd: "npm run lint" }
  type-check:   { tool: tsc,      cmd: "npx tsc --noEmit" }
  test-coverage: { min-percent: 0, cmd: "npm test" }
local-dx:
  runtime-version-files: [".nvmrc"]
  bootstrap-cmd: "npm ci"
```

# Notes for the author

- macOS needs both a Developer ID signature and notarization, or Gatekeeper blocks the app.
- Windows SmartScreen warns about a new certificate until it has a reputation; an EV certificate or a cloud signing service avoids most of that.
- For Tauri, `tauri build` and the Tauri updater replace electron-builder; the updater needs its own signing key.
- The contract id `mobile-app-store` holds the store fields for desktop apps too, so that `/wf ship` reads one place.
