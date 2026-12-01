import QtQuick
import QtQuick.Shapes
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "lib/Model.js" as Model

// The panel that opens on a click in the bar: the next prayer, the day's six
// times, the date, the location and the calculation method.
//
// It has no data of its own: it reads the day computed by the widget that
// hosts it (hostWidget.day), recomputed every five seconds. Its texts follow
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

  readonly property Language language: Language {}
  readonly property var tr: language.lookup

  // The Arabic catalog whatever the language: the rows show the Arabic names
  // beside the interface's. Read with Quickshell's FileView rather than
  // Omarchy's WatchedFile, which older Omarchy 4 releases do not export.
  readonly property FileView arabicCatalog: FileView {
    path: Qt.resolvedUrl("i18n/ar.json")
    blockLoading: true
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
  }
  readonly property var arabicNames: Model.catalogLookup(arabicCatalog.text())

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
  // The sun's own color, natural like the sky's.
  readonly property color sunColor: "#f6d59a"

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

  KeyboardPanel {
    id: panel
    anchorItem: root.anchorItem
    owner: root.barIdentity
    bar: root.bar
    open: root.opened
    centerOnBar: true
    focusTarget: keyCatcher
    contentWidth: panel.fittedContentWidth(Style.space(300))
    contentHeight: panel.fittedContentHeight(column.implicitHeight)

    PanelKeyCatcher {
      id: keyCatcher
      anchors.fill: parent
      onCloseRequested: root.close()
      onTabRequested: function(direction) { root.switchPanel(direction) }

      Column {
        id: column
        width: parent.width
        spacing: Style.space(10)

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
          // The ground's curve rises this high above the band; the sun's
          // horizon runs halfway up it.
          readonly property real hill: Style.space(6)
          readonly property real horizonY: ground.y - hill / 2
          // The sun's center keeps this far from the window's sides and top.
          readonly property real inset: Style.space(16)
          readonly property real glowRadius: Style.space(18)

          // From the zenith at the top to the horizon at the ground's edge.
          gradient: Gradient {
            GradientStop { position: 0; color: root.sky ? root.sky.zenith : "transparent" }
            GradientStop {
              position: skyWindow.height > 0 ? ground.y / skyWindow.height : 1
              color: root.sky ? root.sky.horizon : "transparent"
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
            readonly property real centerFromStart: skyWindow.inset
              + (place ? place.across : 0) * (skyWindow.width - 2 * skyWindow.inset)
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

              // The Arabic name, unless the interface already reads in Arabic.
              Text {
                anchors.horizontalCenter: parent.horizontalCenter
                anchors.verticalCenter: parent.verticalCenter
                visible: root.language.code !== "ar"
                textFormat: Text.PlainText
                text: Model.label(row.modelData.key, root.arabicNames)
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

        // ---- Footer: date, location, method.
        Column {
          width: parent.width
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
      }
    }
  }
}
