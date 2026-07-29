const trayToggle = document.getElementById('toggleMinimizeToTray');

async function initializeSettings() {
    try {
        const closeToTray = await window.settingsAPI.get('closeToTray');
        trayToggle.checked = Boolean(closeToTray);
    } catch (error) {
        console.error('Could not load settings:', error);
    }
}

trayToggle.addEventListener('change', async () => {
    try {
        await window.settingsAPI.set(
            'closeToTray',
            trayToggle.checked
        );
    } catch (error) {
        console.error('Could not save setting:', error);

        // Restore the previous visual state if saving fails.
        trayToggle.checked = !trayToggle.checked;
    }
});

initializeSettings();