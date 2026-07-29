const {
    app,
    globalShortcut,
    BrowserWindow,
    Menu,
    Tray,
    shell,
    nativeImage,
    session,
    ipcMain,
} = require('electron');

const path = require('path');

const PRELOAD_PATH = path.join(__dirname, 'preset.js');

const APP_NAME = 'Messenger';
const MESSENGER_URL = 'https://www.facebook.com/messages/t/';
const PARTITION = 'persist:messenger';

const DESKTOP_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
    'AppleWebKit/537.36 (KHTML, like Gecko) ' +
    'Chrome/126.0.0.0 Safari/537.36';

const ICON_PATH = path.join(__dirname, 'messenger.png');
const SETTINGS_PATH = path.join(__dirname, 'settings.html');



let loadingWindow = null;
let mainWindow = null;
let settingsWindow = null;
let tray = null;
let store = null;
let isQuitting = false;

function isAllowedFacebookUrl(rawUrl) {
    try {
        const url = new URL(rawUrl);

        return (
            url.protocol === 'https:' &&
            (
                url.hostname === 'facebook.com' ||
                url.hostname.endsWith('.facebook.com')
            )
        );
    } catch {
        return false;
    }
}

function openMainWindow() {
    if (!mainWindow || mainWindow.isDestroyed()) {
        createWindow();
        return;
    }

    if (mainWindow.isMinimized()) {
        mainWindow.restore();
    }

    mainWindow.show();
    mainWindow.focus();
}

function showLoadingLogo() {
    if (
        !mainWindow ||
        mainWindow.isDestroyed() ||
        loadingWindow
    ) {
        return;
    }

    const bounds = mainWindow.getBounds();

    loadingWindow = new BrowserWindow({
        width: 160,
        height: 160,
        x: Math.round(bounds.x + bounds.width / 2 - 80),
        y: Math.round(bounds.y + bounds.height / 2 - 80),
        parent: mainWindow,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        focusable: false,
        show: false,
        alwaysOnTop: true,

        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    loadingWindow.loadFile(
        path.join(__dirname, 'loading.html')
    );

    loadingWindow.once('ready-to-show', () => {
        if (loadingWindow && !loadingWindow.isDestroyed()) {
            loadingWindow.showInactive();
        }
    });

    loadingWindow.on('closed', () => {
        loadingWindow = null;
    });
}

function hideLoadingLogo() {
    if (loadingWindow && !loadingWindow.isDestroyed()) {
        loadingWindow.close();
    }

    loadingWindow = null;
}

function createWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        openMainWindow();
        return;
    }

    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 480,
        minHeight: 500,
        title: APP_NAME,
        icon: ICON_PATH,
        backgroundColor: '#0b0f1a',
        autoHideMenuBar: true,

        webPreferences: {
            partition: PARTITION,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            spellcheck: true,
        },
    });

    mainWindow.webContents.setUserAgent(DESKTOP_UA);

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (isAllowedFacebookUrl(url)) {
            return { action: 'allow' };
        }

        void shell.openExternal(url);
        return { action: 'deny' };
    });

    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (!isAllowedFacebookUrl(url)) {
            event.preventDefault();
            void shell.openExternal(url);
        }
    });

    mainWindow.webContents.on('did-start-loading', () => {
        showLoadingLogo();
    });

    mainWindow.webContents.on('did-stop-loading', () => {
        hideLoadingLogo();
    });

    mainWindow.webContents.on('did-fail-load', () => {
        hideLoadingLogo();
    });

    mainWindow.webContents.on('did-finish-load', async () => {
        if (!mainWindow || mainWindow.isDestroyed()) {
            return;
        }

        try {
            await mainWindow.webContents.insertCSS(`
            div[role="banner"],
            header[role="banner"],
            [aria-label="Facebook header"] {
                display: flex !important;
                visibility: visible !important;
                justify-content: flex-end !important;
            }

            [data-keep-profile="true"] {
                display: flex !important;
                visibility: visible !important;
            }
        `);

            await mainWindow.webContents.executeJavaScript(`
            (() => {
                function cleanHeader() {
                    const header =
                        document.querySelector('[aria-label="Facebook header"]') ||
                        document.querySelector('div[role="banner"]') ||
                        document.querySelector('header[role="banner"]');
        
                    if (!header) {
                        return;
                    }
        
                    const items = [
                        ...header.querySelectorAll(
                            'a, button, [role="button"], [role="link"]'
                        )
                    ];
        
                    const visibleItems = items.filter((item) => {
                        const rect = item.getBoundingClientRect();
        
                        return (
                            rect.width > 0 &&
                            rect.height > 0
                        );
                    });
        
                    // Profilová fotka je podľa tvojho obrázka posledný prvok vpravo.
                    const profileItem = visibleItems.at(-1);
        
                    for (const item of items) {
                        item.style.setProperty(
                            'display',
                            item === profileItem ? 'flex' : 'none',
                            'important'
                        );
                    }
                    
                }
        
                cleanHeader();
        
                const observer = new MutationObserver(() => {
                    requestAnimationFrame(cleanHeader);
                });
        
                observer.observe(document.body, {
                    childList: true,
                    subtree: true
                });
            })();
        `);

        } catch (error) {
            console.error('Failed to customize header:', error);
        }
    });

    mainWindow.webContents.on(
        'did-fail-load',
        (_event, errorCode, errorDescription, validatedUrl, isMainFrame) => {
            if (!isMainFrame || errorCode === -3) {
                // -3 means the navigation was aborted, often by a redirect.
                return;
            }

            console.error(
                `Failed to load ${validatedUrl}:`,
                errorCode,
                errorDescription
            );
        }
    );

    mainWindow.on('page-title-updated', (event, title) => {
        event.preventDefault();

        const unreadMatch = title.match(/^\((\d+)\)/);
        const unreadCount = unreadMatch?.[1];

        mainWindow.setTitle(
            unreadCount ? `${APP_NAME} (${unreadCount})` : APP_NAME
        );

        if (tray && !tray.isDestroyed()) {
            tray.setToolTip(
                unreadCount
                    ? `${APP_NAME} (${unreadCount} unread)`
                    : APP_NAME
            );
        }
    });

    mainWindow.on('close', (event) => {
        const closeToTray = store?.get('closeToTray', false);

        if (!isQuitting && closeToTray) {
            event.preventDefault();
            mainWindow.hide();
        }
    });

    mainWindow.on('closed', () => {
        hideLoadingLogo();
        mainWindow = null;
    });

    void mainWindow.loadURL(MESSENGER_URL);
}

