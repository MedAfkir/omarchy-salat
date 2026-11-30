import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import "lib/Model.js" as Model

// The only part of the plugin that acts: the notifications.
//
// Omarchy mounts a service once per session, whereas the bar widget exists
// once per monitor. Sending the notifications from here avoids getting two of
// them on a two-monitor desktop.
//
// Firing relies on a two-second tick that compares wall-clock time with the
// day's schedule, not on a timer armed hours in advance: a Qt timer freezes
// during suspend and ignores a clock or time-zone change, whereas recomputing
// everything on each tick stays correct.
Item {
  id: root

  // Injected by omarchy-shell on load.
  property var shell: null
  property var manifest: null

  readonly property string home: Quickshell.env("HOME")
  readonly property string configDir: Model.configDir(home, Quickshell.env("XDG_CONFIG_HOME"))
  readonly property string stateDir: Model.stateDir(home, Quickshell.env("XDG_STATE_HOME"))

  property var config: Model.defaults()
  property var weatherLocation: null
  readonly property var location: Model.effectiveLocation(config, weatherLocation)
  property var day: null

  // Stamps of the announcements already made (see Model.announceStamp), kept
  // on disk: a shell restart must not repeat an announcement.
  property var fired: []

  // An announcement missed by less than 90 seconds is still sent; beyond that
  // (waking up from suspend), it is recorded silently.
  readonly property int graceSeconds: 90

  // Nothing is sent until the directories exist and both files have been
  // read: otherwise the state written on the first tick would be lost.
  property bool dirsReady: false
  property bool configLoaded: false
  property bool firedLoaded: false
  readonly property bool ready: dirsReady && configLoaded && firedLoaded

  // ---------------------------------------------------------------- files

  // Directories first: an atomic write replaces the file by renaming, which
  // requires the directory to exist.
  Process {
    id: dirs
    command: ["mkdir", "-p", root.configDir, root.stateDir]
    onExited: {
      root.dirsReady = true
      configFile.reload()
      firedFile.reload()
    }
  }

  // Quickshell does not watch a file that does not exist yet: while a file is
  // missing, it is re-read every few seconds.
  property bool configMissing: false
  property bool weatherMissing: false

  Timer {
    interval: 3000
    repeat: true
    running: root.configMissing || root.weatherMissing
    onTriggered: {
      if (root.configMissing) configFile.reload()
      if (root.weatherMissing) weatherFile.reload()
    }
  }

  FileView {
    id: configFile
    path: root.configDir + "/config.json"
    watchChanges: true
    atomicWrites: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      // A file being edited may be invalid JSON: the last valid settings are
      // kept in that case.
      var parsed = Model.parseConfig(text())
      if (parsed) root.config = parsed
      root.configMissing = false
      root.configLoaded = true
    }
    onLoadFailed: function(error) {
      root.configLoaded = true
      if (error !== FileViewError.FileNotFound) {
        console.warn("salat: cannot read " + path + ": " + error)
        return
      }
      // First run: the file is created with the default values, so that the
      // user has something to edit.
      root.config = Model.defaults()
      root.configMissing = true
      if (root.dirsReady) configFile.setText(Model.serializeConfig(root.config))
    }
    onSaveFailed: function(error) { console.warn("salat: cannot write " + path + ": " + error) }
  }

  FileView {
    id: weatherFile
    path: Model.weatherLocationPath(root.home)
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      root.weatherLocation = Model.parseWeatherLocation(text())
      root.weatherMissing = false
    }
    onLoadFailed: function(error) {
      root.weatherLocation = null
      root.weatherMissing = error === FileViewError.FileNotFound
    }
  }

  FileView {
    id: firedFile
    path: root.stateDir + "/notifications.json"
    atomicWrites: true
    printErrors: false
    onLoaded: {
      root.fired = Model.parseFired(text())
      root.firedLoaded = true
    }
    onLoadFailed: function(error) {
      // Missing on first run, which amounts to an empty list.
      if (error !== FileViewError.FileNotFound) console.warn("salat: cannot read " + path + ": " + error)
      root.firedLoaded = true
    }
    onSaveFailed: function(error) { console.warn("salat: cannot write " + path + ": " + error) }
  }

  // ---------------------------------------------------------------- notifications

  // Goes through Omarchy's tool, which respects Do Not Disturb: a held-back
  // notification stays available in the history.
  function send(alert) {
    var t = Model.notificationText(alert)
    Util.execArgv(["omarchy-notification-send",
      "--app-name", Model.APP_NAME,
      "-g", t.glyph,
      "-u", "normal",
      t.headline, t.body])
  }

  function tick() {
    if (!root.ready) return
    var now = new Date()
    root.day = Model.buildDay(now, root.config, root.location)
    if (!root.day) return

    var due = Model.dueAlerts(root.day.schedule, now.getTime(), root.config, root.fired, root.graceSeconds)
    if (due.alerts.length === 0 && due.silent.length === 0) return

    var next = root.fired.slice()
    for (var i = 0; i < due.silent.length; i++) next.push(due.silent[i])
    for (var j = 0; j < due.alerts.length; j++) {
      next.push(due.alerts[j].stamp)
      root.send(due.alerts[j])
    }
    root.fired = Model.trimFired(next)
    firedFile.setText(Model.serializeFired(root.fired))
  }

  Timer {
    interval: 2000
    running: true
    repeat: true
    triggeredOnStart: true
    onTriggered: root.tick()
  }

  // ---------------------------------------------------------------- IPC
  //
  //   omarchy-shell salat next     next prayer
  //   omarchy-shell salat today    today's times
  //   omarchy-shell salat test     sends a test notification
  //   omarchy-shell salat reload   re-reads the settings
  ShellIpc {
    target: Model.IPC_TARGET

    function next(): string {
      if (!root.day) return "aucune position configurée"
      if (!root.day.next) return "inconnu"
      return Model.label(root.day.next.key) + " " + Model.formatTime(root.day.next.date)
        + " (" + Model.formatCountdownLong(root.day.remainingMs) + ")"
    }

    function today(): string {
      if (!root.day) return "aucune position configurée"
      var out = []
      for (var i = 0; i < root.day.rows.length; i++) {
        var row = root.day.rows[i]
        out.push(Model.label(row.key) + " " + Model.formatTime(row.date))
      }
      return out.join("  ")
    }

    function test(): void {
      var entry = root.day && root.day.next ? root.day.next : { key: "asr", date: new Date() }
      root.send({ kind: "time", entry: entry, stamp: "", minutes: 0 })
    }

    function reload(): void {
      configFile.reload()
      weatherFile.reload()
      root.tick()
    }
  }

  Component.onCompleted: {
    dirs.running = true
    weatherFile.reload()
  }
}
