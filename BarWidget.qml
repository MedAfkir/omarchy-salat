import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Ui
import "lib/Model.js" as Model

// L'élément de la barre : la prochaine prière et le temps restant, par
// exemple « Asr 15:42 · 1h12 ». Un clic ouvre le panneau de la journée.
//
// Il relit lui-même le fichier de réglages et recalcule les horaires au lieu
// de les demander au service : le calcul ne coûte que quelques opérations, et
// la barre reste juste même si le service n'est pas encore chargé.
BarWidget {
  id: root
  moduleName: Model.PLUGIN_ID

  readonly property string home: Quickshell.env("HOME")
  readonly property string configPath: Model.configDir(home, Quickshell.env("XDG_CONFIG_HOME")) + "/config.json"

  property var config: Model.defaults()
  property var weatherLocation: null
  readonly property var location: Model.effectiveLocation(config, weatherLocation)
  property var day: null

  readonly property string displayText: Model.barText(day, config)

  // Couleur d'alerte pendant les premières minutes d'une prière et les cinq
  // dernières minutes avant elle.
  readonly property bool highlighted: day !== null
    && (day.nowActive || (day.next !== null && day.next.isPrayer && day.remainingMs <= 5 * 60000))

  // Barre verticale : une colonne étroite, donc le nom puis le temps restant.
  readonly property var verticalLines: day === null || day.next === null
    ? [""]
    : [Model.label(day.next.key).slice(0, 3), Model.formatCountdown(day.remainingMs).replace(/\s+/g, "")]

  function recompute() {
    root.day = Model.buildDay(new Date(), root.config, root.location)
  }

  function refresh() {
    configFile.reload()
    weatherFile.reload()
    recompute()
  }

  onConfigChanged: recompute()
  onLocationChanged: recompute()

  // ---------------------------------------------------------------- fichiers

  FileView {
    id: configFile
    path: root.configPath
    watchChanges: true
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

  // Le fichier de réglages est créé par le service au premier lancement, et la
  // position météo d'Omarchy peut apparaître à tout moment : tant que l'un
  // manque, on le relit de temps en temps.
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

  // Le compte à rebours est à la minute : un recalcul toutes les cinq
  // secondes suffit, et il rattrape tout seul la sortie de veille.
  Timer {
    interval: 5000
    running: true
    repeat: true
    triggeredOnStart: true
    onTriggered: root.recompute()
  }

  // ---------------------------------------------------------------- panneau
  //
  // La barre suit le widget posé dans son emplacement, pas le panneau qu'il
  // contient : open, close et opened vivent donc ici et sont relayés.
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

  // Le repère « panneau ouvert » de la barre s'étend sur la largeur du texte,
  // comme pour l'horloge.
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

  // omarchy-shell salat.horaires toggle   (pour un raccourci clavier)
  ShellIpc {
    target: Model.PLUGIN_ID

    function open(): void { root.open() }
    function close(): void { root.close() }
    function show(): void { root.open() }
    function hide(): void { root.close() }
    function toggle(): void { root.togglePanel() }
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
    tooltipText: Model.tooltipText(root.day)
    // Un texte à lire, pas une icône à presser : pas d'effet d'enfoncement.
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
