const {app,globalShortcut , BrowserWindow, Menu, Tray, shell, nativeImage, session} = require('electron');
const path = require('path');
const MESSENGER_URL = 'https://www.facebook.com/messages/t/';
const APP_NAME = 'Messenger';

let mainWindow = null;
let settingsWindow = null;
let tray = null;
let isQuitting = false;

// Declare store and loggedIn globally
let store = null;
let loggedIn = false;

const DESKTOP_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 480,
        minHeight: 500,
        title: APP_NAME,
        icon: "messenger.png",
        backgroundColor: '#0b0f1a',
        webPreferences: {
            partition: 'persist:messenger',
            contextIsolation: true,
            nodeIntegration: false,
            spellcheck: true,
        },
        autoHideMenuBar: true,
    });

    mainWindow.webContents.setUserAgent(DESKTOP_UA);
    mainWindow.loadURL(MESSENGER_URL);

    mainWindow.webContents.setWindowOpenHandler(({url}) => {
        if (!url.includes('facebook.com')) {
            shell.openExternal(url);
            return {action: 'deny'};
        }
        return {action: 'allow'};
    });

    mainWindow.webContents.on('will-navigate', (event, url) => {
        let allow = false;

        try {
            const {hostname, pathname} = new URL(url);
          allow = hostname === 'facebook.com' ||
                hostname === 'www.facebook.com' ||
                hostname === 'm.facebook.com' ||
                hostname === 'facebook.com' ||
                hostname.endsWith('.facebook.com');

        } catch (err) {
            allow = false;
        }

        if (!allow) {
            event.preventDefault();
            shell.openExternal(url);
        }
    });


    // Remove banner
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.insertCSS(`
    /* 1. Zero out Facebook's global header-height variables */
    :root {
      --header-height: 0px !important;
      --desktop-header-height: 0px !important;
    }

    /* 2. Completely remove the top navigation bar from the document flow */
    div[role="banner"], 
    header[role="banner"],
    [aria-label="Facebook header"] {
      display: none !important;
      height: 0 !important;
      max-height: 0 !important;
      overflow: hidden !important;
      visibility: hidden !important;
    }

    /* 3. Lock the root window overflow so no double-scrollbars appear on the outer frame */
    html, body {
      overflow: hidden !important;
      margin: 0 !important;
      padding: 0 !important;
      height: 100% !important;
    }

    /* 4. Force the main containers to ignore the "calc(100vh - 56px)" math 
          and stretch all the way to the bottom lip of the window */
    div[role="main"],
    div[data-pagelet="Root"],
    div[data-pagelet="MWebRoot"],
    div[data-pagelet="MQRoot"] {
      padding: 0 !important;
      margin: 0 !important;
      top: 0 !important;
      bottom: 0 !important;
      min-height: 100vh !important;
      max-height: 100vh !important;
    }

    /* 5. Catch-all for any intermediate CSS Grid rows Facebook uses */
    div[role="main"] > div {
      height: 100% !important;
      max-height: 100% !important;
    }
  `);
  });

    mainWindow.on('page-title-updated', (event, title) => {
        const match = title.match(/^\((\d+)\)/);
        if (process.platform === 'win32' && tray) {
            tray.setToolTip(match ? `${APP_NAME} (${match[1]} unread)` : APP_NAME);
        }
    });
}

function createTray() {
    const iconPath = "messenger.png";
    let image = nativeImage.createFromPath(iconPath);
    if (image.isEmpty()) {
        image = nativeImage.createEmpty();
    }
    tray = new Tray(image);
    tray.setToolTip(APP_NAME);

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Open Messenger',
            click: () => {
                mainWindow.show();
                mainWindow.focus();
            },
        },
        {type: 'separator'},
        {
            label: 'Reload',
            click: () => mainWindow.webContents.reload(),
        },
        {
            label: 'Quit',
            click: () => {
                isQuitting = true;
                app.quit();
            },
        },
    ]);
    tray.setContextMenu(contextMenu);
    tray.on('click', () => {
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
    });
}


function createSettingsWindow() {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.show();
        settingsWindow.focus();
        return;
    }

    settingsWindow = new BrowserWindow({
        width: 500,
        height: 400,
        parent: mainWindow,
        modal: false,
        resizable: false,
        title: 'Settings',
        autoHideMenuBar: true,
        webPreferences: {
            contextIsolation: true,
        },
    });

    settingsWindow.loadFile('settings.html');

    settingsWindow.on('closed', () => {
        settingsWindow = null;
    });
}

// Make app initialization async to dynamically import electron-store
app.whenReady().then(async () => {
    // Dynamically import electron-store (ESM)
    const {default: Store} = await import('electron-store');
    store = new Store();
    loggedIn = store.get('loggedIn', false);

    session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
        if (permission === 'notifications') return callback(true);
        callback(false);
    });

    createWindow();
    createTray();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
        else mainWindow.show();
    });
});

app.on('before-quit', () => {
    isQuitting = true;
});

app.on('window-all-closed', () => {
    if (process.platform === 'darwin') return;
});

app.whenReady().then(() => {
    createWindow();

    globalShortcut.register('F9', () => {
        createSettingsWindow();
    });
});