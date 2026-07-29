# Messenger Desktop (unofficial)

A tiny Electron wrapper that opens `facebook.com/messages` in its own
Windows app window — since Meta shut down messenger.com and the
standalone Messenger desktop app. Stays logged in, minimizes to the
system tray, and supports desktop notifications for new messages.

## 1. Install prerequisites (one time)

You need **Node.js** (which includes npm). Download the LTS installer:
https://nodejs.org and install it, then restart your terminal.

## 2. Install the project's dependencies

Open a terminal (PowerShell or CMD) in this folder and run:

```
npm install
```

This downloads Electron and electron-builder. First run may take a
few minutes.

## 3. Try it out (no build needed)

```
npm start
```

This launches the app straight away so you can confirm it works and
log in to Messenger. Your login session is saved locally, so you
won't need to log in again next time.

## 4. Build the Windows .exe

```
npm run dist
```

When it finishes, look in the `release` folder:

- `Messenger Setup <version>.exe` — a normal installer (adds Start
  Menu + Desktop shortcuts, uninstaller, etc.)
- `Messenger <version>.exe` (portable) — a single standalone exe you
  can run from anywhere with no installer.

Pin either one to your taskbar/Start menu like any other app.

## Notes

- This is an unofficial wrapper around the Facebook website — it is
  not affiliated with or endorsed by Meta. If Facebook changes their
  site layout, the wrapper will still work since it just loads their
  page, but features depend entirely on what facebook.com/messages
  offers in-browser.
- Notifications: the app requests notification permission from
  Facebook's site itself (same prompt you'd see in Chrome). Allow it
  to get Windows toast notifications for new messages.
- To fully quit (instead of minimizing to tray), right-click the
  tray icon and choose **Quit**.
- Windows Defender/SmartScreen may warn about the exe the first time
  since it isn't code-signed — this is normal for unsigned indie
  apps. Click "More info" → "Run anyway".
