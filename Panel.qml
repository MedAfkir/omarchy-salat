import QtQuick
import QtQuick.Shapes
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "lib/Model.js" as Model

// The panel that opens on a click in the bar. Two views on one surface:
//   the day       the next prayer, the day's six times, the date, the
//                 location and the calculation method;
//   the settings  the calculation, display and notification settings,
//                 changed here and written to the file by the widget, and a
//                 button that sends a test notification; reached from the
//                 day view (the gear, Enter or S) and from the widget's IPC
//                 (settings). Escape goes back to the day.
//
// It has no data of its own: it reads the day computed by the widget that
// hosts it (hostWidget.day), recomputed every five seconds, and the settings
// it read from the file (hostWidget.config); a change is applied through
// Model and written by the widget (hostWidget.saveConfig). Its texts follow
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
  readonly property real nowMs: day ? day.now.getTime() : Date.now()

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
  // number typed is applied, and the cursor goes back to the first field.
  function showSettings(fromKeyboard) {
    root.dismissLists()
    root.releaseKeys()
    root.problem = null
    root.cursor = 0
    root.cursorActive = fromKeyboard === true
    settingsScroll.contentY = 0
    root.view = "settings"
    if (root.opened) keyCatcher.forceActiveFocus()
  }

  // Back to the day, from Escape or the back button.
  function showDay() {
    root.leaveSettings()
    keyCatcher.forceActiveFocus()
  }

  // Closes what the settings view has open, a typed number applied, and
  // shows the day.
  function leaveSettings() {
    root.dismissLists()
    root.releaseKeys()
    root.problem = null
    root.view = "day"
  }

  // omarchy-shell io.github.medafkir.salat settings
  function openSettings() {
    root.showSettings(true)
    if (!root.opened) root.open()
  }

  onOpenedChanged: if (!root.opened) root.leaveSettings()

  // ---------------------------------------------------------------- settings view
  //
  // Its fields come from Model, for the settings as the widget last read
  // them: an edit of the file by hand shows here. The rows are kept while
  // only values change, and rebuilt when the list itself does (Custom
  // chosen, Isha timed by minutes).
  readonly property var fields: Model.settingsFields(config)
  readonly property string fieldPaths: fields.map(function(field) { return field.path }).join(" ")

  function fieldAt(path) {
    for (var i = 0; i < root.fields.length; i++)
      if (root.fields[i].path === path) return root.fields[i]
    return null
  }

  // The keyboard cursor, on a field: shown once the keyboard moves it or the
  // mouse points at a field. j and k move it, h and l change the value,
  // Enter types a number, opens a list, turns a switch over or presses the
  // button.
  property int cursor: 0
  property bool cursorActive: false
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

  function setField(path, value) {
    root.applyResult(Model.applySetting(root.config, path, value))
  }

  function stepField(direction) {
    var field = root.fields[root.cursor]
    if (field) root.applyResult(Model.stepSetting(root.config, field.path, direction))
  }

  function cycleField(path) {
    root.applyResult(Model.cycleSetting(root.config, path))
  }

  // The test button: the service sends the notification, as it sends every
  // other one; the widget asks it to.
  function sendTest() {
    if (root.hostWidget) root.hostWidget.sendTestNotification()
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
    root.cursor = Math.max(0, Math.min(root.fields.length - 1, root.cursor + delta))
    Qt.callLater(root.revealCursor)
  }

  // The mouse points at a field: the cursor follows, unless a number is
  // being typed or a list is open.
  function pointAt(index) {
    if (root.editingPath !== "" || root.choosing) return
    root.cursorActive = true
    root.cursor = index
  }

  // Enter or Space on the cursor's field: type a number, open a list, take
  // the other of two options, turn a switch over, or press the button.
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
        if (root.view !== "settings") return
        if (dy !== 0) root.moveCursor(dy)
        else if (root.cursorActive) root.stepField(dx)
        else root.cursorActive = true
      }
      onActivateRequested: {
        if (root.view === "settings") root.activateCursor()
        else root.showSettings(true)
      }
      onTextKey: function(t) {
        if (root.view === "day") {
          if (t === "s" || t === "S") root.showSettings(true)
          return
        }
        // A number typed on a number field starts typing it there.
        var row = fieldRepeater.itemAt(root.cursor)
        if (row && row.isNumber && Model.startsNumber(t)) row.startEditing(t)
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
            x: skyWindow.fromStart(centerFromStart) - width / 2
            y: centerY - height / 2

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

            Shape {
              anchors.fill: parent
              preferredRendererType: Shape.CurveRenderer

              ShapePath {
                fillColor: root.moonColor
                strokeColor: "transparent"

                // The limb: from the top, round the lit side, to the bottom
                // (angles clockwise from 3 o'clock).
                PathAngleArc {
                  centerX: moon.width / 2
                  centerY: moon.height / 2
                  radiusX: moon.radius
                  radiusY: moon.radius
                  startAngle: -90
                  sweepAngle: moon.litRight ? 180 : -180
                }

                // The terminator: from the bottom back to the top.
                PathAngleArc {
                  moveToStart: false
                  centerX: moon.width / 2
                  centerY: moon.height / 2
                  radiusX: moon.terminatorRadius
                  radiusY: moon.radius
                  startAngle: 90
                  sweepAngle: moon.crescent === moon.litRight ? -180 : 180
                }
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
          // width and rise in sevenths of the hill's height.
          Shape {
            id: hills
            function across(fraction) { return skyWindow.fromStart(fraction * hills.width) }
            function rise(sevenths) { return skyWindow.hill * (1 - sevenths / 7) }

            anchors.left: parent.left
            anchors.right: parent.right
            y: ground.y - skyWindow.hill
            height: skyWindow.hill + 1
            preferredRendererType: Shape.CurveRenderer

            ShapePath {
              fillColor: root.ground
              strokeColor: "transparent"
              startX: hills.across(0)
              startY: hills.rise(0)

              PathCubic {
                control1X: hills.across(0.17); control1Y: hills.rise(5)
                control2X: hills.across(0.32); control2Y: hills.rise(-1)
                x: hills.across(0.51); y: hills.rise(3)
              }
              PathCubic {
                control1X: hills.across(0.69); control1Y: hills.rise(7)
                control2X: hills.across(0.81); control2Y: hills.rise(6)
                x: hills.across(1); y: hills.rise(1)
              }
              PathLine { x: hills.across(1); y: hills.height }
              PathLine { x: hills.across(0); y: hills.height }
              PathLine { x: hills.across(0); y: hills.rise(0) }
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

        // ---- The day's six times.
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
                text: Model.label(row.modelData.key, root.tr)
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
                text: Model.arabicName(row.modelData.key, root.tr)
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

        Rectangle {
          width: parent.width
          height: 1
          color: root.faint
        }

        // ---- Footer: date, location, method; the gear opens the settings.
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
              readonly property bool isNumber: field !== null && field.kind === "number"
              // A choice among two options takes buttons, among more a list.
              readonly property bool isButtons: field !== null && field.kind === "choice" && field.options.length <= 2
              readonly property bool isList: field !== null && field.kind === "choice" && field.options.length > 2
              readonly property bool isSwitch: field !== null && field.kind === "switch"
              readonly property bool isAction: field !== null && field.kind === "action"
              readonly property string label: field ? Model.fieldLabel(field, root.tr) : ""
              readonly property string shownValue: field ? Model.fieldText(field, root.tr) : ""
              readonly property var choices: field && field.kind === "choice"
                ? field.options.map(function(option) {
                    return { value: option, label: Model.optionLabel(row.field, option, root.tr) }
                  })
                : []

              width: settingsColumn.width
              spacing: Style.space(6)

              // Enter or Space on the field.
              function activate() {
                if (row.isNumber) {
                  row.startEditing("")
                } else if (row.isList) {
                  listControl.open()
                } else if (row.isButtons || row.isSwitch) {
                  root.cycleField(row.field.path)
                } else if (row.isAction) {
                  root.sendTest()
                }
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

              Connections {
                target: root
                function onDismissLists() {
                  listControl.close()
                  row.stopEditing(true, false)
                }
              }

              PanelSeparator {
                visible: row.firstOfSection
                foreground: root.fg
              }

              PanelSectionHeader {
                visible: row.firstOfSection
                text: row.field ? Model.sectionTitle(row.field.section, root.tr) : ""
                foreground: root.fg
                fontFamily: root.fontFamily
              }

              // A number: its label at the start, the field and its unit at
              // the end.
              Item {
                width: parent.width
                height: numberControl.implicitHeight
                visible: row.isNumber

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
                    width: Style.space(64)
                    text: row.shownValue
                    horizontalAlignment: TextInput.AlignHCenter
                    inputMethodHints: Qt.ImhFormattedNumbersOnly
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

              // The button that sends a test notification, across the panel.
              Button {
                width: parent.width
                visible: row.isAction
                text: row.label
                iconText: "󰂚"
                bordered: true
                hasCursor: row.hasCursor
                foreground: root.fg
                fontFamily: root.fontFamily
                onClicked: root.sendTest()
                onHovered: function(isHovered) { if (isHovered) root.pointAt(row.index) }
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
