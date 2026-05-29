const { app, BrowserWindow, Tray, Menu, clipboard, nativeImage, screen, ipcMain } = require('electron');
const path = require('path');
const Store = require('./store');

let mainWindow = null;
let tray = null;
let store = null;
let clipboardWatcher = null;
let edgeHoverWatcher = null;
let lastTextContent = '';
let lastImageContent = null;
let isWindowIntendedVisible = false;

function createWindow() {
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: 280,
    height: screenHeight,
    x: screenWidth - 280,
    y: 0,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  // Show on hover near right edge
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }
}

function createTray() {
  // Create a simple tray icon (16x16 white square)
  const iconSize = 16;
  const iconBuffer = Buffer.alloc(iconSize * iconSize * 4);
  for (let i = 0; i < iconSize * iconSize; i++) {
    iconBuffer[i * 4] = 200;     // R
    iconBuffer[i * 4 + 1] = 200; // G
    iconBuffer[i * 4 + 2] = 200; // B
    iconBuffer[i * 4 + 3] = 255; // A
  }
  const trayIcon = nativeImage.createFromBuffer(iconBuffer, { width: iconSize, height: iconSize });

  tray = new Tray(trayIcon);
  tray.setToolTip('Clipboard Widget');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show/Hide',
      click: () => {
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (isWindowIntendedVisible) {
      isWindowIntendedVisible = false;
      mainWindow.hide();
    } else {
      isWindowIntendedVisible = true;
      mainWindow.show();
    }
  });
}

function startClipboardWatcher() {
  lastTextContent = clipboard.readText();
  lastImageContent = clipboard.readImage().toPNG();

  clipboardWatcher = setInterval(() => {
    // Check text
    const currentText = clipboard.readText();
    if (currentText && currentText !== lastTextContent) {
      lastTextContent = currentText;
      store.add('text', currentText);
      notifyUpdate();
    }

    // Check image
    const currentImage = clipboard.readImage();
    const currentImageBuffer = currentImage.toPNG();
    if (!currentImage.isEmpty()) {
      // Compare image buffers (handle empty lastImageContent case)
      const lastBufferStr = lastImageContent ? lastImageContent.toString('base64') : '';
      const currentBufferStr = currentImageBuffer.toString('base64');
      if (currentBufferStr !== lastBufferStr) {
        lastImageContent = currentImageBuffer;
        store.add('image', currentImageBuffer);
        notifyUpdate();
      }
    }
  }, 500);
}

function notifyUpdate() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('clipboard-updated');
  }
}

function stopClipboardWatcher() {
  if (clipboardWatcher) {
    clearInterval(clipboardWatcher);
    clipboardWatcher = null;
  }
}

function startEdgeHoverWatcher() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const EDGE_WIDTH = 20;
  const SHOW_DELAY = 200;
  const HIDE_DELAY = 300;

  let showTimer = null;
  let hideTimer = null;

  edgeHoverWatcher = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;

    const point = screen.getCursorScreenPoint();
    const isNearRightEdge = point.x >= width - EDGE_WIDTH && point.y > 0 && point.y < height;
    const windowBounds = mainWindow.getBounds();
    const isOverWindow = point.x >= windowBounds.x && point.x <= windowBounds.x + windowBounds.width &&
                        point.y >= windowBounds.y && point.y <= windowBounds.y + windowBounds.height;

    if (isNearRightEdge) {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      if (!showTimer && !mainWindow.isVisible()) {
        showTimer = setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.show();
          }
          showTimer = null;
        }, SHOW_DELAY);
      }
    } else if (!isOverWindow) {
      if (showTimer) {
        clearTimeout(showTimer);
        showTimer = null;
      }
      if (!hideTimer && mainWindow.isVisible()) {
        hideTimer = setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.hide();
          }
          hideTimer = null;
        }, HIDE_DELAY);
      }
    } else {
      if (showTimer) {
        clearTimeout(showTimer);
        showTimer = null;
      }
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
    }
  }, 50);
}

function stopEdgeHoverWatcher() {
  if (edgeHoverWatcher) {
    clearInterval(edgeHoverWatcher);
    edgeHoverWatcher = null;
  }
}

// IPC handlers
ipcMain.handle('get-history', () => {
  return store.getAll();
});

ipcMain.handle('copy-text', (event, text) => {
  clipboard.writeText(text);
  return true;
});

app.whenReady().then(() => {
  store = new Store();
  store.load();
  createWindow();
  createTray();
  startClipboardWatcher();
  startEdgeHoverWatcher();
});

app.on('window-all-closed', () => {
  // Keep app running in tray on Windows
});

app.on('before-quit', () => {
  stopClipboardWatcher();
  stopEdgeHoverWatcher();
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});