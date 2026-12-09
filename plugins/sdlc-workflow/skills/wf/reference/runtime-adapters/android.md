# Adapter: `android`

The registry ([../runtime-adapters.md](../runtime-adapters.md)) selects this adapter. [_protocols.md](_protocols.md) owns the enumeration and perturbation rules; this file gives only the steps of this platform.

## Bootstrap

> **WARNING: a physical phone may be attached, and no build may land on it.** The person often keeps their own phone connected. With two devices attached, `./gradlew installDebug` installs on every device, and `adb` or Maestro may pick the phone. Every command of this adapter names the one device it may use, through `ANDROID_SERIAL` and `adb -s <emulator-serial>` (or `--device=<emulator-serial>` of the `android` CLI). A command that runs without it is a defect of the run. Never target the physical phone of the person. Below, `<emulator-serial>` is the serial of step 1: an emulator, or a device that `devices.test` names. Use the `android` CLI where it can do the job (install, run, input, layout, screen capture, emulator stop; boot with `emulator … -gpu swiftshader_indirect`, which it cannot pass) and `adb -s` for the rest.

1. **Probe for a running emulator or a test device** — `adb devices`. Use only an emulator (a serial that starts with `emulator-`) or a physical device that `devices.test` of `.ai/sdlc-config.json` names. Never drive another physical device: it can be the phone of the person. If a device that you may use shows `device` status, take its serial and skip to step 3.
   **Set `ANDROID_SERIAL=<emulator-serial>` for the whole adapter run.** adb and Gradle read it, so `adb`, `./gradlew installDebug` and `./gradlew connectedAndroidTest` reach only that device; pass `--device <emulator-serial>` to Maestro as well. A shell call starts fresh in most agent hosts, so set it in every call: `ANDROID_SERIAL=<emulator-serial> ./gradlew installDebug` in a POSIX shell, `$env:ANDROID_SERIAL='<emulator-serial>'; .\gradlew.bat installDebug` in PowerShell. Pass `-s <emulator-serial>` to `adb` as well, in every call. When no allowed device is set, do not build or install.
