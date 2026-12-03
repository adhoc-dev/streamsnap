const { ipcMain, globalShortcut } = require('electron')

// Only registered while a draw tool is active, never in cursor mode: these are plain
// editing keys, and holding them system-wide would break undo in whatever app is being
// demoed the moment the user goes back to interacting with it.
const DRAW_SHORTCUTS = {
  'CommandOrControl+Z': 'undo',
  Escape: 'close'
}

const DRAW_TOOLS = ['pen', 'arrow', 'rect', 'circle']
const DEFAULT_DRAW_TOOL = 'arrow'

class AnnotationHandlers {
  constructor(app) {
    this.app = app
    this.setupHandlers()
    // The recording shortcuts are re-registered as a set (see RecordingManager), so the
    // one that opens the markup bar is handed to it instead of being grabbed here.
    this.app.recordingManager.onAnnotateShortcut = () => this.toggleFromShortcut()
  }

  async getDefaultTool() {
    try {
      const settings = await this.app.getSettings()
      if (DRAW_TOOLS.includes(settings?.defaultAnnotationTool)) return settings.defaultAnnotationTool
    } catch (e) {}
    return DEFAULT_DRAW_TOOL
  }

  // Opens the markup bar with the configured tool already selected, so drawing starts
  // with the first click; or closes it, dropping everything drawn.
  async toggleAnnotation() {
    const overlay = this.app.windowManager.getWindow('annotationOverlay')
    if (overlay && !overlay.isDestroyed()) {
      this.closeAnnotation()
      return { success: true, open: false }
    }

    const targetDisplay = this.app.recordingManager.getTargetDisplay()
    const created = await this.app.windowManager.createAnnotationOverlayWindow(targetDisplay)
    // Stopping, discarding or restarting the recording tears these windows down by
    // another path; without this the shortcuts would stay grabbed system-wide.
    created.once('closed', () => this.unregisterDrawShortcuts())
    await this.app.windowManager.createAnnotationToolbarWindow(targetDisplay)
    this.app.windowManager.sendAnnotationExclusionRects()
    this.setTool(await this.getDefaultTool())
    return { success: true, open: true }
  }

  async toggleFromShortcut() {
    try {
      const result = await this.toggleAnnotation()
      // The recording controls hold the state of their markup button.
      this.sendToWindow('floating', result.open ? 'annotation:opened' : 'annotation:closed')
    } catch (e) {}
  }

  setupHandlers() {
    ipcMain.handle('annotation:toggle', async () => {
      try {
        return await this.toggleAnnotation()
      } catch (error) {
        return { success: false, error: error.message }
      }
    })

    ipcMain.handle('annotation:close', () => {
      this.closeAnnotation()
      this.sendToWindow('floating', 'annotation:closed')
      return { success: true }
    })

    ipcMain.handle('annotation:set-tool', (event, tool) => {
      try {
        this.setTool(tool)
        return { success: true }
      } catch (error) {
        return { success: false, error: error.message }
      }
    })

    ipcMain.handle('annotation:set-color', (event, color) => {
      this.sendToWindow('annotationOverlay', 'annotation:color-changed', color)
      return { success: true }
    })

    ipcMain.handle('annotation:undo', () => {
      this.sendToWindow('annotationOverlay', 'annotation:undo')
      return { success: true }
    })

    ipcMain.handle('annotation:clear', () => {
      this.sendToWindow('annotationOverlay', 'annotation:clear')
      return { success: true }
    })
  }

  setTool(tool) {
    this.app.windowManager.setAnnotationInteractive(tool !== 'cursor')
    this.sendToWindow('annotationOverlay', 'annotation:tool-changed', tool)
    // The toolbar highlights the tool itself when the click comes from its own buttons;
    // this is for the ones a shortcut switched.
    this.sendToWindow('annotationToolbar', 'annotation:tool-changed', tool)

    if (tool === 'cursor') {
      this.unregisterDrawShortcuts()
    } else {
      this.registerDrawShortcuts()
    }
  }

  registerDrawShortcuts() {
    if (this._drawShortcutsOn) return
    this._drawShortcutsOn = true

    Object.entries(DRAW_SHORTCUTS).forEach(([accelerator, action]) => {
      try {
        globalShortcut.register(accelerator, () => {
          if (action === 'undo') {
            this.sendToWindow('annotationOverlay', 'annotation:undo')
          } else {
            // Same as the bar's cross: closes it and wipes what was drawn.
            this.closeAnnotation()
            this.sendToWindow('floating', 'annotation:closed')
          }
        })
      } catch (e) {}
    })
  }

  unregisterDrawShortcuts() {
    if (!this._drawShortcutsOn) return
    this._drawShortcutsOn = false

    Object.keys(DRAW_SHORTCUTS).forEach(accelerator => {
      try {
        globalShortcut.unregister(accelerator)
      } catch (e) {}
    })
  }

  closeAnnotation() {
    this.unregisterDrawShortcuts()
    this.app.windowManager.closeAnnotationWindows()
  }

  sendToWindow(type, channel, payload) {
    const win = this.app.windowManager.getWindow(type)
    if (win && !win.isDestroyed()) {
      try {
        win.webContents.send(channel, payload)
      } catch (e) {}
    }
  }
}

module.exports = AnnotationHandlers
