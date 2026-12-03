import QtQuick
import Quickshell.Io
import qs.Commons
import "lib/Model.js" as Model

// The interface language, in the form Model's text functions take it.
//
// `lookup` reads the plugin's catalogs (i18n/<code>.json) through Omarchy's
// plugin translation mechanism, which follows the language chosen in Omarchy
// and falls back to English key by key, and writes numbers the way Omarchy's
// clock writes them. It also carries the Arabic catalog, whatever the
// language, the clock of Omarchy's format locale, and Omarchy's language
// code, which the city search asks for place names in. It is rebuilt whenever
// the language, a catalog or the number format changes, so every binding
// that hands it to Model re-renders on a language switch, without a restart.
//
// The surfaces read it through Model.reader, which applies the settings: the
// prayer-name style and the time format.
QtObject {
  id: root

  readonly property Translations catalogs: Translations {
    directory: Qt.resolvedUrl("i18n")
  }

  // The Arabic catalog whatever the language: the Arabic names style, and the
  // Arabic names beside the others in the panel. Read with Quickshell's
  // FileView rather than Omarchy's WatchedFile, which older Omarchy 4
  // releases do not export.
  readonly property FileView arabicCatalog: FileView {
    path: Qt.resolvedUrl("i18n/ar.json")
    blockLoading: true
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
  }

  // Omarchy's format locale ("en-US", "fr-FR" …), as Omarchy's clock reads
  // it: whether it writes times on a 12-hour clock, and its AM/PM markers.
  readonly property var formatLocale: Qt.locale(I18n.formatLocale)

  readonly property var lookup: ({
    // The catalogs and the number format are read here so that the lookup is
    // rebuilt when they change.
    strings: root.catalogs.strings,
    decimal: I18n.decimal,
    zeroDigit: I18n.zeroDigit,
    t: function(key) { return root.catalogs.t(key) },
    tn: function(key, count) { return root.catalogs.tn(key, count) },
    number: function(value, decimals) { return I18n.formatNumber(value, decimals) },
    arabic: Model.catalogLookup(root.arabicCatalog.text()),
    language: I18n.language,
    clock: {
      pattern: root.formatLocale.timeFormat(Locale.ShortFormat),
      am: root.formatLocale.amText,
      pm: root.formatLocale.pmText
    }
  })
}
