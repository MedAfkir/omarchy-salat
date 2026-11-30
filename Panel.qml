import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "lib/Model.js" as Model

// Le panneau qui s'ouvre au clic sur la barre : la prochaine prière, les six
// horaires du jour, la date, le lieu et la méthode de calcul.
//
// Il n'a pas de données à lui : il lit la journée calculée par le widget qui
// l'héberge (hostWidget.day), recalculée toutes les cinq secondes.
Panel {
  id: root
  moduleName: Model.PLUGIN_ID
  ipcTarget: Model.PLUGIN_ID + ".panel"
  manageIpc: false

  // Injectés par BarWidget.injectPanel().
  property var anchorItem: null
  property var hostWidget: null

  // La barre identifie un panneau par le widget posé dans son emplacement.
  readonly property var barIdentity: hostWidget || root

  readonly property var day: hostWidget ? hostWidget.day : null
  readonly property var config: hostWidget ? hostWidget.config : Model.defaults()
  readonly property real nowMs: day ? day.now.getTime() : Date.now()

  readonly property color fg: bar ? bar.foreground : Commons.Color.foreground
  readonly property color dim: Qt.rgba(fg.r, fg.g, fg.b, 0.6)
  readonly property color faint: Qt.rgba(fg.r, fg.g, fg.b, 0.25)
  readonly property color accent: bar ? bar.urgent : Commons.Color.urgent
  readonly property string fontFamily: bar ? bar.fontFamily : Style.font.family

  readonly property string headline: {
    if (!day) return "Horaires de prière"
    if (day.nowActive) return "C'est l'heure " + Model.OF_PRAYER[day.current.key]
    if (!day.next) return "Horaires de prière"
    return Model.label(day.next.key) + " à " + Model.formatTime(day.next.date)
  }

  readonly property string subline: {
    if (!day || !day.next) return ""
    if (day.nowActive) return "Ensuite : " + Model.label(day.next.key) + " à " + Model.formatTime(day.next.date)
    return Model.formatCountdownLong(day.remainingMs)
  }

  readonly property string locationLine: {
    if (!day) return ""
    var text = Model.locationText(day.location)
    return day.location.source === "omarchy" ? text + " (position météo d'Omarchy)" : text
  }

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

        // ---- En-tête : la prochaine prière.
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

        // ---- Les six horaires du jour.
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
                text: Model.label(row.modelData.key)
                color: row.textColor
                font.family: root.fontFamily
                font.pixelSize: Style.font.subtitle
                font.bold: row.isNextRow
              }

              Text {
                anchors.horizontalCenter: parent.horizontalCenter
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: Model.LABELS_AR[row.modelData.key]
                color: row.isNextRow ? row.textColor : root.faint
                font.pixelSize: Style.font.body
              }

              Text {
                anchors.right: parent.right
                anchors.rightMargin: Style.space(10)
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: Model.formatTime(row.modelData.date)
                color: row.textColor
                font.family: root.fontFamily
                font.pixelSize: Style.font.subtitle
                font.bold: row.isNextRow
              }
            }
          }
        }

        // ---- Pas de position : expliquer comment en donner une.
        Text {
          width: parent.width
          visible: root.day === null
          wrapMode: Text.Wrap
          textFormat: Text.PlainText
          text: "Aucune position configurée.\n\n"
            + "Renseignez latitude et longitude dans ~/.config/salat/config.json, "
            + "ou réglez la position météo d'Omarchy :\n"
            + "omarchy-weather-location --set Paris 48.8566,2.3522"
          color: root.fg
          font.family: root.fontFamily
          font.pixelSize: Style.font.body
        }

        Rectangle {
          width: parent.width
          height: 1
          color: root.faint
        }

        // ---- Pied : date, lieu, méthode.
        Column {
          width: parent.width
          spacing: Style.space(2)

          Text {
            width: parent.width
            textFormat: Text.PlainText
            text: Model.formatDateLong(new Date(root.nowMs))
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
            text: root.day ? root.day.methodLabel : ""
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