2. **Boot an emulator headless** — list the AVDs with `emulator -list-avds`. If at least one exists, boot the first one in the background (when the check needs the state of a device, such as a signed-in account, and the first AVD lacks it, try the next AVD of the list before you defer; [verify/_deferrals.md](../verify/_deferrals.md) names the AVD, never the serial): `emulator -avd <name> -no-window -no-audio -no-boot-anim -gpu swiftshader_indirect -no-snapshot-load &`. Drop `-no-window` only when a display is attached and you want a visible window. Once `adb devices` lists the booted emulator, set `ANDROID_SERIAL` to its serial (step 1) before any other command, and read the name of its AVD with `adb -s <emulator-serial> emu avd name`: the evidence names the AVD, since the serial changes from one boot to the next. Wait for `adb -s <emulator-serial> wait-for-device`, then poll `adb -s <emulator-serial> shell getprop sys.boot_completed` until it returns `1` (timeout 90 seconds). If the boot never completes, run `emulator -accel-check` and record its output. [_ladder.md](_ladder.md) → Headless boot names the real wall.
3. **Build and install the app** — `ANDROID_SERIAL=<emulator-serial> ./gradlew installDebug` (or the project's equivalent), never without the serial. Resolution attempt before failing: if `installDebug` fails on signing or stale dex, try `./gradlew clean installDebug` once.
4. **Launch the app** — `android run --device=<emulator-serial> --activity=<launcher-activity> <apk>` installs and launches it; when the app is installed already, `adb -s <emulator-serial> shell am start -n <package>/<launcher-activity>` (read package + activity from `AndroidManifest.xml`).

In PowerShell use `.\gradlew.bat`, `Start-Process` for the emulator, and `adb -s <emulator-serial> shell pidof <package>` in a separate call.

## Enumerate
1. **Recipe rung** — read the navigation model: `NavHost` composable destinations, the route enum / sealed class, the bottom-nav or drawer roster, and `AndroidManifest.xml` exported activities plus deep-link intent filters.
2. **Static rung** — no central graph: search with `rg` for `composable(` / `startActivity(` targets and collect destination literals.
3. **Traversal rung** — drive from launcher, `android layout --device=<emulator-serial>` (or `adb -s <emulator-serial> shell uiautomator dump`) at each state, and record distinct screens reached.
Note whether a destination is a tab root or a detail route — a tab that maps to another tab's root is a product observation, not a defect.

## Drive

**Climb the Android rungs of [_ladder-walls.md](_ladder-walls.md) — device-free rungs first.** "No emulator or device" caps the climb; it never skips the device-free rungs that run on this host.

- **Preferred — Maestro flows.** If `maestro/` directory or any `*.maestro.yaml` files exist, run them: `maestro test <flow>.yaml`. Maestro provides built-in assertions: `assertVisible`, `assertNotVisible`, `assertText`.
- **Fallback — input commands.** If no Maestro flows exist for the surface being driven, use the `android` CLI, which picks an element by a selector (`text=<label>`, from `android layout`):
  - `android input --device=<emulator-serial> tap <selector>` for taps
  - `android input --device=<emulator-serial> text "<string>" <selector>` for text entry
  - `android input --device=<emulator-serial> key <back|home|enter|keycode>` for hardware keys
  - `android input --device=<emulator-serial> swipe --dir=<up|down|left|right> <selector>` for swipes
  - with no `android` CLI: `adb -s <emulator-serial> shell input tap <x> <y>`, `… input text "<string>"`, `… input keyevent <code>` (HOME=3, BACK=4), `… input swipe <x1> <y1> <x2> <y2> <duration-ms>`
- **Optional — generate Maestro flow from probe target.** If a probe target describes a navigation flow and no Maestro flow exists, the probe MAY synthesize one inline (write to `<evidence-dir>/generated-<descriptor>.maestro.yaml` and run it). Do not commit synthesized flows; they are evidence, not source.

## Observe
- **Screenshots** — `android screen capture --device=<emulator-serial> --output=<evidence-dir>/<slug>.png`, or `adb -s <emulator-serial> exec-out screencap -p > <evidence-dir>/<slug>.png` (it reads the framebuffer and skips the `/sdcard` round-trip). **Read the screenshot** to confirm the expected visual state.
- **Logcat** — `adb -s <emulator-serial> logcat -d *:E` filtered to the app's package (`--pid=$(adb -s <emulator-serial> shell pidof <package>)`). Capture errors only by default; capture full output (`*:V`) when investigating a crash.
- **Maestro test reports** — Maestro writes to `~/.maestro/tests/` by default; copy the relevant run report into evidence.
- **Maestro assertions** — `assertVisible`, `assertNotVisible`, `assertText` produce structured pass/fail in the test output; capture and quote them.

## Perturb
- **Offline** — `adb -s <emulator-serial> shell cmd connectivity airplane-mode enable`, re-observe, then `... disable`. Always restore.
- **One collection unreadable** — where the harness owns the backing rules/fixtures, deny a single collection and leave the rest readable. Never mutate rules the run does not own.
- **Backing service down** — stop a harness-started local emulator/service, not a process the run did not start.
- **Pseudo-locale** — with `pseudoLocalesEnabled true` in the debug build type, set the app locale to `en-XA` (long accented text), then `ar-XB` (right to left): `adb -s <emulator-serial> shell cmd locale set-app-locales <package> --locales en-XA` (Android 13 and later). Restore the locale after. Watch for `locale-break`.
The canonical catch: a screen whose local-only state dies with an unrelated remote read.

## Tear down
- If this run booted the emulator (i.e., none was running at bootstrap), shut it down: `android emulator stop <emulator-serial>` (or `adb -s <emulator-serial> emu kill`), and check that no `qemu-system-*` process is left. Never stop an emulator that this run did not boot.
- If this run installed the app, leave it installed — uninstalling between runs would slow re-runs and the install is idempotent.
- Pull any screenshots that were captured to `/sdcard/` off the device and delete them: `adb -s <emulator-serial> shell rm /sdcard/<slug>.png`.

## Evidence layout
```
<evidence-dir>/
  <criterion-or-target-slug>.png            # screenshot
  <criterion-or-target-slug>.logcat.txt     # filtered logcat
  <criterion-or-target-slug>.maestro.txt    # maestro run output (if used)
  generated-<descriptor>.maestro.yaml       # synthesized flow (probe only)
```

## Remediation hints
- `adb devices` empty and no AVDs → "Install at least one Android Virtual Device via Android Studio's AVD Manager, or name a test device in `devices.test` of `.ai/sdlc-config.json`. Never fall back to the physical phone of the person."
- Emulator boot hangs from a background sub-agent or a host with no display → boot again with `-no-window -gpu swiftshader_indirect`.
- Headless boot still fails → record the `emulator -accel-check` output as the capability probe, and defer only the residual of the AVD rung.
- `installDebug` fails → "Run `./gradlew assembleDebug` manually to see the build error. Common causes: missing signing config, expired Gradle cache, network failure fetching dependencies."
- App crashes on launch → "Probe captured the crash in logcat; the runtime probe cannot proceed past launch. Treat as a high-severity finding."

## Skill catalog hints

These session-level skills/MCP servers complement the android adapter. Surface them as candidates when matched in `stack.available-skills` / `stack.available-mcp`; the PO picks during shape. None are required.

- **`android-cli`** — orchestrates project creation, deployment, SDK management, and environment diagnostics via the `android` CLI. Good companion when bootstrap (AVD, SDK paths) is shaky.
- **`lazylogcat`** — non-interactive logcat capture, filter by package/tag/text, programmatic parsing. Prefer over raw logcat (`adb -s <emulator-serial> logcat`) when criteria need structured log evidence.
- **`adaptive`** — Compose multi-form-factor (phone/tablet/foldable/desktop/TV/Auto/XR) UI guidance. Surface when the work touches layouts that may render across window sizes.
- **`migrate-xml-views-to-jetpack-compose`** — workflow for converting XML views to Compose. Surface when both `ui: [xml-views]` and `ui: [compose]` appear in `stack:`, or when the PO mentions migration.
- **`testing-setup`** — installs unit/UI/screenshot/E2E test infra. Surface when `stack.testing` is thin or empty.
- **`perfetto-trace-analysis`** + **`perfetto-sql`** — when criteria involve latency, jank, or memory investigation against a captured trace.
- **`edge-to-edge`**, **`styles`**, **`navigation-3`** — narrower Compose surface migrations; surface only when the intake/shape narrative mentions the area.
- **`agp-9-upgrade`**, **`r8-analyzer`**, **`play-billing-library-version-upgrade`**, **`engage-sdk-integration`**, **`camera1-to-camerax`**, **`appfunctions`**, **`display-glasses-with-jetpack-compose-glimmer`** — specialist skills; surface only when intake names the matching domain.

The matching rule: a hint is *relevant* if (a) the skill name appears in `stack.available-skills`, and (b) the intake/shape narrative or `stack:` block mentions a signal the skill targets. Skip a hint silently rather than suggesting an irrelevant tool.
