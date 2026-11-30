import QtQuick
import qs.Commons

// The interface language, in the form Model's text functions take it.
//
// `lookup` reads the plugin's catalogs (i18n/<code>.json) through Omarchy's
// plugin translation mechanism, which follows the language chosen in Omarchy
// and falls back to English key by key, and writes numbers the way Omarchy's
// clock writes them. It is rebuilt whenever the language, a catalog or the
// number format changes, so every binding that hands it to Model re-renders
// on a language switch, without a restart.
QtObject {
  id: root

  readonly property Translations catalogs: Translations {
    directory: Qt.resolvedUrl("i18n")
  }

  // Omarchy's language code: "en", "fr", "ar", "pt-BR" …
  readonly property string code: catalogs.language

  readonly property var lookup: ({
    // The catalogs and the number format are read here so that the lookup is
    // rebuilt when they change.
    strings: root.catalogs.strings,
    decimal: I18n.decimal,
    zeroDigit: I18n.zeroDigit,
    t: function(key) { return root.catalogs.t(key) },
    tn: function(key, count) { return root.catalogs.tn(key, count) },
    number: function(value, decimals) { return I18n.formatNumber(value, decimals) }
  })
}
