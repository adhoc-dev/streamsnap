const { BrowserWindow, screen } = require('electron')
const path = require('path')
const environment = require('../config/environment')
const { WINDOW_CONFIG } = require('../config/constants')

// How long the save toast stays up, and the grace it gets back after the
// pointer leaves it.
const TOAST_DURATION_MS = 9000
const TOAST_HOVER_GRACE_MS = 2500

class WindowManager {
  constructor() {
    this.windows = {
      main: null,
      floating: null,
      countdown: null,
      save: null,
      videoEditor: null,
      sourceSelector: null,
      webcam: null,
      driveAccounts: null,
      youtubeAccounts: null,
      annotationOverlay: null,
      annotationToolbar: null
    }

    this.preloadPath = path.join(__dirname, '../preload.js')
    this.driveUploadResult = null
    this.mainWindowHasBeenShown = false
    this.mainWindowStartMinimized = false
  }

  async createCountdownWindow(options = {}) {
    try {
      if (this.windows.countdown && !this.windows.countdown.isDestroyed()) {
        this.windows.countdown.close()
        this.windows.countdown = null
      }

      const targetDisplay = options?.display || screen.getPrimaryDisplay()
      const workArea = targetDisplay.workArea || targetDisplay.bounds || {}
      const originX = typeof workArea.x === 'number' ? workArea.x : 0
      const originY = typeof workArea.y === 'number' ? workArea.y : 0
      const screenW = workArea.width || targetDisplay.size?.width || targetDisplay.bounds?.width || screen.getPrimaryDisplay().workAreaSize.width
      const screenH = workArea.height || targetDisplay.size?.height || targetDisplay.bounds?.height || screen.getPrimaryDisplay().workAreaSize.height

      const winWidth = WINDOW_CONFIG.countdown.width
      const winHeight = WINDOW_CONFIG.countdown.height

      const winX = originX + Math.floor((screenW - winWidth) / 2)
      const winY = originY + Math.floor((screenH - winHeight) / 2)

      this.windows.countdown = new BrowserWindow({
        width: winWidth,
        height: winHeight,
        x: winX,
        y: winY,
        frame: false,
        alwaysOnTop: true,
        resizable: false,
        skipTaskbar: true,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        focusable: false,
        acceptFirstMouse: false,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          preload: this.preloadPath,
          enableRemoteModule: false,
          sandbox: false,
          backgroundThrottling: false
        },
        show: false
      })

      await this.windows.countdown.loadFile('src/windows/countdown.html')

      try {
        this.windows.countdown.setAlwaysOnTop(true, 'screen-saver')
      } catch (e) {}
      try {
        this.windows.countdown.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      } catch (e) {}
      try {
        this.windows.countdown.setHasShadow(false)
      } catch (e) {}
      try {
        this.windows.countdown.setIgnoreMouseEvents(true)
      } catch (e) {}

      this.windows.countdown.on('closed', () => {
        this.windows.countdown = null
      })

      return this.windows.countdown
    } catch (error) {
      throw error
    }
  }

  async createMainWindow(startMinimized = false) {
    try {
      this.mainWindowHasBeenShown = false
      this.mainWindowStartMinimized = startMinimized

      this.windows.main = new BrowserWindow({
        ...WINDOW_CONFIG.main,
        title: environment.app.name,
        icon: this.getAppIcon(),
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          preload: this.preloadPath,
          enableRemoteModule: false,
          sandbox: false
        },
        show: false
      })

      await this.windows.main.loadFile('src/windows/main.html')

      this.windows.main.webContents.once('dom-ready', () => {
        this.windows.main.show()
      })

      this.windows.main.once('ready-to-show', () => {
        if (!this.windows.main.isVisible()) {
          this.windows.main.show()
        }
      })

      this.mainWindowHasBeenShown = true
      this.windows.main.show()
      if (startMinimized) {
        this.windows.main.minimize()
      }

      this.windows.main.on('closed', () => {
        this.windows.main = null
        this.mainWindowHasBeenShown = false
        this.mainWindowStartMinimized = false
      })

      return this.windows.main
    } catch (error) {
      throw error
    }
  }

  async createFloatingWindow(settings = {}, options = {}) {
    // Remember which display this recording targets so the toast can appear there.
    if (options && options.display) {
      this.lastRecordingDisplay = options.display
    }
    try {
      const targetDisplay = options?.display || screen.getPrimaryDisplay()
      const workArea = targetDisplay.workArea || targetDisplay.bounds || {}
      const originX = typeof workArea.x === 'number' ? workArea.x : 0
      const originY = typeof workArea.y === 'number' ? workArea.y : 0
      const screenW = workArea.width || targetDisplay.size?.width || targetDisplay.bounds?.width || screen.getPrimaryDisplay().workAreaSize.width
      const screenH = workArea.height || targetDisplay.size?.height || targetDisplay.bounds?.height || screen.getPrimaryDisplay().workAreaSize.height

      const hasWebcam = !!(settings && (settings.recordWebcam || settings.defaultRecordWebcam))
      let winWidth = WINDOW_CONFIG.floating.baseWidth
      let winHeight = WINDOW_CONFIG.floating.baseHeight

      if (hasWebcam) {
        winWidth += 10
      }

      const leftMargin =
        Number(settings?.floatingLeftMargin || options?.leftMargin) || WINDOW_CONFIG.floating.margins.left
      const bottomMargin =
        Number(settings?.floatingBottomMargin || options?.bottomMargin) || WINDOW_CONFIG.floating.margins.bottom

      const winX = originX + leftMargin
      const winY = originY + Math.max(10, screenH - (winHeight + bottomMargin))

      this.windows.floating = new BrowserWindow({
        width: winWidth,
        height: winHeight,
        x: winX,
        y: winY,
        frame: false,
        alwaysOnTop: true,
        resizable: false,
        skipTaskbar: true,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        focusable: true,
        acceptFirstMouse: true,
        opacity: 1.0,
        vibrancy: 'dark', // macOS only, helps with transparency
        visualEffectState: 'active', // macOS only
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          preload: this.preloadPath,
          enableRemoteModule: false,
          sandbox: false,
          backgroundThrottling: false, // Evita throttling en backgrounds
          offscreen: false // Asegura rendering directo
        },
        show: false
      })

      await this.windows.floating.loadFile('src/windows/floating-controls.html')

      try {
        this.windows.floating.setAlwaysOnTop(true, 'screen-saver')
      } catch (e) {}
      try {
        this.windows.floating.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      } catch (e) {}
      try {
        this.windows.floating.setHasShadow(false)
      } catch (e) {}

      try {
        this.windows.floating.setBackgroundColor('#00000000')

        if (process.platform === 'darwin') {
          try {
            this.windows.floating.setVibrancy('dark')
          } catch (e) {}

          try {
            this.windows.floating.setVisualEffectState('active')
          } catch (e) {}
        }

        this.windows.floating.setIgnoreMouseEvents(false)
      } catch (e) {}

      try {
        this.windows.floating.setContentProtection(true)
      } catch (e) {}

      try {
        this.windows.floating.setMovable(true)
      } catch (e) {}

      this.windows.floating.on('closed', () => {
        this.windows.floating = null
      })

      return this.windows.floating
    } catch (error) {
      throw error
    }
  }

  async createSaveWindow(options = {}, focus = true) {
    try {
      if (!this.windows.main) {
        throw new Error('Main window must exist before creating save window')
      }

      const mainWin = this.windows.main
      if (mainWin && !mainWin.isDestroyed()) {
        if (focus) {
          // Bring to front: restore if minimized, then show and focus
          if (mainWin.isMinimized()) {
            try { mainWin.restore() } catch (e) {}
          }
          mainWin.show()
          mainWin.focus()
        } else {
          // Draw attention without stealing focus: flash the taskbar/dock button
          try { mainWin.flashFrame(true) } catch (e) {}
          // Stop flashing once the user focuses the window (not needed on macOS, explicitly calling it can crash)
          if (process.platform !== 'darwin') {
            mainWin.once('focus', () => { try { mainWin.flashFrame(false) } catch (e) {} })
          }
        }
        // webContents can receive IPC even while the window is minimized,
        // so always send the panel message regardless of focus mode.
        mainWin.webContents.send('show-save-panel', options)
        return mainWin
      }
    } catch (error) {
      throw error
    }
  }

  async createSourceSelectorWindow() {
    const mainWin = this.windows.main
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send('show-source-selector')
      return mainWin
    }
    return null
  }

  async createVideoEditorWindow(options = {}) {
    try {
      if (this.windows.videoEditor && !this.windows.videoEditor.isDestroyed()) {
        this.windows.videoEditor.focus()
        return this.windows.videoEditor
      }

      const parentWindow = this.windows.save || this.windows.main || null
      const parentBounds = parentWindow && !parentWindow.isDestroyed() ? parentWindow.getBounds() : null
      const editorWidth = WINDOW_CONFIG.videoEditor?.width || 780
      const editorHeight = WINDOW_CONFIG.videoEditor?.height || 620

      let x
      let y
      if (parentBounds) {
        x = parentBounds.x + Math.floor((parentBounds.width - editorWidth) / 2)
        y = parentBounds.y + Math.floor((parentBounds.height - editorHeight) / 2)
      }

      this.windows.videoEditor = new BrowserWindow({
        width: editorWidth,
        height: editorHeight,
        minWidth: WINDOW_CONFIG.videoEditor?.minWidth || 720,
        minHeight: WINDOW_CONFIG.videoEditor?.minHeight || 560,
        x,
        y,
        modal: false,
        parent: parentWindow || undefined,
        title: 'Video Editor',
        icon: this.getAppIcon(),
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          preload: this.preloadPath,
          enableRemoteModule: false,
          sandbox: false,
          additionalArguments: [
            `--video-editor-options-b64=${Buffer.from(JSON.stringify(options || {})).toString('base64')}`
          ]
        },
        show: false
      })

      await this.windows.videoEditor.loadFile('src/windows/video-editor.html')

      this.windows.videoEditor.webContents.once('dom-ready', () => {
        try {
          this.windows.videoEditor.webContents.send('init-video-editor-options', options || {})
        } catch (e) {}
      })

      this.windows.videoEditor.once('ready-to-show', () => {
        this.windows.videoEditor.show()
        this.windows.videoEditor.focus()

        try {
          setTimeout(() => {
            try {
              this.windows.videoEditor.setFullScreen(true)
            } catch (e) {}

            try {
              if (!this.windows.videoEditor.isFullScreen()) {
                this.windows.videoEditor.maximize()
              }
            } catch (e) {}
          }, 40)
        } catch (e) {}
      })

      this.windows.videoEditor.on('closed', () => {
        this.windows.videoEditor = null
      })

      return this.windows.videoEditor
    } catch (error) {
      throw error
    }
  }

  async createDriveAccountsWindow() {
    if (this._driveAccountsCreating) {
      return this._driveAccountsCreating
    }

    const callerStack = new Error('createDriveAccountsWindow called').stack

    this._driveAccountsCreating = (async () => {
      const t0 = Date.now()
      try {
        if (this.windows.driveAccounts && !this.windows.driveAccounts.isDestroyed()) {
          try {
            this.windows.driveAccounts.restore() // In case it's minimized
            this.windows.driveAccounts.show()
            this.windows.driveAccounts.focus()
            this.windows.driveAccounts.moveTop() // Bring to front

            setTimeout(() => {
              try {
                if (this.windows.driveAccounts && !this.windows.driveAccounts.isDestroyed()) {
                  if (!this.windows.driveAccounts.isVisible()) {
                    this.windows.driveAccounts.show()
                    this.windows.driveAccounts.focus()
                  }
                }
              } catch (e) {}
            }, 50)
          } catch (e) {}
          return this.windows.driveAccounts
        }

        const mainBounds = this.windows.main ? this.windows.main.getBounds() : null
        const width = 720
        const height = 520

        let x, y
        if (mainBounds) {
          x = mainBounds.x + Math.floor((mainBounds.width - width) / 2)
          y = mainBounds.y + Math.floor((mainBounds.height - height) / 2)
        }

        const parentWindow = this.windows.save || this.windows.main
        let parentWasAlwaysOnTop = false
        if (parentWindow && typeof parentWindow.isAlwaysOnTop === 'function') {
          try {
            parentWasAlwaysOnTop = parentWindow.isAlwaysOnTop()
            if (parentWasAlwaysOnTop) parentWindow.setAlwaysOnTop(false)
          } catch (e) {}
        }

        this.windows.driveAccounts = new BrowserWindow({
          width,
          height,
          x,
          y,
          modal: !!parentWindow,
          parent: parentWindow || undefined,
          title: 'Drive Accounts',
          icon: this.getAppIcon(),
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: this.preloadPath,
            enableRemoteModule: false,
            sandbox: false
          },
          show: false // We'll show it manually after loading
        })

        this.windows.driveAccounts._windowManager = this

        try {
          await this.windows.driveAccounts.loadFile('src/windows/drive-accounts.html')
        } catch (loadErr) {
          try {
            if (this.windows.driveAccounts && !this.windows.driveAccounts.isDestroyed()) {
              this.windows.driveAccounts.close()
            }
          } catch (e) {}
          this.windows.driveAccounts = null
          throw loadErr
        }

        const winRef = this.windows.driveAccounts

        try {
          winRef.show()
          winRef.focus()
          winRef.moveTop()
        } catch (e) {}

        try {
          if (winRef && winRef.webContents) {
            winRef.webContents.once('dom-ready', () => {
              try {
                if (winRef && !winRef.isDestroyed()) {
                  if (!winRef.isVisible()) {
                  }
                } else {
                }
              } catch (e) {}
            })
          } else {
          }
        } catch (e) {}

        try {
          if (winRef) {
            winRef.once('ready-to-show', () => {
              try {
                if (winRef && !winRef.isDestroyed()) {
                  if (!winRef.isVisible()) {
                  }
                } else {
                }
              } catch (e) {}
            })
          } else {
          }
        } catch (e) {}

        try {
          if (winRef && typeof winRef.on === 'function') {
            winRef.on('closed', () => {
              try {
                if (this.windows.driveAccounts === winRef) this.windows.driveAccounts = null
                const targetWin = this.windows.save || this.windows.main
                if (
                  targetWin &&
                  !targetWin.isDestroyed() &&
                  targetWin.webContents &&
                  typeof targetWin.webContents.send === 'function'
                ) {
                  try {
                    targetWin.webContents.send('drive-accounts-changed', { action: 'manage-closed' })
                  } catch (e) {}
                }
              } catch (e) {}
            })
          } else {
          }
        } catch (e) {}

        const t1 = Date.now()

        if (!winRef || (winRef && typeof winRef.isDestroyed === 'function' && winRef.isDestroyed())) {
          return null
        }

        return winRef
      } finally {
        this._driveAccountsCreating = null
      }
    })()

    return this._driveAccountsCreating
  }

  async createWebcamWindow(anchorWindow, options = {}) {
    try {
      if (this.windows.webcam && !this.windows.webcam.isDestroyed()) {
        try {
          this.windows.webcam.close()
        } catch (e) {}
        this.windows.webcam = null
      }

      const width = options.width || WINDOW_CONFIG.webcam.defaultWidth
      const height = options.height || WINDOW_CONFIG.webcam.defaultHeight
      const gap = 12
      const preferredDisplay = options?.display || null

      let x = undefined
      let y = undefined

      if (anchorWindow && !anchorWindow.isDestroyed()) {
        try {
          const bounds = anchorWindow.getBounds()
          const targetDisplay = preferredDisplay || screen.getDisplayMatching(bounds) || screen.getPrimaryDisplay()
          const work = targetDisplay.workArea || targetDisplay.bounds || {}
          const originX = typeof work.x === 'number' ? work.x : 0
          const originY = typeof work.y === 'number' ? work.y : 0
          const screenW = work.width || targetDisplay.workAreaSize?.width || screen.getPrimaryDisplay().workAreaSize.width
          const screenH = work.height || targetDisplay.workAreaSize?.height || screen.getPrimaryDisplay().workAreaSize.height
          // Trust targetDisplay's own workArea to decide whether the anchor is "on" it, rather than
          // asking screen.getDisplayMatching() to independently re-derive the anchor's display — that
          // second lookup can disagree with targetDisplay on WMs that are slow to honor the anchor
          // window's requested position (createFloatingWindow positions purely from workArea math,
          // with no such re-derivation, and that one is reported to always land correctly).
          const sameDisplay =
            bounds.x >= originX &&
            bounds.x < originX + screenW &&
            bounds.y >= originY &&
            bounds.y < originY + screenH

          if (options?.alignSides) {
            const marginRight = Number(options?.marginRight) || WINDOW_CONFIG.webcam.margins.right
            x = Math.max(originX + 10, originX + screenW - width - marginRight)
            const verticalCompensation = Number(options?.alignOffset ?? 0)
            if (sameDisplay) {
              y = bounds.y + bounds.height - height - verticalCompensation
            } else {
              const marginBottom = Number(options?.marginBottom) || WINDOW_CONFIG.webcam.margins.bottom
              y = Math.max(originY + 10, originY + screenH - height - marginBottom)
            }
          } else {
            x = sameDisplay ? bounds.x + bounds.width + gap : Math.max(originX + 10, originX + gap)
            const verticalCompensation = Number(options?.alignOffset ?? 0)
            if (sameDisplay) {
              y = bounds.y + bounds.height - height - verticalCompensation
            } else {
              const marginBottom = Number(options?.marginBottom) || WINDOW_CONFIG.webcam.margins.bottom
              y = Math.max(originY + 10, originY + screenH - height - marginBottom)
            }
          }

          try {
            const minY = typeof work.y === 'number' ? work.y + 8 : 8
            const maxY =
              typeof work.y === 'number' && typeof work.height === 'number' ? work.y + work.height - height - 8 : y
            if (y < minY) y = minY
            if (y > maxY) y = maxY
          } catch (clampErr) {}
        } catch (e) {}
      }

      if (typeof x === 'undefined' || typeof y === 'undefined') {
        const targetDisplay = options?.display || screen.getPrimaryDisplay()
        const workArea = targetDisplay.workArea || targetDisplay.bounds || {}
        const originX = typeof workArea.x === 'number' ? workArea.x : 0
        const originY = typeof workArea.y === 'number' ? workArea.y : 0
        const screenW = workArea.width || screen.getPrimaryDisplay().workAreaSize.width
        const screenH = workArea.height || screen.getPrimaryDisplay().workAreaSize.height
        const marginRight = Number(options?.marginRight) || WINDOW_CONFIG.webcam.margins.right
        const marginBottom = Number(options?.marginBottom) || WINDOW_CONFIG.webcam.margins.bottom

        x = Math.max(10, originX + screenW - width - marginRight)
        y = Math.max(10, originY + screenH - height - marginBottom)
      }

      this.windows.webcam = new BrowserWindow({
        width,
        height,
        x,
        y,
        frame: false,
        alwaysOnTop: true,
        resizable: false,
        skipTaskbar: true,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        focusable: true,
        acceptFirstMouse: true,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          preload: this.preloadPath,
          enableRemoteModule: false,
          sandbox: false
        },
        show: false
      })

      await this.windows.webcam.loadFile('src/windows/webcam-preview.html', {
        query: {
          webcamDeviceId: String(options?.deviceId || 'default')
        }
      })

      try {
        this.windows.webcam.setAlwaysOnTop(true, 'screen-saver')
      } catch (e) {}
      try {
        this.windows.webcam.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      } catch (e) {}
      try {
        this.windows.webcam.setMovable(true)
      } catch (e) {}
      try {
        this.windows.webcam.setHasShadow(false)
      } catch (e) {}
      try {
        this.windows.webcam.setIgnoreMouseEvents(false)
      } catch (e) {}

      this.windows.webcam.on('closed', () => {
        this.windows.webcam = null
        this.stopWebcamTopReassertion()
      })

      this.startWebcamTopReassertion()

      this.windows.webcam.once('ready-to-show', () => {
        try {
          this.windows.webcam.show()
        } catch (e) {}
      })

      setTimeout(() => {
        if (this.windows.webcam && !this.windows.webcam.isDestroyed() && !this.windows.webcam.isVisible()) {
          try {
            this.windows.webcam.show()
          } catch (e) {}
        }
      }, 200)

      return this.windows.webcam
    } catch (error) {
      throw error
    }
  }

  // Full-display transparent overlay the user draws on (pen/circle/arrow) during recording.
  // It covers the display's full bounds, not workArea, so the strokes land inside the
  // screen pixels getDisplayMedia actually captures.
  async createAnnotationOverlayWindow(targetDisplay) {
    try {
      if (this.windows.annotationOverlay && !this.windows.annotationOverlay.isDestroyed()) {
        return this.windows.annotationOverlay
      }

      const display = targetDisplay || screen.getPrimaryDisplay()
      // On Linux the window manager keeps windows clear of the panel and the dock, and a
      // window that does not fit in its monitor's work area gets moved to ANOTHER monitor
      // (a full-size overlay on the display that holds the panel ended up on the other
      // one, away from the toolbar and from what is being recorded). Using the work area
      // means it always fits. Everywhere else the whole display is covered, as before.
      const bounds =
        process.platform === 'linux' && display.workArea
          ? display.workArea
          : display.bounds || display.workArea

      this.windows.annotationOverlay = new BrowserWindow({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        frame: false,
        alwaysOnTop: true,
        resizable: false,
        movable: false,
        skipTaskbar: true,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        focusable: true,
        acceptFirstMouse: true,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          preload: this.preloadPath,
          enableRemoteModule: false,
          sandbox: false,
          backgroundThrottling: false
        },
        show: false
      })

      await this.windows.annotationOverlay.loadFile('src/windows/annotation-overlay.html')

      // A level BELOW the toolbar and the recording controls on purpose: the overlay
      // is full-screen, so sharing their level would let a click-to-draw raise it over
      // them and swallow every click meant for a button.
      try {
        this.windows.annotationOverlay.setAlwaysOnTop(true, 'floating')
      } catch (e) {}
      try {
        this.windows.annotationOverlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      } catch (e) {}
      try {
        this.windows.annotationOverlay.setHasShadow(false)
      } catch (e) {}
      // Click-through by default: the overlay only grabs the mouse while an active draw
      // tool is selected on the toolbar (see setAnnotationInteractive).
      try {
        this.windows.annotationOverlay.setIgnoreMouseEvents(true)
      } catch (e) {}

      // loadFile() is already awaited above, so 'ready-to-show' has usually fired by
      // now and a listener registered here would never run — show it directly.
      try {
        this.windows.annotationOverlay.showInactive()
      } catch (e) {}

      this.windows.annotationOverlay.on('closed', () => {
        this.windows.annotationOverlay = null
      })

      return this.windows.annotationOverlay
    } catch (error) {
      throw error
    }
  }

  async createAnnotationToolbarWindow(targetDisplay) {
    try {
      if (this.windows.annotationToolbar && !this.windows.annotationToolbar.isDestroyed()) {
        return this.windows.annotationToolbar
      }

      const display = targetDisplay || screen.getPrimaryDisplay()
      const workArea = display.workArea || display.bounds || {}
      const originX = typeof workArea.x === 'number' ? workArea.x : 0
      const originY = typeof workArea.y === 'number' ? workArea.y : 0
      const screenH = workArea.height || screen.getPrimaryDisplay().workAreaSize.height

      const { width, height, margins } = WINDOW_CONFIG.annotationToolbar
      const x = originX + margins.left
      const y = originY + Math.max(10, screenH - (height + margins.bottom))

      this.windows.annotationToolbar = new BrowserWindow({
        width,
        height,
        x,
        y,
        frame: false,
        alwaysOnTop: true,
        resizable: false,
        skipTaskbar: true,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        focusable: true,
        acceptFirstMouse: true,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          preload: this.preloadPath,
          enableRemoteModule: false,
          sandbox: false,
          backgroundThrottling: false
        },
        show: false
      })

      await this.windows.annotationToolbar.loadFile('src/windows/annotation-toolbar.html')

      try {
        this.windows.annotationToolbar.setAlwaysOnTop(true, 'screen-saver')
      } catch (e) {}
      try {
        this.windows.annotationToolbar.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      } catch (e) {}
      try {
        this.windows.annotationToolbar.setHasShadow(false)
      } catch (e) {}
      try {
        this.windows.annotationToolbar.setContentProtection(true)
      } catch (e) {}
      try {
        this.windows.annotationToolbar.setMovable(true)
      } catch (e) {}

      try {
        this.windows.annotationToolbar.show()
      } catch (e) {}

      this.windows.annotationToolbar.on('closed', () => {
        this.windows.annotationToolbar = null
        this.stopAnnotationToolbarTopReassertion()
      })

      this.startAnnotationToolbarTopReassertion()

      return this.windows.annotationToolbar
    } catch (error) {
      throw error
    }
  }

  // Interactive = the overlay grabs the mouse to draw; click-through = input passes to
  // whatever is underneath while the drawn strokes stay visible on screen.
  setAnnotationInteractive(interactive) {
    if (this.windows.annotationOverlay && !this.windows.annotationOverlay.isDestroyed()) {
      try {
        this.windows.annotationOverlay.setIgnoreMouseEvents(!interactive)
      } catch (e) {}
    }
  }

  // The overlay is full-screen, so clicking it to draw can raise it over the toolbar and
  // swallow every click meant for a button. Distinct window levels fix that, but the
  // `level` argument of setAlwaysOnTop only applies to macOS and Windows — on Linux both
  // windows share one level and the overlay wins. Re-asserting the toolbar on top is the
  // cross-platform half, and the same thing startWebcamTopReassertion already does.
  startAnnotationToolbarTopReassertion() {
    this.stopAnnotationToolbarTopReassertion()

    this._annotationToolbarTopInterval = setInterval(() => {
      if (!this.windows.annotationToolbar || this.windows.annotationToolbar.isDestroyed()) {
        return this.stopAnnotationToolbarTopReassertion()
      }
      // The recording controls (pause, stop...) get the same treatment, and go last so
      // they stay above the bar: they must answer a click even with a draw tool on.
      try {
        this.windows.annotationToolbar.moveTop()
      } catch (e) {}
      if (this.windows.floating && !this.windows.floating.isDestroyed()) {
        try {
          this.windows.floating.moveTop()
        } catch (e) {}
      }
      // Both can be dragged, so where they sit is refreshed along with the stacking.
      this.sendAnnotationExclusionRects()
    }, 300)
  }

  stopAnnotationToolbarTopReassertion() {
    if (this._annotationToolbarTopInterval) {
      clearInterval(this._annotationToolbarTopInterval)
      this._annotationToolbarTopInterval = null
    }
  }

  // Where the toolbar and the recording controls sit inside the overlay, so the overlay
  // can refuse to paint there: a click that lands on the overlay instead of the button
  // must not scribble over the UI.
  getAnnotationExclusionRects() {
    const overlay = this.windows.annotationOverlay
    if (!overlay || overlay.isDestroyed()) return []

    const rects = []
    try {
      const o = overlay.getBounds()
      ;[this.windows.annotationToolbar, this.windows.floating].forEach(win => {
        if (!win || win.isDestroyed()) return
        const b = win.getBounds()
        rects.push({ x: b.x - o.x, y: b.y - o.y, width: b.width, height: b.height })
      })
    } catch (e) {}
    return rects
  }

  sendAnnotationExclusionRects() {
    const overlay = this.windows.annotationOverlay
    if (!overlay || overlay.isDestroyed()) return
    try {
      overlay.webContents.send('annotation:toolbar-rect', this.getAnnotationExclusionRects())
    } catch (e) {}
  }

  closeAnnotationWindows() {
    this.closeWindow('annotationOverlay')
    this.closeWindow('annotationToolbar')
  }

  // Every window that only exists for the duration of a recording. Named as a set so
  // stop/discard/restart tear down the same thing, and a future overlay is added once.
  closeRecordingOverlays() {
    this.closeWindow('floating')
    this.closeWindow('webcam')
    this.closeAnnotationWindows()
  }

  getWindow(type) {
    return this.windows[type] || null
  }

  closeWindow(type) {
    const window = this.windows[type]
    if (window && !window.isDestroyed()) {
      window.close()
      this.windows[type] = null
    }
  }

  closeAllWindows() {
    Object.keys(this.windows).forEach(type => {
      this.closeWindow(type)
    })
  }

  showMainWindow(focus = true) {
    if (this.windows.main && !this.windows.main.isDestroyed()) {
      if (!this.mainWindowHasBeenShown) {
        this.mainWindowHasBeenShown = true

        this.windows.main.show()

        if (this.mainWindowStartMinimized) {
          this.windows.main.minimize()
          return
        }
      }

      if (focus) {
        if (this.windows.main.isMinimized()) {
          this.windows.main.restore()
        }
        this.windows.main.show()
        this.windows.main.focus()
      } else {
        if (typeof this.windows.main.showInactive === 'function') {
          this.windows.main.showInactive()
        } else {
          this.windows.main.show()
        }
      }
    }
  }

  minimizeMainWindow() {
    if (this.windows.main && !this.windows.main.isDestroyed()) {
      this.windows.main.minimize()
    }
  }

  showToast(options = {}, onClickCallback, durationMs = TOAST_DURATION_MS) {
    try {
      const { ipcMain } = require('electron')
      const targetDisplay = this.lastRecordingDisplay || screen.getPrimaryDisplay()
      const workArea = targetDisplay.workArea || targetDisplay.bounds
      const { width, height, x: areaX, y: areaY } = workArea
      const toastW = 340
      const toastH = 82
      const margin = 16
      const x = areaX + width - toastW - margin
      const y = areaY + height - toastH - margin
      const toastId = Date.now().toString()

      const toastPreloadPath = path.join(__dirname, '../preload-toast.js')

      const toast = new BrowserWindow({
        width: toastW,
        height: toastH,
        x,
        y,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        focusable: true,
        type: process.platform === 'linux' ? 'notification' : undefined,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        closable: true,
        show: false,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: false,
          preload: toastPreloadPath
        }
      })

      const params = new URLSearchParams({
        toastId,
        mode: options.mode || (options.count ? 'autosave' : 'ready'),
        count: String(options.count || 1),
        names: (options.names || []).join('|'),
        duration: String(durationMs)
      })
      toast.loadFile(path.join(__dirname, '../windows/toast.html'), { search: params.toString() })

      const removeListeners = () => {
        ipcMain.removeListener('toast-clicked', clickHandler)
        ipcMain.removeListener('toast-hover', hoverHandler)
      }

      const clickHandler = (event, id) => {
        if (id !== toastId) return
        removeListeners()
        if (!toast.isDestroyed()) toast.close()
        if (onClickCallback) onClickCallback()
      }

      let autoClose = null
      let remaining = durationMs + 200
      let countdownStart = Date.now()

      const armAutoClose = () => {
        countdownStart = Date.now()
        autoClose = setTimeout(() => {
          removeListeners()
          if (!toast.isDestroyed()) toast.close()
        }, remaining)
      }

      // The toast is clickable, so it must not vanish from under the pointer:
      // hovering holds it open and leaving gives it back the time it had left.
      const hoverHandler = (event, id, hovering) => {
        if (id !== toastId) return
        if (hovering) {
          if (autoClose) clearTimeout(autoClose)
          autoClose = null
          remaining = Math.max(TOAST_HOVER_GRACE_MS, remaining - (Date.now() - countdownStart))
        } else if (!autoClose) {
          armAutoClose()
        }
      }

      ipcMain.on('toast-clicked', clickHandler)
      ipcMain.on('toast-hover', hoverHandler)
      armAutoClose()

      toast.once('closed', () => {
        if (autoClose) clearTimeout(autoClose)
        removeListeners()
      })

      toast.once('ready-to-show', () => {
        toast.showInactive()
        toast.setAlwaysOnTop(true, 'screen-saver')
      })
    } catch (e) {}
  }

  moveFloatingWindow(deltaX, deltaY) {
    if (this.windows.floating && !this.windows.floating.isDestroyed()) {
      const [currentX, currentY] = this.windows.floating.getPosition()
      this.windows.floating.setPosition(currentX + deltaX, currentY + deltaY)
    }
  }

  startFloatingDrag() {
    if (this._dragInterval) clearInterval(this._dragInterval)
    if (!this.windows.floating || this.windows.floating.isDestroyed()) return

    const cursor = screen.getCursorScreenPoint()
    const [winX, winY] = this.windows.floating.getPosition()
    this._dragOffsetX = cursor.x - winX
    this._dragOffsetY = cursor.y - winY

    this._dragInterval = setInterval(() => {
      if (!this.windows.floating || this.windows.floating.isDestroyed()) {
        return this.stopFloatingDrag()
      }
      const pos = screen.getCursorScreenPoint()
      this.windows.floating.setPosition(
        Math.round(pos.x - this._dragOffsetX),
        Math.round(pos.y - this._dragOffsetY)
      )
    }, 16)
  }

  stopFloatingDrag() {
    if (this._dragInterval) {
      clearInterval(this._dragInterval)
      this._dragInterval = null
    }
  }

  // Presentation apps (Keynote/PowerPoint Slide Show, Google Slides fullscreen, etc.)
  // re-assert their own topmost window level on every interaction (e.g. each click to
  // advance a slide). setAlwaysOnTop() only fixes the window's level at the moment it's
  // called, so without periodic reassertion the presentation wins the z-order fight and
  // the webcam window gets progressively covered, click by click (ticket #123889).
  startWebcamTopReassertion() {
    this.stopWebcamTopReassertion()

    this._webcamTopInterval = setInterval(() => {
      if (!this.windows.webcam || this.windows.webcam.isDestroyed()) {
        return this.stopWebcamTopReassertion()
      }
      try {
        this.windows.webcam.setAlwaysOnTop(true, 'screen-saver')
      } catch (e) {}
      try {
        this.windows.webcam.moveTop()
      } catch (e) {}
    }, 500)
  }

  stopWebcamTopReassertion() {
    if (this._webcamTopInterval) {
      clearInterval(this._webcamTopInterval)
      this._webcamTopInterval = null
    }
  }

  resizeFloatingWindow(width, height) {
    if (this.windows.floating && !this.windows.floating.isDestroyed()) {
      const [currentX, currentY] = this.windows.floating.getPosition()
      this.windows.floating.setSize(width, height)
      this.windows.floating.setPosition(currentX, currentY)
    }
  }

  getAppIcon() {
    const platform = process.platform
    if (platform === 'darwin') {
      return path.join(__dirname, '../icon.icns')
    } else if (platform === 'win32') {
      return path.join(__dirname, '../icon.ico')
    } else {
      return path.join(__dirname, '../icon.png')
    }
  }

  hasOpenWindows() {
    return Object.values(this.windows).some(window => window && !window.isDestroyed())
  }

  getWindowCount() {
    return Object.values(this.windows).filter(window => window && !window.isDestroyed()).length
  }

  async createDriveAccountsWindow() {
    try {
      const mainWin = this.windows.main
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.webContents.send('show-drive-accounts')
        return mainWin
      }

      return null
    } catch (error) {
      return null
    }
  }

  async createYouTubeAccountsWindow() {
    try {
      const mainWin = this.windows.main
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.webContents.send('show-youtube-accounts')
        return mainWin
      }

      return null
    } catch (error) {
      return null
    }
  }

}

module.exports = WindowManager
