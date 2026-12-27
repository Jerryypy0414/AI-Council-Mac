# Build and verify AI Council

## Requirements

Use an Apple silicon Mac running macOS 14 or newer, the Apple development tools with a current macOS SDK and Swift compiler, Node.js 24 or newer with npm, and Python 3. Use a native arm64 terminal. The shell scripts use the macOS versions of `ditto`, `iconutil`, `plutil`, `lipo` and `codesign`. The checked-in artwork is ready for use.

## Local build

Run from the repository root.

```sh
(cd ui && npm ci --ignore-scripts)
bash desktop/council/build.sh check
open "desktop/council/.work/Council Check.app"
```

**Council Check** uses a separate preferences directory and Keychain service. If you connect a local CLI in it, that CLI still uses its own account. To build **AI Council.app** in the same output directory without installing, run `bash desktop/council/build.sh build`. To replace an existing local copy, quit AI Council first and run `bash desktop/council/build.sh install`. This installs into `~/Applications` and keeps the previous app in `desktop/council/.work`.

## Tests and distribution

```sh
bash desktop/council/test.sh
bash desktop/council/build.sh portable
bash desktop/council/Tests/verify-portable.sh
```

The first command checks Swift, exercises model discovery, API requests, temporary Keychain entries, persistence and permissions, then runs TypeScript and the component and engine tests. The OpenCode contract tests use a local fixture to check temporary credentials, header isolation, streamed replies, exact model selection and rejection of stale links. The discussion tests simulate deadlines, late replies, retries, early completion and cancellation. Its HTTP server is restricted to loopback. No paid model or API credentials are needed. A local login Keychain must be available for the native integration tests.

The second command builds a fresh arm64 executable with a macOS 14 deployment target, signs the app ad hoc, checks the resource list, validates the extracted signature and writes `dist/AI-Council-macOS-arm64.zip` and `dist/SHA256SUMS.txt`. It uses a fresh staging directory. The public package excludes executable clients, personal configuration and meeting records.

The verification script checks for exactly one arm64 slice, extracts to a path containing spaces and Chinese characters, runs the bundled resource check and loads the packaged interface in a non-persistent WebKit test host with empty state. The host has no agent or API bridge. To inspect an already installed copy without touching local accounts, run the binary directly.

```sh
"/Applications/AI Council.app/Contents/MacOS/AI Council" --check-installation
```

For a user-folder install, replace `/Applications` with `$HOME/Applications`. A successful resource check verifies the local installation. It cannot establish whether a particular provider account is authorized.

### Verify the OpenCode integration manually

Use an installed OpenCode client and a compatible model you are authorized to test. Actual provider calls may incur charges. Start in **OpenCode → Saved API**, select a non-default model, then open **Request details** on its first reply. Check the saved connection, requested ID, reported model when supplied and gateway. If you test execution, choose an empty temporary project, approve a single scratch file and inspect the result. Switch back to **OpenCode settings** to confirm the standalone configuration is still available.

## Artwork

The six interiors, four seasonal renders and window mattes are included in the source tree. To recreate them, install Blender 4.5 and run the two commands below. Set `BLENDER` to the executable if it is outside the default macOS location.

```sh
bash desktop/council/Tools/render.sh render
bash desktop/council/Tools/render-vistas.sh
```

The original camera covers 18 by 14 world units. The clipping regions in `Tools/vista.py` and `ui/src/council/outdoors/Vista.tsx` use the same 1080 by 840 reference frame. Update both together if the architecture changes. The orbital shader has a Canvas fallback.
