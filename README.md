# Raumfeld Controller

Small Electron app to control Teufel Raumfeld speakers over UPnP/SSDP: speaker list, volume, mute,
favorites, stop, now playing. See [003-discovery-findings.md](docs/003-discovery-findings.md) for what was learned about
the device.

<img src="docs/img/screenshot-app-ubuntu-v0.1.1.png" width="320" alt="Screenshot">

```
npm install        # then run `node node_modules/electron/install.js` to get electron binary
npm run dev        # run with hot reload
npm run dev:debug  # + debugger ports 9229 (main) / 9222 (renderer); see docs/004-debugging.md
npm test           # unit + mock-server integration tests
npm run smoke      # headless check against real hardware (add -- --play to play a favorite)
npm run dist       # package (AppImage/deb on Linux, dmg on macOS)
```

Network: discovery uses one SSDP socket per interface (Settings → Network to pin one). If nothing is
found, allow UDP 1900 and UDP replies in your firewall; on macOS grant Local Network access.

**Status:**

- discovery, volume, mute, stop, state, favorites listing and **playing a favorite** work on
  hardware.
- Favorites are played through the speaker's zone (virtual renderer); if none exists (e.g. after
  Bluetooth), the app asks the speaker's host to create one, like the official app. See the findings doc:
  `docs/003-discovery-findings.md`.

# Workaround to run on macOS

1. **Fix App Signature**

   Recursively clears all extended attributes from the app and its contents.
   Extended attributes are extra metadata.
   This can remove macOS’s download-quarantine marker.

   Replace the app’s existing signature with an ad-hoc signature.
    - `--deep` applies signing recursively to nested code;
    - `--force` replaces an existing signature;
    - `--sign -` means no developer certificate is used.

    ```shell
    xattr -cr /Applications/Raumfeld\ Controller.app
    codesign --force --deep --sign - "/Applications/Raumfeld Controller.app"
    ```

2. **Run**

   Execute the ad-hoc-signed app in a terminal, to inherit its permissions.
   Especially local network access is required to detect and communicate with the device.
   Pipe all output to `/dev/null` and detach from the terminal process to keep it running,
   when the terminal process ends.

    ```shell
    /Applications/Raumfeld\ Controller.app/Contents/MacOS/Raumfeld\ Controller >/dev/null 2>&1 & disown
    ```
