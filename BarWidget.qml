import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Ui
import "lib/Model.js" as Model

// The bar item: the next prayer and the time remaining, for example
// "Asr 15:42 · 1h12". A click opens the day panel.
//
// It re-reads the settings file itself and recomputes the times instead of
// asking the service: the computation costs only a few operations, and the bar
// stays correct even if the service is not loaded yet.
BarWidget {
  id: root
  moduleName: Model.PLUGIN_ID

  readonly property string home: Quickshell.env("HOME")
  readonly property string configPath: Model.configDir(home, Quickshell.env("XDG_CONFIG_HOME")) + "/config.json"

  property var config: Model.defaults()
  property var weatherLocation: null
  readonly property var location: Model.effectiveLocation(config, weatherLocation)
  property var day: null

  // The texts follow Omarchy's language, live, with the prayer names and the
  // times as the settings want them.
  readonly property Language language: Language {}
  readonly property var tr: Model.reader(language.lookup, config)

  readonly property string displayText: Model.barText(day, config, tr)

  // Alert color during the first minutes of a prayer and the last five
  // minutes before it, as the panel's countdown.
  readonly property bool highlighted: Model.isAlert(day)

  // Vertical bar: a narrow column, so a short name and then the time
  // remaining.
  readonly property var verticalLines: Model.barLines(day, tr)

  function recompute() {
    root.day = Model.buildDay(new Date(), root.config, root.location)
  }

  function refresh() {
    configFile.reload()
    weatherFile.reload()
    recompute()
  }

  // Settings changed in the panel's settings view: taken here at once, so
  // the bar and the panel follow without waiting, and written to the file,
  // atomically, so it is never left half-written. The service and the
  // widgets on the other monitors follow through their file watchers.
  function saveConfig(next) {
    root.config = next
    configFile.setText(Model.serializeConfig(next))
  }

  // The settings view's test button. The service sends every notification,
  // the test one included: it is asked through its IPC target, as from the
  // command line (omarchy-shell salat test).
  function sendTestNotification() {
    Util.execArgv(["omarchy-shell", "-q", Model.IPC_TARGET, "test"])
  }

  onConfigChanged: recompute()
  onLocationChanged: recompute()

  // ---------------------------------------------------------------- files

  FileView {
    id: configFile
    path: root.configPath
    watchChanges: true
    atomicWrites: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      var parsed = Model.parseConfig(text())
      if (parsed) root.config = parsed
      root.configMissing = false
    }
    onLoadFailed: function(error) {
      if (error !== FileViewError.FileNotFound) return
      root.config = Model.defaults()
      root.configMissing = true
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

  // The settings file is created by the service on first run, and Omarchy's
  // weather location can appear at any time: while either is missing, it is
  // re-read every few seconds.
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

  // The countdown is to the minute: recomputing every five seconds is enough,
  // and it catches up by itself after suspend.
  Timer {
    interval: 5000
    running: true
    repeat: true
    triggeredOnStart: true
    onTriggered: root.recompute()
  }

  // ---------------------------------------------------------------- panel
  //
  // The bar tracks the widget placed in its slot, not the panel it contains:
  // open, close and opened therefore live here and are relayed.
  readonly property bool opened: panelLoader.item ? panelLoader.item.opened === true : false
  readonly property bool popoutSwitchClosing: panelLoader.item ? panelLoader.item.popoutSwitchClosing === true : false

  function open() {
    if (panelLoader.item) panelLoader.item.open()
  }

  function close() {
    if (panelLoader.item) panelLoader.item.close()
  }

  function togglePanel() {
    if (panelLoader.item) panelLoader.item.toggle()
  }

  function openSettings() {
    if (panelLoader.item) panelLoader.item.openSettings()
  }

  function closeForPopoutSwitch() {
    if (panelLoader.item) panelLoader.item.closeForPopoutSwitch()
  }

  function injectPanel() {
    var target = panelLoader.item
    if (!target) return
    if ("bar" in target) target.bar = root.bar
    if ("settings" in target) target.settings = root.settings
    if ("anchorItem" in target) target.anchorItem = button
    if ("hostWidget" in target) target.hostWidget = root
  }

  // The bar's "panel open" marker spans the width of the text, as for the
  // clock.
  readonly property real openPanelIndicatorWidth: button.labelWidth
  readonly property real openPanelIndicatorHeight: Math.max(Style.space(10), Math.round(Style.bar.iconSlot * 0.55))

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  onBarChanged: injectPanel()
  onSettingsChanged: injectPanel()

  Loader {
    id: panelLoader
    active: true
    source: Qt.resolvedUrl("Panel.qml")
    visible: false
    onLoaded: {
      root.injectPanel()
      Qt.callLater(root.injectPanel)
    }
  }

  // omarchy-shell io.github.medafkir.salat toggle     (for a keyboard shortcut)
  // omarchy-shell io.github.medafkir.salat settings   (the panel's settings view)
  ShellIpc {
    target: Model.PLUGIN_ID

    function open(): void { root.open() }
    function close(): void { root.close() }
    function show(): void { root.open() }
    function hide(): void { root.close() }
    function toggle(): void { root.togglePanel() }
    function settings(): void { root.openSettings() }
    function refresh(): void { root.broadcast("refresh") }
  }

  WidgetButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: root.vertical ? "" : root.displayText
    labelVisible: !root.vertical
    hasVisualContent: root.vertical ? root.verticalLines.length > 0 : text !== ""
    fixedHeight: root.vertical ? root.verticalLines.length * Style.bar.iconSlot : -1
    horizontalMargin: 8.75
    verticalPadding: 8.75
    active: root.highlighted
    tooltipText: Model.tooltipText(root.day, root.tr)
    // A text to read, not an icon to press: no press effect.
    pressFeedbackButtons: Qt.NoButton

    onPressed: function(b) {
      if (b === Qt.MiddleButton) root.refresh()
      else root.togglePanel()
    }

    Column {
      visible: root.vertical
      anchors.fill: parent

      Repeater {
        model: root.verticalLines

        OpticalGlyph {
          required property string modelData
          width: button.width
          height: Style.bar.iconSlot
          text: modelData
          fontFamily: button.fontFamily
          fontSize: modelData.length > 3 ? button.fontSize * 0.85 : button.fontSize
          color: button.active && button.useActiveColor ? button.activeColor : button.foreground
        }
      }
    }
  }
}
