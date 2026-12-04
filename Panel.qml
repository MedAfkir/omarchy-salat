import QtQuick
import QtQuick.Shapes
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "lib/Model.js" as Model

// The panel that opens on a click in the bar. Two views on one surface:
//   the day       the next prayer, the day's six times, the Gregorian and
//                 Hijri dates, the location and the calculation method;
//                 until a method is confirmed, the method of the user's
//                 region, to confirm or to change in the settings;
//   the settings  the location (Omarchy's weather location, a city searched
//                 for, coordinates typed), the calculation settings, a
//                 table of the day's times with their shifts, Jumu'a's
//                 fixed time, the display, the Hijri date's adjustment and
//                 the notifications, changed here and written to the file
//                 by the widget;
//                 reached from the day view (the gear, Enter or S) and from
//                 the widget's IPC (settings). Escape goes back to the day.
//
// It has no data of its own: it reads the day computed by the widget that
// hosts it (hostWidget.day) and the instant it was computed at
// (hostWidget.nowMs), both renewed every five seconds, and the settings
// it read from the file (hostWidget.config); a change is applied through
// Model and written by the widget (hostWidget.saveConfig). The city search
// is the plugin's only network access, run from here alone. Its texts follow
// Omarchy's language; for a right-to-left language, KeyboardPanel mirrors the
// layout.
Panel {
  id: root
  moduleName: Model.PLUGIN_ID
  ipcTarget: Model.PLUGIN_ID + ".panel"
  manageIpc: false

  // Injected by BarWidget.injectPanel().
  property var anchorItem: null
  property var hostWidget: null

  // The bar identifies a panel by the widget placed in its slot.
  readonly property var barIdentity: hostWidget || root

  readonly property var day: hostWidget ? hostWidget.day : null
  readonly property var config: hostWidget ? hostWidget.config : Model.defaults()
  // Renewed with the day, location or not: the dates turn at midnight.
  readonly property real nowMs: hostWidget ? hostWidget.nowMs : Date.now()

  // Omarchy's language, with the prayer names and the times as the settings
  // want them.
  readonly property Language language: Language {}
  readonly property var tr: Model.reader(language.lookup, config)

  readonly property color fg: bar ? bar.foreground : Commons.Color.foreground
  readonly property color dim: Qt.rgba(fg.r, fg.g, fg.b, 0.6)
  readonly property color faint: Qt.rgba(fg.r, fg.g, fg.b, 0.25)
  readonly property color accent: bar ? bar.urgent : Commons.Color.urgent
  readonly property string fontFamily: bar ? bar.fontFamily : Style.font.family

  // The header's window on the sky. The sky takes the real sky's colors by
  // the sun's altitude, whatever the theme. Its ground is the panel's own
  // surface, opaque, so the texts on it read in the theme's colors, light or
  // dark, and a little darker, so that the window stands out from the panel
  // as one piece instead of a lone block of sky.
  readonly property var header: Model.panelHeader(day, tr)
  readonly property var sky: Model.sky(day)
  readonly property color ground: Qt.darker(Qt.rgba(Commons.Color.popups.background.r,
    Commons.Color.popups.background.g, Commons.Color.popups.background.b, 1), 1.3)
  // The sun's own color, and the moon's and the stars', natural like the
  // sky's.
  readonly property color sunColor: "#f6d59a"
  readonly property color moonColor: "#c0caf5"

  // A row of the day's list; the sky window is about three of them high.
  readonly property real rowHeight: Style.space(28)

  readonly property string locationLine: day ? Model.locationText(day.location, tr) : ""

  // Today's date in Omarchy's language, written the way Omarchy's clock
  // writes dates.
  readonly property string dateLine: new Date(nowMs)
    .toLocaleDateString(Qt.locale(Commons.I18n.formatLocale), tr.t("panel.dateFormat"))
  // And its Hijri date, the settings' adjustment applied.
  readonly property string hijriLine: Model.hijriText(new Date(nowMs), config, tr)

  function isNext(row) {
    return day !== null && day.next !== null && day.next.dayOffset === 0 && day.next.key === row.key
  }

  function isPast(row) {
    return row.date !== null && row.date.getTime() <= nowMs
  }

  function switchPanel(direction) {
    if (root.bar && typeof root.bar.switchPanelFrom === "function")
      return root.bar.switchPanelFrom(root.barIdentity, direction)
    return false
  }

  // ---------------------------------------------------------------- views

  // The view shown: "day" or "settings". The panel opens on the day; the
  // widget's IPC command settings opens it on the settings.
  property string view: "day"

  // A list open over the settings view closes with the view.
  signal dismissLists()

  // Also from the IPC while the settings show already: a list open closes, a
  // number typed is applied, and the cursor goes back to the first field, or
  // to the field of path, shown ("method", from the method suggestion).
  function showSettings(fromKeyboard, path) {
    root.dismissLists()
    root.releaseKeys()
    root.resetSearch()
    root.problem = null
    root.cursor = 0
    root.chip = 0
    root.cursorActive = fromKeyboard === true
    settingsScroll.contentY = 0
    root.view = "settings"
    if (path) {
      root.cursor = Math.max(0, root.fieldIndex(path))
      root.cursorActive = true
      Qt.callLater(root.revealCursor)
    }
    if (root.opened) keyCatcher.forceActiveFocus()
  }

  // Back to the day, from Escape or the back button.
  function showDay() {
    root.leaveSettings()
    keyCatcher.forceActiveFocus()
  }

  // Closes what the settings view has open, a typed number applied, a city
  // search dropped, and shows the day.
  function leaveSettings() {
    root.dismissLists()
    root.releaseKeys()
    root.resetSearch()
    root.problem = null
    root.suggestionCursor = -1
    root.view = "day"
  }

  // omarchy-shell io.github.medafkir.salat settings
  function openSettings() {
    root.showSettings(true)
    if (!root.opened) root.open()
  }

  onOpenedChanged: {
    if (root.opened) root.readTimeZone()
    else root.leaveSettings()
  }

  // ---------------------------------------------------------------- method suggestion
  //
  // Until a method is confirmed, the day view suggests the method of the
  // country of the computer's time zone (Model.methodSuggestion), the times
  // following the Muslim World League meanwhile: Confirm applies it, Choose
  // another opens the settings on the method, where a method chosen is
  // confirmed as well. Either way the suggestion is gone for good.
  readonly property var suggestion: Model.methodSuggestion(config, tr, timeZone)

  // The computer's time zone, "Europe/Paris", read from /etc/localtime
  // (Model.TIME_ZONE_COMMAND) when the panel is made, with the widget, and
  // each time it opens while no method is confirmed, so that a time zone
  // changed since shows; "" until read, or when it cannot be.
  property string timeZone: ""

  function readTimeZone() {
    if (root.suggestion && !timeZoneProcess.running) timeZoneProcess.running = true
  }

  Process {
    id: timeZoneProcess
    command: Model.TIME_ZONE_COMMAND
    stdout: StdioCollector {
      waitForEnd: true
      onStreamFinished: root.timeZone = Model.timeZoneOf(text)
    }
  }

  Component.onCompleted: root.readTimeZone()
  // The button under the keyboard cursor, in the row's order: Choose
  // another, then Confirm; none until a key or the mouse shows it. h and l
  // walk the two, Enter takes the one under the cursor.
  readonly property int chooseButton: 0
  readonly property int confirmButton: 1
  property int suggestionCursor: -1

  // The first key shows the cursor on Confirm, as Omarchy's confirmations
  // stand on theirs.
  function moveSuggestionCursor(dx) {
    if (!root.suggestion) return
    if (root.suggestionCursor < 0) root.suggestionCursor = root.confirmButton
    else root.suggestionCursor = Math.max(root.chooseButton, Math.min(root.confirmButton, root.suggestionCursor + dx))
  }

  function confirmSuggestion() {
    if (!root.suggestion) return
    root.suggestionCursor = -1
    root.setField("method", root.suggestion.method)
  }

  function chooseAnotherMethod(fromKeyboard) {
    root.suggestionCursor = -1
    root.showSettings(fromKeyboard, "method")
  }

  // ---------------------------------------------------------------- settings view
  //
  // Its fields come from Model, for the settings as the widget last read
  // them: an edit of the file by hand shows here. The rows are kept while
  // only values change, and rebuilt when the list itself does (Custom
  // chosen, Isha timed by minutes, notifications turned on or off).
  readonly property var fields: Model.settingsFields(config)
  readonly property string fieldPaths: fields.map(function(field) { return field.path }).join(" ")

  // The table of the day's times and their shifts: its hint and headings;
  // its time column, from the start edge, clear of a prayer's name; its − / +
  // kept off the row's end, inside the cursor's highlight, their heading
  // with them.
  readonly property var shiftsTable: Model.shiftsTable(tr)
  readonly property real shiftTimeColumn: Math.round(settingsColumn.width * 0.4)
  readonly property real shiftEndMargin: Style.space(4)
  // A shifted time reads in the theme's accent color.
  readonly property color shiftedColor: Commons.Color.accent

  function fieldAt(path) {
    var index = root.fieldIndex(path)
    return index < 0 ? null : root.fields[index]
  }

  function fieldIndex(path) {
    for (var i = 0; i < root.fields.length; i++)
      if (root.fields[i].path === path) return i
    return -1
  }

  // The keyboard cursor, on a field: shown once the keyboard moves it or the
  // mouse points at a field. j and k move it, h and l change the value or
  // walk a row of chips, Enter types a number, opens a list, turns a switch
  // over or toggles the chip under the cursor.
  property int cursor: 0
  property bool cursorActive: false
  // On a row of chips (the times that notify), the chip the cursor stands
  // on; the first when the cursor comes to the row.
  property int chip: 0
  // While a number is typed in a field, or a list is open, the keys are
  // theirs.
  property string editingPath: ""
  property bool choosing: false
  // The last value refused, and why, under its field.
  property var problem: null
  readonly property string problemText: Model.problemText(problem, tr)

  // The keys go back to the cursor: a list closed, a number no longer typed.
  function releaseKeys() {
    root.editingPath = ""
    root.choosing = false
  }

  // The rows are rebuilt when the list of fields changes: a list open or a
  // number being typed goes with its row, and the keys come back to the
  // cursor instead of staying with it.
  onFieldPathsChanged: {
    root.cursor = Math.max(0, Math.min(root.cursor, root.fields.length - 1))
    root.releaseKeys()
    if (root.opened) keyCatcher.forceActiveFocus()
  }

  // A change goes through Model, which refuses an invalid value with its
  // reason; an accepted one is written by the widget, which takes it at
  // once.
  function applyResult(result) {
    if (result.problem) {
      root.problem = result.problem
      return
    }
    root.problem = null
    if (root.hostWidget && Model.serializeConfig(result.config) !== Model.serializeConfig(root.config))
      root.hostWidget.saveConfig(result.config)
  }

  // A time typed reads with the clock's AM/PM markers.
  function setField(path, value) {
    root.applyResult(Model.applySetting(root.config, path, value, root.tr))
  }

  // h or l on the cursor's field: its value a step down or up, or, on a row
  // of chips, the cursor to the next chip, as Omarchy's ButtonGroup walks
  // its chips.
  function stepField(direction) {
    var field = root.fields[root.cursor]
    if (!field) return
    if (field.kind === "switches")
      root.chip = Math.max(0, Math.min(field.options.length - 1, root.chip + direction))
    else
      root.stepPath(field.path, direction)
  }

  function stepPath(path, direction) {
    root.applyResult(Model.stepSetting(root.config, path, direction))
  }

  function cycleField(path) {
    root.applyResult(Model.cycleSetting(root.config, path))
  }

  // A field taken from the keyboard or the mouse, to type in or choose from:
  // the cursor goes there, and the last refusal is forgotten.
  function takeField(index) {
    root.problem = null
    root.cursorActive = true
    root.cursor = index
  }

  function moveCursor(delta) {
    // The first key shows the cursor where it is.
    if (!root.cursorActive) {
      root.cursorActive = true
      if (delta >= 0) return
    }
    root.problem = null
    var next = Math.max(0, Math.min(root.fields.length - 1, root.cursor + delta))
    if (next !== root.cursor) root.chip = 0
    root.cursor = next
    Qt.callLater(root.revealCursor)
  }

  // The mouse points at a field, or at one of its chips: the cursor follows,
  // unless a number is being typed or a list is open.
  function pointAt(index, chip) {
    if (root.editingPath !== "" || root.choosing) return
    root.cursorActive = true
    root.cursor = index
    if (chip !== undefined) root.chip = chip
  }

  // Enter or Space on the cursor's field: type a number, open a list, take
  // the next option, turn a switch over, or toggle the chip under the
  // cursor.
  function activateCursor() {
    var row = fieldRepeater.itemAt(root.cursor)
    if (!row || !row.field) return
    root.cursorActive = true
    row.activate()
  }

  // Scrolls the settings so that the cursor's field shows whole.
  function revealCursor() {
    var row = fieldRepeater.itemAt(root.cursor)
    if (!row) return
    var top = row.mapToItem(settingsColumn, 0, 0).y
    var bottom = top + row.height
    if (top < settingsScroll.contentY) settingsScroll.contentY = top
    else if (bottom > settingsScroll.contentY + settingsScroll.height)
      settingsScroll.contentY = bottom - settingsScroll.height
  }

  // ---------------------------------------------------------------- city search
  //
  // Run from the search's line alone, once two characters are typed
  // (Model.searchCommand), a moment after the last key: never on its own,
  // never in the background. One search at a time; the text typed meanwhile
  // is searched for once the one running ends.
  property string searchText: ""
  // "idle" until two characters are typed, "searching" while a search runs,
  // then what the last one found: "found", "none", "offline" or "error"
  // (Model.searchAnswer).
  property string searchState: "idle"
  property var searchPlaces: []
  // The place Up and Down or the mouse point at, which Enter picks.
  property int searchIndex: 0
  // The text the running search is for, and its end: curl's exit code and
  // its output, which come apart.
  property string searchRunningText: ""
  property int searchExit: -1
  property bool searchOutputDone: false

  // The search's line shows while the search is the location's source.
  readonly property bool searchShown: root.fields.some(function(field) { return field.kind === "search" })
  onSearchShownChanged: if (!root.searchShown) root.resetSearch()

  // The search's line is emptied (resetSearch).
  signal searchCleared()

  // Typed in the search's line: searched for a moment after the last key,
  // the places found before shown meanwhile; under two characters, nothing
  // to search for.
  function searchTyped(text) {
    root.searchText = text
    root.searchIndex = 0
    if (Model.searchCommand(text, root.tr) === null) {
      searchDelay.stop()
      root.searchState = "idle"
      root.searchPlaces = []
    } else {
      root.searchState = "searching"
      searchDelay.restart()
    }
  }

  function startSearch() {
    var command = Model.searchCommand(root.searchText, root.tr)
    if (command === null || searchProcess.running || root.searchRunningText !== "") return
    root.searchState = "searching"
    root.searchRunningText = root.searchText
    root.searchExit = -1
    root.searchOutputDone = false
    searchProcess.command = command
    searchProcess.running = true
  }

  // Once the search has exited and its output is read: what it found, if
  // the text is still the one it was for. Text typed since is searched for
  // once the process is gone (settleSearch).
  function endSearch() {
    if (root.searchRunningText === "" || root.searchExit < 0 || !root.searchOutputDone) return
    var searched = root.searchRunningText
    root.searchRunningText = ""
    if (searched !== root.searchText) return
    var answer = Model.searchAnswer(root.searchExit, searchOutput.text)
    root.searchState = answer.status
    root.searchPlaces = answer.places
    root.searchIndex = 0
  }

  // The search's process gone: its end settled, a part of it that never
  // came taken as a failed search; then the text typed meanwhile searched
  // for, unless a moment after a key is still to come.
  function settleSearch() {
    if (searchProcess.running) return
    if (root.searchRunningText !== "") {
      if (root.searchExit < 0) root.searchExit = 1
      root.searchOutputDone = true
      root.endSearch()
    }
    if (root.searchState === "searching" && !searchDelay.running) root.startSearch()
  }

  // The search's line emptied, its places gone, a search running stopped
  // and forgotten.
  function resetSearch() {
    searchDelay.stop()
    root.searchRunningText = ""
    root.searchExit = -1
    root.searchOutputDone = false
    if (searchProcess.running) searchProcess.running = false
    root.searchText = ""
    root.searchState = "idle"
    root.searchPlaces = []
    root.searchIndex = 0
    root.searchCleared()
  }

  // A place picked: the location in use, written by the widget; the search
  // is done with, and the keys go back to the cursor.
  function pickPlace(place) {
    if (!place) return
    root.applyResult(Model.pickPlace(root.config, place))
    root.resetSearch()
    root.releaseKeys()
    keyCatcher.forceActiveFocus()
  }

  Timer {
    id: searchDelay
    interval: 400
    onTriggered: root.startSearch()
  }

  Process {
    id: searchProcess
    stdout: StdioCollector {
      id: searchOutput
      waitForEnd: true
      onStreamFinished: {
        root.searchOutputDone = true
        root.endSearch()
      }
    }
    onExited: function(exitCode) {
      root.searchExit = exitCode
      root.endSearch()
    }
    onRunningChanged: if (!running) Qt.callLater(root.settleSearch)
  }

  KeyboardPanel {
    id: panel
    anchorItem: root.anchorItem
    owner: root.barIdentity
    bar: root.bar
    open: root.opened
    centerOnBar: true
    focusTarget: keyCatcher
    contentWidth: panel.fittedContentWidth(Style.space(300))
    contentHeight: panel.fittedContentHeight(root.view === "settings" ? settingsColumn.implicitHeight : column.implicitHeight)

    PanelKeyCatcher {
      id: keyCatcher
      anchors.fill: parent
      blocked: root.editingPath !== "" || root.choosing
      onCloseRequested: {
        if (root.view === "settings") root.showDay()
        else root.close()
      }
      onTabRequested: function(direction) { root.switchPanel(direction) }
      onMoveRequested: function(dx, dy) {
        if (root.view !== "settings") {
          root.moveSuggestionCursor(dx)
          return
        }
        if (dy !== 0) root.moveCursor(dy)
        else if (root.cursorActive) root.stepField(dx)
        else root.cursorActive = true
      }
      onActivateRequested: {
        if (root.view === "settings") root.activateCursor()
        else if (root.suggestion && root.suggestionCursor === root.confirmButton) root.confirmSuggestion()
        else if (root.suggestion && root.suggestionCursor === root.chooseButton) root.chooseAnotherMethod(true)
        else root.showSettings(true)
      }
      onTextKey: function(t) {
        if (root.view === "day") {
          if (t === "s" || t === "S") root.showSettings(true)
          return
        }
        // A digit typed on a number or time field starts typing it there.
        // Not a letter on the city search: the panel keeps h, j, k, l and x
        // for itself, so Enter, Space or a click open the search's line.
        var row = fieldRepeater.itemAt(root.cursor)
        if (row && row.isTyped && Model.startsNumber(t)) row.startEditing(t)
      }

      Column {
        id: column
        width: parent.width
        spacing: Style.space(10)
        visible: root.view === "day"

        // ---- Header: a window on the sky, about three rows of the list
        // high, with the next prayer on the ground band along its bottom.
        Rectangle {
          id: skyWindow
          width: parent.width
          height: root.rowHeight * 3 + Style.space(4)
          visible: root.day !== null
          radius: Style.cornerRadius
          clip: true

          // Model places things from the window's start edge, its right edge
          // in a right-to-left language: the x of a distance from it.
          readonly property bool mirrored: LayoutMirroring.enabled
          function fromStart(distance) { return skyWindow.mirrored ? skyWindow.width - distance : distance }
          // The ground's curve rises this high above the band; the horizon
          // the sun, the moon and the stars stand on runs halfway up it.
          readonly property real hill: Style.space(6)
          readonly property real horizonY: ground.y - hill / 2
          // The sun's and the moon's centers keep this far from the
          // window's sides and top: across their course, Model's fraction
          // of the window runs between the two insets.
          readonly property real inset: Style.space(16)
          function courseFromStart(across) { return skyWindow.inset + across * (skyWindow.width - 2 * skyWindow.inset) }
          readonly property real glowRadius: Style.space(18)

          // From the zenith at the top to the horizon at the ground's edge.
          gradient: Gradient {
            GradientStop { position: 0; color: root.sky ? root.sky.zenith : "transparent" }
            GradientStop {
              position: skyWindow.height > 0 ? ground.y / skyWindow.height : 1
              color: root.sky ? root.sky.horizon : "transparent"
            }
          }

          // The stars as the sky darkens: Model's fixed field, each star at
          // its brightness, all of them at Model's visibility; placed from
          // the start edge, up from the horizon to the window's top edge. A
          // star that touches the moon's disc is hidden, behind its dark
          // part as behind its lit one (both in the window's coordinates).
          Item {
            id: stars
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.top: parent.top
            height: skyWindow.horizonY
            opacity: root.sky ? root.sky.stars : 0
            visible: opacity > 0

            Repeater {
              model: Model.STAR_FIELD

              Rectangle {
                required property var modelData
                width: Style.spaceReal(2.4) * modelData.brightness
                height: width
                radius: width / 2
                x: skyWindow.fromStart(modelData.across * stars.width) - width / 2
                y: (1 - modelData.up) * stars.height - height / 2
                visible: !moon.shows
                  || Math.hypot(x + width / 2 - (moon.x + moon.width / 2),
                    y + height / 2 - (moon.y + moon.height / 2)) > moon.radius + width / 2
                color: root.moonColor
                opacity: modelData.brightness
              }
            }
          }

          // The sun where it stands in its course: a disc with a soft glow.
          // Model gives its place from the start edge (across, 0 to 1) and
          // from the horizon (up, 0 to 1 at the top); below the horizon, up
          // runs down to -1, where it has sunk behind the ground, glow and
          // all.
          Item {
            id: sun
            readonly property var place: root.sky && root.sky.body === "sun" ? root.sky.position : null
            readonly property real centerFromStart: skyWindow.courseFromStart(place ? place.across : 0)
            readonly property real centerY: !place ? 0
              : place.up >= 0 ? skyWindow.horizonY - place.up * (skyWindow.horizonY - skyWindow.inset)
              : skyWindow.horizonY - place.up * (skyWindow.glowRadius + skyWindow.hill)

            visible: place !== null
            width: skyWindow.glowRadius * 2
            height: width
            x: skyWindow.fromStart(centerFromStart) - width / 2
            y: centerY - height / 2

            Shape {
              anchors.fill: parent

              ShapePath {
                strokeColor: "transparent"
                fillGradient: RadialGradient {
                  centerX: sun.width / 2
                  centerY: sun.height / 2
                  centerRadius: sun.width / 2
                  focalX: sun.width / 2
                  focalY: sun.height / 2
                  GradientStop { position: 0; color: Qt.rgba(root.sunColor.r, root.sunColor.g, root.sunColor.b, 0.55) }
                  GradientStop { position: 1; color: Qt.rgba(root.sunColor.r, root.sunColor.g, root.sunColor.b, 0) }
                }

                PathAngleArc {
                  centerX: sun.width / 2
                  centerY: sun.height / 2
                  radiusX: sun.width / 2
                  radiusY: sun.height / 2
                  startAngle: 0
                  sweepAngle: 360
                }
              }
            }

            Rectangle {
              anchors.centerIn: parent
              width: Style.space(12)
              height: width
              radius: width / 2
              color: root.sunColor
            }
          }

          // The moon by night, with its real phase, where the night stands
          // (its place in the sky is not modelled): a soft halo, its disc
          // faintly, and its lit part, the limb round the lit side and the
          // terminator back across the disc. Model places it like the sun,
          // up from resting on the horizon to the top of its course, and
          // gives the side it is lit on toward the start or the end edge,
          // mirrored with the window.
          Item {
            id: moon
            readonly property bool shows: root.sky !== null && root.sky.body === "moon"
            readonly property var place: shows ? root.sky.position : null
            readonly property var phase: shows ? root.sky.moon : null
            readonly property real radius: Style.space(7)
            readonly property real centerFromStart: skyWindow.courseFromStart(place ? place.across : 0)
            readonly property real lowest: skyWindow.horizonY - radius
            readonly property real centerY: lowest - (place ? place.up : 0) * (lowest - skyWindow.inset)
            readonly property bool litRight: phase !== null && (phase.litSide === "end") !== skyWindow.mirrored
            // The terminator is half an ellipse, as wide as the disc at new
            // and full moon, straight at the quarters; it bulges toward the
            // lit side while less than half the disc is lit.
            readonly property real terminatorRadius: phase ? Math.abs(1 - 2 * phase.illuminated) * radius : 0
            readonly property bool crescent: phase !== null && phase.illuminated < 0.5

            visible: shows
            width: radius * 4
            height: width
            // On whole pixels: its lit part is a painted image, which a
            // fraction of a pixel would blur.
            x: Math.round(skyWindow.fromStart(centerFromStart) - width / 2)
            y: Math.round(centerY - height / 2)

            Rectangle {
              anchors.fill: parent
              radius: width / 2
              color: Qt.rgba(root.moonColor.r, root.moonColor.g, root.moonColor.b, 0.07)
            }

            Rectangle {
              anchors.centerIn: parent
              width: moon.radius * 2
              height: width
              radius: width / 2
              color: Qt.rgba(root.moonColor.r, root.moonColor.g, root.moonColor.b, 0.13)
            }

            // Painted rather than a Shape: Qt's curve renderer leaves stray
            // pixels along the terminator.
            Canvas {
              anchors.fill: parent
              readonly property var look: [width, height, moon.radius, moon.terminatorRadius,
                moon.litRight, moon.crescent, root.moonColor, moon.visible]
              onLookChanged: requestPaint()

              onPaint: {
                var ctx = getContext("2d")
                ctx.clearRect(0, 0, width, height)
                var cx = width / 2
                var cy = height / 2
                var r = moon.radius
                // The terminator's half-width, signed toward the side it
                // bulges to; k draws a quarter ellipse with a cubic curve.
                var t = moon.terminatorRadius * (moon.crescent === moon.litRight ? 1 : -1)
                var k = 0.5522847498
                ctx.fillStyle = root.moonColor
                ctx.beginPath()
                // The limb: from the top, round the lit side, to the bottom.
                ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, !moon.litRight)
                // The terminator: from the bottom back to the top.
                ctx.bezierCurveTo(cx + t * k, cy + r, cx + t, cy + r * k, cx + t, cy)
                ctx.bezierCurveTo(cx + t, cy - r * k, cx + t * k, cy - r, cx, cy - r)
                ctx.closePath()
                ctx.fill()
              }
            }
          }

          // The sun's altitude in the top end corner, on a chip of the
          // ground's color: the theme's text reads over any sky.
          Rectangle {
            anchors.top: parent.top
            anchors.right: parent.right
            anchors.topMargin: Style.space(6)
            anchors.rightMargin: Style.space(6)
            width: altitudeLabel.implicitWidth + Style.space(10)
            height: altitudeLabel.implicitHeight + Style.space(2)
            radius: height / 2
            color: root.ground

            Text {
              id: altitudeLabel
              anchors.centerIn: parent
              textFormat: Text.PlainText
              text: Model.altitudeText(root.sky, root.tr)
              color: root.dim
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
            }
          }

          Rectangle {
            id: ground
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.bottom: parent.bottom
            height: band.implicitHeight + Style.space(12)
            radius: skyWindow.radius
            color: root.ground

            // Square top corners: only the window's corners are rounded.
            Rectangle {
              anchors.left: parent.left
              anchors.right: parent.right
              anchors.top: parent.top
              height: parent.radius
              color: parent.color
            }
          }

          // The ground's gentle curve along the horizon, behind which the
          // sun sets; drawn from the start edge, so mirrored with the rest in
          // a right-to-left language. Points go across as fractions of the
          // width and rise in sevenths of the hill's height. Painted rather
          // than a Shape: on a curve this flat, Qt's curve renderer fills a
          // few pixels above the crest.
          Canvas {
            id: hills
            function across(fraction) { return skyWindow.fromStart(fraction * hills.width) }
            function rise(sevenths) { return skyWindow.hill * (1 - sevenths / 7) }

            anchors.left: parent.left
            anchors.right: parent.right
            y: ground.y - skyWindow.hill
            height: skyWindow.hill + 1
            readonly property var look: [width, height, skyWindow.hill, skyWindow.mirrored,
              root.ground, skyWindow.visible]
            onLookChanged: requestPaint()

            onPaint: {
              var ctx = getContext("2d")
              ctx.clearRect(0, 0, width, height)
              ctx.fillStyle = root.ground
              ctx.beginPath()
              ctx.moveTo(across(0), rise(0))
              ctx.bezierCurveTo(across(0.17), rise(5), across(0.32), rise(-1), across(0.51), rise(3))
              ctx.bezierCurveTo(across(0.69), rise(7), across(0.81), rise(6), across(1), rise(1))
              ctx.lineTo(across(1), height)
              ctx.lineTo(across(0), height)
              ctx.closePath()
              ctx.fill()
            }
          }

          Column {
            id: band
            anchors.left: ground.left
            anchors.right: ground.right
            anchors.leftMargin: Style.space(10)
            anchors.rightMargin: Style.space(10)
            anchors.verticalCenter: ground.verticalCenter
            spacing: Style.space(2)

            // The next prayer and when it comes; the countdown at the end.
            Item {
              width: parent.width
              height: headerTitle.implicitHeight

              Text {
                id: headerTitle
                anchors.left: parent.left
                width: Math.min(implicitWidth, parent.width - headerCountdown.implicitWidth - Style.space(8))
                textFormat: Text.PlainText
                text: root.header.title
                color: root.header.begun ? root.accent : root.fg
                font.family: root.fontFamily
                font.pixelSize: Style.font.heading
                font.bold: true
                elide: Text.ElideRight
              }

              Text {
                anchors.left: headerTitle.right
                anchors.leftMargin: Style.space(8)
                anchors.right: headerCountdown.left
                anchors.rightMargin: Style.space(8)
                anchors.baseline: headerTitle.baseline
                textFormat: Text.PlainText
                text: root.header.when
                color: root.dim
                font.family: root.fontFamily
                font.pixelSize: Style.font.body
                elide: Text.ElideRight
              }

              Text {
                id: headerCountdown
                anchors.right: parent.right
                anchors.baseline: headerTitle.baseline
                textFormat: Text.PlainText
                text: root.header.countdown
                color: root.header.alert ? root.accent : root.fg
                font.family: root.fontFamily
                font.pixelSize: Style.font.heading
                font.bold: true
              }
            }

            // While a prayer has just begun: the one after it.
            Text {
              width: parent.width
              visible: text !== ""
              textFormat: Text.PlainText
              text: root.header.following
              color: root.dim
              font.family: root.fontFamily
              font.pixelSize: Style.font.body
              elide: Text.ElideRight
            }
          }
        }

        // ---- No location: the panel's title alone, no window.
        Text {
          width: parent.width
          visible: root.day === null
          textFormat: Text.PlainText
          text: root.header.title
          color: root.fg
          font.family: root.fontFamily
          font.pixelSize: Style.font.heading
          font.bold: true
          elide: Text.ElideRight
        }

        Rectangle {
          width: parent.width
          height: 1
          color: root.faint
        }

        // ---- The day's six times; on Fridays, Jumu'a in Dhuhr's place.
        Column {
          width: parent.width
          spacing: Style.space(2)
          visible: root.day !== null

          Repeater {
            model: root.day ? root.day.rows : []

            Item {
              id: row
              required property var modelData
              readonly property bool isNextRow: root.isNext(modelData)
              readonly property bool isPastRow: root.isPast(modelData)
              readonly property color textColor: isNextRow ? root.accent : (isPastRow ? root.dim : root.fg)

              width: column.width
              height: root.rowHeight

              Rectangle {
                anchors.fill: parent
                visible: row.isNextRow
                radius: Style.cornerRadius
                color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.14)
              }

              Text {
                anchors.left: parent.left
                anchors.leftMargin: Style.space(10)
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: Model.label(row.modelData.name, root.tr)
                color: row.textColor
                font.family: root.fontFamily
                font.pixelSize: Style.font.subtitle
                font.bold: row.isNextRow
              }

              // The Arabic name, unless the name already reads in Arabic.
              Text {
                anchors.horizontalCenter: parent.horizontalCenter
                anchors.verticalCenter: parent.verticalCenter
                visible: text !== ""
                textFormat: Text.PlainText
                text: Model.arabicName(row.modelData.name, root.tr)
                color: row.isNextRow ? row.textColor : root.faint
                font.pixelSize: Style.font.body
              }

              Text {
                anchors.right: parent.right
                anchors.rightMargin: Style.space(10)
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: Model.formatTime(row.modelData.date, root.tr)
                color: row.textColor
                font.family: root.fontFamily
                font.pixelSize: Style.font.subtitle
                font.bold: row.isNextRow
              }
            }
          }
        }

        // ---- No location: explain how to set one.
        Text {
          width: parent.width
          visible: root.day === null
          wrapMode: Text.Wrap
          textFormat: Text.PlainText
          text: Model.noLocationText(root.tr)
          color: root.fg
          font.family: root.fontFamily
          font.pixelSize: Style.font.body
        }

        // ---- Until a method is confirmed: the method of the user's region,
        // the one the times use meanwhile, and Choose another, Confirm at
        // the end edge, as in Omarchy's confirmations.
        Column {
          width: parent.width
          spacing: Style.space(6)
          visible: root.suggestion !== null

          Rectangle {
            width: parent.width
            height: 1
            color: root.faint
          }

          Text {
            width: parent.width
            wrapMode: Text.Wrap
            textFormat: Text.PlainText
            text: root.suggestion ? root.suggestion.text : ""
            color: root.fg
            font.family: root.fontFamily
            font.pixelSize: Style.font.body
          }

          Text {
            width: parent.width
            visible: text !== ""
            wrapMode: Text.Wrap
            textFormat: Text.PlainText
            text: root.suggestion ? root.suggestion.note : ""
            color: root.dim
            font.family: root.fontFamily
            font.pixelSize: Style.font.bodySmall
          }

          Row {
            anchors.right: parent.right
            spacing: Style.space(6)

            Button {
              text: root.suggestion ? root.suggestion.choose : ""
              bordered: true
              hasCursor: root.suggestionCursor === root.chooseButton
              foreground: root.fg
              fontFamily: root.fontFamily
              fontSize: Style.font.bodySmall
              onClicked: root.chooseAnotherMethod(false)
              onHovered: function(isHovered) { if (isHovered) root.suggestionCursor = root.chooseButton }
            }

            Button {
              text: root.suggestion ? root.suggestion.confirm : ""
              bordered: true
              hasCursor: root.suggestionCursor === root.confirmButton
              foreground: root.fg
              fontFamily: root.fontFamily
              fontSize: Style.font.bodySmall
              onClicked: root.confirmSuggestion()
              onHovered: function(isHovered) { if (isHovered) root.suggestionCursor = root.confirmButton }
            }
          }
        }

        Rectangle {
          width: parent.width
          height: 1
          color: root.faint
        }

        // ---- Footer: the dates, Gregorian then Hijri, the location, the
        // method; the gear opens the settings.
        Item {
          width: parent.width
          height: Math.max(footer.implicitHeight, settingsButton.height)

          Column {
            id: footer
            anchors.left: parent.left
            anchors.right: settingsButton.left
            anchors.rightMargin: Style.space(8)
            spacing: Style.space(2)

            Text {
              width: parent.width
              textFormat: Text.PlainText
              text: root.dateLine
              color: root.dim
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
            }

            Text {
              width: parent.width
              textFormat: Text.PlainText
              text: root.hijriLine
              color: root.dim
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
              elide: Text.ElideRight
            }

            Text {
              width: parent.width
              visible: text !== ""
              textFormat: Text.PlainText
              text: root.locationLine
              color: root.dim
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
              elide: Text.ElideRight
            }

            Text {
              width: parent.width
              visible: root.day !== null
              textFormat: Text.PlainText
              text: root.day ? Model.methodLabel(root.config, root.tr) : ""
              color: root.dim
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
              wrapMode: Text.Wrap
            }
          }

          PanelActionButton {
            id: settingsButton
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            iconText: "󰒓"
            tooltipText: root.tr.t("settings.title")
            foreground: root.fg
            fontFamily: root.fontFamily
            onClicked: root.showSettings(false)
          }
        }
      }

      // ---- The settings view: a way back to the day, then the fields
      // Model lists, under their sections. It scrolls when the screen is too
      // short for it.
      Flickable {
        id: settingsScroll
        anchors.fill: parent
        visible: root.view === "settings"
        contentWidth: width
        contentHeight: settingsColumn.implicitHeight
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        interactive: contentHeight > height

        Column {
          id: settingsColumn
          width: settingsScroll.width
          spacing: Style.space(8)

          Item {
            width: parent.width
            height: Math.max(backButton.height, settingsTitle.implicitHeight)

            PanelActionButton {
              id: backButton
              anchors.left: parent.left
              anchors.verticalCenter: parent.verticalCenter
              // It points back toward the start edge, the right one in a
              // right-to-left language.
              iconText: LayoutMirroring.enabled ? "󰅂" : "󰅁"
              tooltipText: root.tr.t("settings.back")
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.showDay()
            }

            Text {
              id: settingsTitle
              anchors.left: backButton.right
              anchors.leftMargin: Style.space(6)
              anchors.right: parent.right
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: root.tr.t("settings.title")
              color: root.fg
              font.family: root.fontFamily
              font.pixelSize: Style.font.heading
              font.bold: true
              elide: Text.ElideRight
            }
          }

          Repeater {
            id: fieldRepeater
            model: root.fieldPaths.split(" ")

            // A field: its section's title over the first of a section, its
            // label and its control, and why a value was refused.
            Column {
              id: row
              required property int index
              required property string modelData
              readonly property var field: root.fieldAt(modelData)
              readonly property bool hasCursor: root.cursorActive && root.cursor === index
              readonly property bool firstOfSection: field !== null
                && (index === 0 || !root.fields[index - 1] || root.fields[index - 1].section !== field.section)
              // A time's shift: a row of the table of times, its time as
              // shifted and − / + to step it.
              readonly property bool isShift: field !== null && field.section === "offsets"
              // The notifications' switch rides their section's header;
              // with notifications off, a line says so under it.
              readonly property bool isHeaderSwitch: field !== null && field.path === "notifications.enabled"
              // A choice among presets, the reminder or the Hijri date's
              // adjustment: chips across the panel, and a line under them.
              readonly property bool isPresets: field !== null && field.presets === true
              // A number, or a time of day (Jumu'a's): typed in a field.
              readonly property bool isTyped: field !== null && (field.kind === "number" || field.kind === "time") && !isShift
              readonly property bool isTime: field !== null && field.kind === "time"
              // A latitude or a longitude, "-33.8688": a wider field.
              readonly property bool isCoordinate: field !== null && field.kind === "number" && field.section === "location"
              // The city search: its line, and the places found under it.
              readonly property bool isSearch: field !== null && field.kind === "search"
              // A choice among two options takes buttons, among more a list.
              readonly property bool isButtons: field !== null && field.kind === "choice" && !isPresets
                && field.options.length <= 2
              readonly property bool isList: field !== null && field.kind === "choice" && !isPresets
                && field.options.length > 2
              readonly property bool isSwitch: field !== null && field.kind === "switch" && !isHeaderSwitch
              // The times that notify: a chip each, three by two.
              readonly property bool isChips: field !== null && field.kind === "switches"
              readonly property string label: field ? Model.fieldLabel(field, root.tr) : ""
              readonly property string shownValue: field ? Model.fieldText(field, root.tr) : ""
              readonly property var choices: field && field.kind === "choice"
                ? field.options.map(function(option) {
                    return { value: option, label: Model.optionLabel(row.field, option, root.tr) }
                  })
                : []

              width: settingsColumn.width
              spacing: Style.space(6)

              // Enter or Space on the field; nothing on a shift, which − and
              // + step, as h and l do.
              function activate() {
                if (row.isTyped) {
                  row.startEditing("")
                } else if (row.isSearch) {
                  row.startSearching()
                } else if (row.isList) {
                  listControl.open()
                } else if (row.isChips) {
                  row.toggleChip(root.chip)
                } else if (row.isButtons || row.isPresets || row.isSwitch || row.isHeaderSwitch) {
                  root.cycleField(row.field.path)
                }
              }

              // A time that notifies, or not: the chip's own setting.
              function toggleChip(chip) {
                var key = row.field.options[chip]
                if (key !== undefined) root.cycleField(row.field.path + "." + key)
              }

              // Types in the number field, from what is there (selected) or
              // from a first key typed on the field.
              function startEditing(typed) {
                root.takeField(row.index)
                numberControl.forceActiveFocus()
                if (typed !== "") {
                  numberControl.text = typed
                  numberControl.cursorPosition = numberControl.text.length
                } else {
                  numberControl.selectAll()
                }
              }

              // Ends the typing: applies what was typed (commit) or drops
              // it, the field showing the setting again either way; the keys
              // go back to the cursor (refocus) unless the focus has gone
              // elsewhere already.
              function stopEditing(commit, refocus) {
                if (!row.field || root.editingPath !== row.field.path) return
                var typed = numberControl.text
                root.editingPath = ""
                numberControl.text = Qt.binding(function() { return row.shownValue })
                if (refocus) keyCatcher.forceActiveFocus()
                if (commit) root.setField(row.field.path, typed)
              }

              // Types in the search's line, after what is there.
              function startSearching() {
                root.takeField(row.index)
                searchControl.forceActiveFocus()
                searchControl.cursorPosition = searchControl.text.length
              }

              // The keys back to the cursor, the text and the places found
              // left as they are, for the mouse.
              function stopSearching() {
                if (root.editingPath === "location.search") root.editingPath = ""
                keyCatcher.forceActiveFocus()
              }

              Connections {
                target: root
                function onDismissLists() {
                  listControl.close()
                  row.stopEditing(true, false)
                }
                function onSearchCleared() {
                  searchControl.text = ""
                }
              }

              PanelSeparator {
                visible: row.firstOfSection
                foreground: root.fg
              }

              // The section's title; the notifications' switch at its
              // trailing edge, sized to the title as Omarchy sizes a switch
              // riding a section header (the network panel's "Automatic"),
              // and centred on its glyphs rather than its box, which keeps
              // room above them.
              Item {
                width: parent.width
                height: Math.max(sectionTitle.implicitHeight, headerSwitch.visible ? headerSwitch.implicitHeight : 0)
                visible: row.firstOfSection

                PanelSectionHeader {
                  id: sectionTitle
                  anchors.left: parent.left
                  anchors.right: headerSwitch.visible ? headerSwitch.left : parent.right
                  anchors.rightMargin: headerSwitch.visible ? Style.space(8) : 0
                  anchors.verticalCenter: parent.verticalCenter
                  text: row.field ? Model.sectionTitle(row.field.section, root.tr) : ""
                  elide: Text.ElideRight
                  foreground: root.fg
                  fontFamily: root.fontFamily
                }

                ToggleSwitch {
                  id: headerSwitch
                  visible: row.isHeaderSwitch
                  anchors.right: parent.right
                  anchors.verticalCenter: sectionTitle.verticalCenter
                  anchors.verticalCenterOffset: Math.round(sectionTitle.topPadding / 2)
                  trackHeight: Math.round(sectionTitle.font.pixelSize * 1.2)
                  cursorPad: Style.space(3)
                  checked: row.isHeaderSwitch && row.field.value === true
                  hasCursor: row.hasCursor && row.isHeaderSwitch
                  foreground: root.fg
                  onToggled: root.cycleField(row.field.path)
                  onHovered: function(isHovered) { if (isHovered) root.pointAt(row.index) }

                  PanelToolTip {
                    visible: headerSwitch.containsMouse
                    text: row.label
                    fontFamily: root.fontFamily
                  }
                }
              }

              // Notifications off: a line says so, and nothing else shows.
              Text {
                width: parent.width
                visible: row.isHeaderSwitch && row.field.value === false
                wrapMode: Text.Wrap
                textFormat: Text.PlainText
                text: root.tr.t("settings.notifications.off")
                color: root.dim
                font.family: root.fontFamily
                font.pixelSize: Style.font.body
              }

              // Over the table of times: what the shifts are for, and the
              // columns' headings.
              Text {
                width: parent.width
                visible: row.isShift && row.firstOfSection
                wrapMode: Text.Wrap
                textFormat: Text.PlainText
                text: root.shiftsTable.hint
                color: root.dim
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
              }

              Item {
                width: parent.width
                height: timeHeading.implicitHeight
                visible: row.isShift && row.firstOfSection

                PanelSectionHeader {
                  id: timeHeading
                  anchors.left: parent.left
                  anchors.leftMargin: root.shiftTimeColumn
                  text: root.shiftsTable.time
                  foreground: root.fg
                  fontFamily: root.fontFamily
                }

                PanelSectionHeader {
                  anchors.right: parent.right
                  anchors.rightMargin: root.shiftEndMargin
                  text: root.shiftsTable.shift
                  foreground: root.fg
                  fontFamily: root.fontFamily
                }
              }

              // A row of the table: the time's name, its time as shifted, in
              // the accent color while shifted, and its shift between − and
              // + at the end. The cursor lights the whole row; h and l step
              // it as − and + do.
              CursorSurface {
                width: parent.width
                height: shiftStepper.implicitHeight + Style.space(4)
                visible: row.isShift
                hasCursor: row.hasCursor && row.isShift
                foreground: root.fg

                HoverHandler {
                  onHoveredChanged: if (hovered) root.pointAt(row.index)
                }

                Text {
                  anchors.left: parent.left
                  anchors.leftMargin: Style.space(8)
                  anchors.right: shiftTime.left
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: row.label
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                  elide: Text.ElideRight
                }

                Text {
                  id: shiftTime
                  anchors.left: parent.left
                  anchors.leftMargin: root.shiftTimeColumn
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: row.isShift ? Model.shiftedTime(root.day, row.field, root.tr) : ""
                  color: row.isShift && row.field.value !== 0 ? root.shiftedColor : root.dim
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                }

                Row {
                  id: shiftStepper
                  anchors.right: parent.right
                  anchors.rightMargin: root.shiftEndMargin
                  anchors.verticalCenter: parent.verticalCenter
                  spacing: Style.space(2)

                  Button {
                    text: "−"
                    bordered: true
                    horizontalPadding: Style.space(8)
                    verticalPadding: Style.space(2)
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    onClicked: root.stepPath(row.field.path, -1)
                    onHovered: function(isHovered) { if (isHovered) root.pointAt(row.index) }
                  }

                  Text {
                    width: Style.space(36)
                    anchors.verticalCenter: parent.verticalCenter
                    horizontalAlignment: Text.AlignHCenter
                    textFormat: Text.PlainText
                    text: row.shownValue
                    color: root.fg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.body
                  }

                  Button {
                    text: "+"
                    bordered: true
                    horizontalPadding: Style.space(8)
                    verticalPadding: Style.space(2)
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    onClicked: root.stepPath(row.field.path, 1)
                    onHovered: function(isHovered) { if (isHovered) root.pointAt(row.index) }
                  }
                }
              }

              // A number or a time: its label at the start, the field and its
              // unit at the end; a time, "1:30 PM", takes a wider field.
              Item {
                width: parent.width
                height: numberControl.implicitHeight
                visible: row.isTyped

                Text {
                  anchors.left: parent.left
                  anchors.right: numberBox.left
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: row.label
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                  elide: Text.ElideRight
                }

                Row {
                  id: numberBox
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  spacing: Style.space(6)

                  TextField {
                    id: numberControl
                    width: row.isTime || row.isCoordinate ? Style.space(84) : Style.space(64)
                    text: row.shownValue
                    horizontalAlignment: TextInput.AlignHCenter
                    inputMethodHints: row.isTime ? Qt.ImhPreferNumbers : Qt.ImhFormattedNumbersOnly
                    hasCursor: row.hasCursor
                    foreground: root.fg
                    font.family: root.fontFamily
                    onHoveredChanged: if (hovered) root.pointAt(row.index)
                    // Clicked or reached from the keyboard: the keys are its
                    // own until Enter, Tab or Escape, or until it loses the
                    // focus, which applies what was typed.
                    onActiveFocusChanged: {
                      if (activeFocus && row.field) {
                        root.takeField(row.index)
                        root.editingPath = row.field.path
                      } else {
                        row.stopEditing(true, false)
                      }
                    }
                    Keys.onPressed: function(event) {
                      if (event.key === Qt.Key_Escape) {
                        row.stopEditing(false, true)
                        event.accepted = true
                      } else if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter
                          || event.key === Qt.Key_Tab || event.key === Qt.Key_Backtab) {
                        row.stopEditing(true, true)
                        event.accepted = true
                      }
                    }
                  }

                  Text {
                    width: Style.space(24)
                    anchors.verticalCenter: parent.verticalCenter
                    textFormat: Text.PlainText
                    text: row.field ? Model.fieldUnit(row.field, root.tr) : ""
                    color: root.dim
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.body
                  }
                }
              }

              // The city search: its line across the panel, what it says as
              // it goes, and the places found, a row each, the region and the
              // country after the name. While the line is typed in, Up and
              // Down walk the places and Enter picks one; Escape or Tab give
              // the keys back, the places staying for the mouse.
              Column {
                width: parent.width
                spacing: Style.space(4)
                visible: row.isSearch

                TextField {
                  id: searchControl
                  width: parent.width
                  placeholderText: row.isSearch ? row.label : ""
                  inputMethodHints: Qt.ImhNoPredictiveText
                  hasCursor: row.hasCursor && row.isSearch
                  foreground: root.fg
                  font.family: root.fontFamily
                  // A row rebuilt keeps the text being searched for.
                  Component.onCompleted: text = root.searchText
                  onHoveredChanged: if (hovered) root.pointAt(row.index)
                  onTextEdited: root.searchTyped(text)
                  onActiveFocusChanged: {
                    if (activeFocus && row.field) {
                      root.takeField(row.index)
                      root.editingPath = row.field.path
                    } else if (root.editingPath === "location.search") {
                      root.editingPath = ""
                    }
                  }
                  Keys.onPressed: function(event) {
                    if (event.key === Qt.Key_Down) {
                      root.searchIndex = Math.max(0, Math.min(root.searchPlaces.length - 1, root.searchIndex + 1))
                    } else if (event.key === Qt.Key_Up) {
                      root.searchIndex = Math.max(0, root.searchIndex - 1)
                    } else if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
                      if (root.searchPlaces.length > 0) root.pickPlace(root.searchPlaces[root.searchIndex])
                    } else if (event.key === Qt.Key_Escape || event.key === Qt.Key_Tab || event.key === Qt.Key_Backtab) {
                      row.stopSearching()
                    } else {
                      return
                    }
                    event.accepted = true
                  }
                }

                Text {
                  width: parent.width
                  visible: text !== ""
                  wrapMode: Text.Wrap
                  textFormat: Text.PlainText
                  text: row.isSearch ? Model.searchStatusText(root.searchState, root.searchText, root.tr) : ""
                  color: root.searchState === "offline" || root.searchState === "error" ? root.accent : root.dim
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                }

                Repeater {
                  model: row.isSearch ? root.searchPlaces : []

                  CursorSurface {
                    id: placeRow
                    required property var modelData
                    required property int index
                    readonly property var place: Model.placeText(modelData, root.tr)

                    width: parent.width
                    height: placeName.implicitHeight + Style.space(8)
                    hasCursor: index === root.searchIndex && (searchControl.activeFocus || row.hasCursor)
                    foreground: root.fg

                    Text {
                      id: placeName
                      anchors.left: parent.left
                      anchors.leftMargin: Style.space(8)
                      anchors.verticalCenter: parent.verticalCenter
                      width: Math.min(implicitWidth, parent.width * 0.6)
                      textFormat: Text.PlainText
                      text: placeRow.place.name
                      color: root.fg
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.body
                      elide: Text.ElideRight
                    }

                    Text {
                      anchors.left: placeName.right
                      anchors.leftMargin: Style.space(8)
                      anchors.right: parent.right
                      anchors.rightMargin: Style.space(8)
                      anchors.baseline: placeName.baseline
                      textFormat: Text.PlainText
                      text: placeRow.place.details
                      color: root.dim
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.bodySmall
                      elide: Text.ElideRight
                    }

                    MouseArea {
                      anchors.fill: parent
                      hoverEnabled: true
                      cursorShape: Qt.PointingHandCursor
                      onEntered: {
                        root.pointAt(row.index)
                        root.searchIndex = placeRow.index
                      }
                      onClicked: root.pickPlace(placeRow.modelData)
                    }
                  }
                }
              }

              // A choice of two: its label at the start, the buttons at the
              // end.
              Item {
                width: parent.width
                height: buttonsControl.implicitHeight
                visible: row.isButtons

                Text {
                  anchors.left: parent.left
                  anchors.right: buttonsControl.left
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: row.label
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                  elide: Text.ElideRight
                }

                ButtonGroup {
                  id: buttonsControl
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  options: row.isButtons ? row.choices : []
                  value: row.field ? row.field.value : ""
                  focusable: false
                  cursorIndex: row.hasCursor && row.field ? row.field.options.indexOf(row.field.value) : -1
                  foreground: root.fg
                  background: "transparent"
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onChanged: function(value) { root.setField(row.field.path, value) }
                  onHovered: function(index, isHovered) { if (isHovered) root.pointAt(row.index) }
                }
              }

              // A choice among more: its label, then the list across the
              // panel, wide enough for a method's name.
              Column {
                width: parent.width
                spacing: Style.space(4)
                visible: row.isList

                Text {
                  width: parent.width
                  textFormat: Text.PlainText
                  text: row.label
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                  elide: Text.ElideRight
                }

                Dropdown {
                  id: listControl
                  width: parent.width
                  showLabel: false
                  options: row.isList ? row.choices : []
                  value: row.field ? row.field.value : ""
                  hasCursor: row.hasCursor
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  // The list sets its own value before it closes: bound to
                  // the setting again, it follows the file. The choice is
                  // applied once the list has closed and given the keys
                  // back, since choosing or leaving Custom rebuilds the rows,
                  // this one included.
                  onChanged: function(value) {
                    Qt.callLater(root.setField, row.field.path, value)
                    listControl.value = Qt.binding(function() { return row.field ? row.field.value : "" })
                  }
                  onHovered: function(isHovered) { if (isHovered) root.pointAt(row.index) }
                  onPopupOpenChanged: {
                    root.choosing = popupOpen
                    if (popupOpen) root.takeField(row.index)
                    else keyCatcher.forceActiveFocus()
                  }
                }
              }

              // A switch: its label at the start, the switch at the end; on
              // when its knob stands toward the end edge.
              Item {
                width: parent.width
                height: switchControl.implicitHeight
                visible: row.isSwitch

                Text {
                  anchors.left: parent.left
                  anchors.right: switchControl.left
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: row.label
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                  elide: Text.ElideRight
                }

                ToggleSwitch {
                  id: switchControl
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  checked: row.isSwitch && row.field.value === true
                  hasCursor: row.hasCursor
                  foreground: root.fg
                  onToggled: root.cycleField(row.field.path)
                  onHovered: function(isHovered) { if (isHovered) root.pointAt(row.index) }
                }
              }

              // Over a row of chips, the times that notify or a choice's
              // presets: their label, with the presets' unit.
              Text {
                width: parent.width
                visible: row.isChips || row.isPresets
                textFormat: Text.PlainText
                text: row.isChips || row.isPresets ? Model.fieldHeading(row.field, root.tr) : ""
                color: root.dim
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
                elide: Text.ElideRight
              }

              // The times that notify: a chip each, three by two, lit while
              // the time notifies. h and l walk the chips, Enter or Space
              // toggles the one under the cursor.
              Grid {
                id: chipGrid
                width: parent.width
                visible: row.isChips
                columns: 3
                columnSpacing: Style.space(6)
                rowSpacing: Style.space(6)

                Repeater {
                  // A count, not the keys: the chips stay in place while the
                  // settings change under them.
                  model: row.isChips ? row.field.options.length : 0

                  Button {
                    required property int index
                    readonly property string key: row.isChips ? row.field.options[index] : ""

                    width: (chipGrid.width - chipGrid.columnSpacing * (chipGrid.columns - 1)) / chipGrid.columns
                    text: row.isChips ? Model.optionLabel(row.field, key, root.tr) : ""
                    selected: row.isChips && row.field.value[key] === true
                    bordered: true
                    hasCursor: row.hasCursor && root.chip === index
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: row.toggleChip(index)
                    onHovered: function(isHovered) { if (isHovered) root.pointAt(row.index, index) }
                  }
                }
              }

              // A choice's presets as chips (a reminder set by hand in the
              // file among them), and the line under them: when the reminder
              // comes for the next time that notifies, the Hijri date the
              // adjustment gives today.
              Column {
                width: parent.width
                spacing: Style.space(6)
                visible: row.isPresets

                ButtonGroup {
                  options: row.isPresets ? row.choices : []
                  value: row.isPresets ? String(row.field.value) : ""
                  focusable: false
                  cursorIndex: row.hasCursor && row.isPresets ? row.field.options.indexOf(row.field.value) : -1
                  foreground: root.fg
                  background: "transparent"
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onChanged: function(value) { root.setField(row.field.path, value) }
                  onHovered: function(index, isHovered) { if (isHovered) root.pointAt(row.index) }
                }

                Text {
                  width: parent.width
                  visible: text !== ""
                  wrapMode: Text.Wrap
                  textFormat: Text.PlainText
                  text: row.isPresets ? Model.fieldNote(row.field, new Date(root.nowMs), root.day, root.config, root.tr) : ""
                  color: root.dim
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                }
              }

              Text {
                width: parent.width
                visible: root.problem !== null && row.field !== null && root.problem.path === row.field.path
                wrapMode: Text.Wrap
                textFormat: Text.PlainText
                text: root.problemText
                color: root.accent
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
              }
            }
          }
        }
      }
    }
  }
}