function createTray() {
    if (tray && !tray.isDestroyed()) {
        return;
    }

    let trayImage = nativeImage.createFromPath(ICON_PATH);

    if (trayImage.isEmpty()) {
        console.warn(`Tray icon was not found at: ${ICON_PATH}`);
        trayImage = nativeImage.createEmpty();
    }

    // A smaller tray image generally looks better on macOS.
    if (process.platform === 'darwin' && !trayImage.isEmpty()) {
        trayImage = trayImage.resize({
            width: 18,
            height: 18,
        });
        trayImage.setTemplateImage(true);
    }

    tray = new Tray(trayImage);
    tray.setToolTip(APP_NAME);

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Open Messenger',
            click: openMainWindow,
        },
        {
            label: 'Reload',
            click: () => {
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.reload();
                }
            },
        },
        { type: 'separator' },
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
        if (!mainWindow || mainWindow.isDestroyed()) {
            createWindow();
            return;
        }

        if (mainWindow.isVisible()) {
            mainWindow.hide();
        } else {
            openMainWindow();
        }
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
        parent:
            mainWindow && !mainWindow.isDestroyed()
                ? mainWindow
                : undefined,
        modal: false,
        resizable: false,
        title: 'Settings',
        autoHideMenuBar: true,

        webPreferences: {
            preload: PRELOAD_PATH,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    settingsWindow.on('closed', () => {
        settingsWindow = null;
    });

    void settingsWindow.loadFile(SETTINGS_PATH);
}

function configureSettingsIpc() {
    ipcMain.handle('settings:get-all', () => {
        return store.store;
    });

    ipcMain.handle('settings:get', (_event, key) => {
        return store.get(key);
    });

    ipcMain.handle('settings:set', (_event, key, value) => {
        const allowedSettings = [
            'launchAtStartup',
            'closeToTray',
            'notifications',
            'zoomFactor',
        ];

        if (!allowedSettings.includes(key)) {
            throw new Error(`Unknown setting: ${key}`);
        }

        store.set(key, value);
        applySetting(key, value);

        return store.get(key);
    });
}

function applySetting(key, value) {
    switch (key) {
        case 'closeToTray':
            if (value) {
                createTray();
            } else {
                destroyTray();
            }
            break;

        case 'launchAtStartup':
            app.setLoginItemSettings({
                openAtLogin: Boolean(value),
            });
            break;

        case 'zoomFactor': {
            const zoomFactor = Number(value);

            if (
                mainWindow &&
                !mainWindow.isDestroyed() &&
                Number.isFinite(zoomFactor) &&
                zoomFactor >= 0.5 &&
                zoomFactor <= 3
            ) {
                mainWindow.webContents.setZoomFactor(zoomFactor);
            }

            break;
        }
    }
}

function destroyTray() {
    if (tray && !tray.isDestroyed()) {
        tray.destroy();
    }

    tray = null;
}

function configureMessengerSession() {
    const messengerSession = session.fromPartition(PARTITION);

    messengerSession.setPermissionRequestHandler(
        (_webContents, permission, callback, details) => {
            const requestingUrl =
                details.requestingUrl ||
                details.requestingOrigin ||
                '';

            const isFacebook = isAllowedFacebookUrl(requestingUrl);

            callback(permission === 'notifications' && isFacebook);
        }
    );
}

app.whenReady()
    .then(async () => {
        const { default: Store } = await import('electron-store');

        store = new Store({
            name: 'settings',
            defaults: {
                launchAtStartup: false,
                closeToTray: true,
                notifications: true,
                zoomFactor: 1,
            },
        });

        configureSettingsIpc();
        configureMessengerSession();
        console.log(store.store);
        createWindow();

        applySetting('closeToTray', store.get('closeToTray'));
        applySetting('launchAtStartup', store.get('launchAtStartup'));
        applySetting('zoomFactor', store.get('zoomFactor'));

        if (store.get('closeToTray', false)) {
            createTray();
        }

        globalShortcut.register('F9', createSettingsWindow);

        app.on('activate', openMainWindow);
    })
    .catch((error) => {
        console.error('Application initialization failed:', error);
        app.quit();
    });


app.on('before-quit', () => {
    isQuitting = true;
});

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
    const closeToTray = store?.get('closeToTray', false);

    if (!closeToTray || !tray || tray.isDestroyed()) {
        app.quit();
    }
});