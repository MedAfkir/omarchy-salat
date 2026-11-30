import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import "lib/Model.js" as Model

// La seule partie du plugin qui agit : les notifications.
//
// Omarchy monte un service une seule fois par session, alors que le widget de
// la barre existe en un exemplaire par écran. Envoyer les notifications d'ici
// évite d'en recevoir deux sur un bureau à deux écrans.
//
// Le déclenchement repose sur un tic de deux secondes qui compare l'heure
// murale au programme du jour, et non sur un minuteur armé des heures à
// l'avance : un minuteur Qt se fige pendant la veille et ignore un changement
// d'heure ou de fuseau, alors que tout recalculer à chaque tic reste juste.
Item {
  id: root

  // Injectés par omarchy-shell au chargement.
  property var shell: null
  property var manifest: null

  readonly property string home: Quickshell.env("HOME")
  readonly property string configDir: Model.configDir(home, Quickshell.env("XDG_CONFIG_HOME"))
  readonly property string stateDir: Model.stateDir(home, Quickshell.env("XDG_STATE_HOME"))

  property var config: Model.defaults()
  property var weatherLocation: null
  readonly property var location: Model.effectiveLocation(config, weatherLocation)
  property var day: null

  // Tampons des annonces déjà faites (voir Model.announceStamp), gardés sur
  // disque : un redémarrage du shell ne doit pas répéter une annonce.
  property var fired: []

  // Une annonce manquée de moins de 90 secondes part quand même ; au-delà
  // (réveil après une veille), elle est notée sans bruit.
  readonly property int graceSeconds: 90

  // Rien ne part tant que les dossiers n'existent pas et que les deux fichiers
  // n'ont pas été lus : sinon l'état écrit au premier tic serait perdu.
  property bool dirsReady: false
  property bool configLoaded: false
  property bool firedLoaded: false
  readonly property bool ready: dirsReady && configLoaded && firedLoaded

  // ---------------------------------------------------------------- fichiers

  // Les dossiers d'abord : une écriture atomique remplace le fichier par
  // renommage, ce qui suppose que le dossier existe.
  Process {
    id: dirs
    command: ["mkdir", "-p", root.configDir, root.stateDir]
    onExited: {
      root.dirsReady = true
      configFile.reload()
      firedFile.reload()
    }
  }

  // Quickshell ne surveille pas un fichier qui n'existe pas encore : tant
  // qu'un fichier manque, on le relit de temps en temps.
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
      // Un fichier en cours d'édition peut être du JSON invalide : on garde
      // alors les derniers réglages valides.
      var parsed = Model.parseConfig(text())
      if (parsed) root.config = parsed
      root.configMissing = false
      root.configLoaded = true
    }
    onLoadFailed: function(error) {
      root.configLoaded = true
      if (error !== FileViewError.FileNotFound) {
        console.warn("salat: lecture impossible de " + path + " : " + error)
        return
      }
      // Premier lancement : on crée le fichier avec les valeurs par défaut,
      // pour que l'utilisateur ait quelque chose à modifier.
      root.config = Model.defaults()
      root.configMissing = true
      if (root.dirsReady) configFile.setText(Model.serializeConfig(root.config))
    }
    onSaveFailed: function(error) { console.warn("salat: écriture impossible de " + path + " : " + error) }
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
      // Absent au premier lancement, ce qui revient à une liste vide.
      if (error !== FileViewError.FileNotFound) console.warn("salat: lecture impossible de " + path + " : " + error)
      root.firedLoaded = true
    }
    onSaveFailed: function(error) { console.warn("salat: écriture impossible de " + path + " : " + error) }
  }

  // ---------------------------------------------------------------- notifications

  // Passe par l'outil d'Omarchy, qui respecte le mode Ne pas déranger : une
  // notification retenue reste consultable dans l'historique.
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
  //   omarchy-shell salat next     prochaine prière
  //   omarchy-shell salat today    horaires du jour
  //   omarchy-shell salat test     envoie une notification d'essai
  //   omarchy-shell salat reload   relit les réglages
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
