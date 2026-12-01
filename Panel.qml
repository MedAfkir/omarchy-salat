import QtQuick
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

  readonly property string headline: Model.panelHeadline(day, tr)
  readonly property string subline: Model.panelSubline(day, tr)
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

        // ---- Header: the next prayer.
        Column {
          width: parent.width
          spacing: Style.space(2)

          Text {
            width: parent.width
            textFormat: Text.PlainText
            text: root.headline
            color: root.day && root.day.nowActive ? root.accent : root.fg
            font.family: root.fontFamily
            font.pixelSize: Style.font.heading
            font.bold: true
            elide: Text.ElideRight
          }

          Text {
            width: parent.width
            visible: text !== ""
            textFormat: Text.PlainText
            text: root.subline
            color: root.dim
            font.family: root.fontFamily
            font.pixelSize: Style.font.body
            elide: Text.ElideRight
          }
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
              height: Style.space(28)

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
