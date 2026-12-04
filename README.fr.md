# Salat : les horaires de prière dans la barre d'Omarchy

[![Tests](https://github.com/MedAfkir/omarchy-salat/actions/workflows/test.yml/badge.svg)](https://github.com/MedAfkir/omarchy-salat/actions/workflows/test.yml)

[English version](README.md)

Un plugin pour [Omarchy 4](https://omarchy.org) qui affiche la prochaine
prière dans la barre, la journée complète au clic, et vous prévient à l'heure
de chaque prière. Les horaires sont calculés sur votre ordinateur, sans
connexion. L'interface parle la langue choisie dans Omarchy : anglais, français
ou arabe (de droite à gauche), et anglais pour les autres langues en attendant
une traduction. Les noms des prières existent aussi en turc, indonésien,
malais, ourdou, persan, bengali, ouzbek, swahili, russe et allemand.

```
 Asr 15:42 · 1h12
```

## Ce que fait le plugin

- **Dans la barre** : la prochaine prière, son heure et le temps restant
  (`Asr 15:42 · 1h12`). Pendant les dix premières minutes d'une prière, la
  barre affiche `Asr · maintenant` (en français). Le texte prend la couleur d'alerte du thème
  pendant ces dix minutes et pendant les cinq minutes qui précèdent une prière.
- **Au clic** : un panneau avec les six horaires du jour (Fajr, Chourouq,
  Dhohr, Asr, Maghrib, Icha), la prochaine prière en évidence, les dates
  grégorienne et hégirienne, le lieu et la méthode de calcul. Son en-tête est une fenêtre sur le ciel : nuit,
  aube, jour ou crépuscule, d'après la hauteur réelle du soleil, indiquée en
  degrés dans un coin. Le jour, le soleil se tient là où il en est de sa
  course, et disparaît derrière le sol en se couchant. La nuit, la lune
  traverse la fenêtre avec sa phase réelle, et les étoiles apparaissent à
  mesure que le ciel s'assombrit.
- **La date hégirienne** : d'après le calendrier officiel Umm al-Qura
  d'Arabie saoudite (1924 à 2077), et le calendrier islamique tabulaire en
  dehors. Si votre pays commence ses mois un ou deux jours avant ou après
  Umm al-Qura, décalez la date de deux jours au plus dans un sens ou dans
  l'autre. Les noms des mois sont dans votre langue.
- **Joumou'a le vendredi** : le vendredi, le Dhohr s'affiche comme Joumou'a
  dans la barre, le panneau, les notifications et la ligne de commande, dans
  votre langue. Si votre mosquée la tient à heure fixe, réglez cette heure :
  elle remplace le Dhohr du vendredi, et seulement celui-là.
- **Réglages dans le panneau** : l'engrenage en bas du panneau (ou Entrée,
  ou `S`) ouvre sa vue des réglages : la position (la position météo
  d'Omarchy, une ville recherchée par son nom, ou des coordonnées) ; la
  méthode de calcul, des angles
  personnalisés (Fajr, et Icha par son angle ou par un nombre fixe de
  minutes après le Maghrib), l'école de l'Asr et la règle des hautes
  latitudes ; un tableau des horaires du jour, chacun avec son décalage en
  minutes pour suivre votre mosquée ; une heure fixe pour la Joumou'a ; ce
  qu'affiche la barre, les noms des prières et l'horloge ; le décalage de la
  date hégirienne ; les notifications. Un changement se voit aussitôt dans la barre, le panneau
  et les prochaines notifications ; une valeur hors limites est refusée
  avec une explication.
- **Notifications** : une notification à l'heure de chaque prière, et, si vous
  l'activez, un rappel quelques minutes avant ; vous choisissez les prières
  notifiées, Chourouq compris. Le mode Ne pas déranger est respecté : une
  notification retenue reste dans l'historique.
- **Hors ligne et discret** : les horaires sont calculés sur votre
  ordinateur. Le seul accès réseau est la recherche de ville, et seulement
  quand vous tapez le nom d'une ville dans la vue des réglages : ce que vous
  tapez part chez Open-Meteo, rien d'autre, et jamais en arrière-plan. La
  position vient de vos réglages ou de la position météo d'Omarchy, jamais
  d'une géolocalisation par adresse IP.
- **Méthodes de calcul** : 23 autorités, Musulmans de France à 12°, Ligue
  islamique mondiale, ISNA, Égypte, Karachi, Umm al-Qura,
  région du Golfe, Koweït, Qatar, Dubaï, Singapour (MUIS), Malaisie (JAKIM),
  Indonésie (Kemenag), Diyanet, Russie, Jordanie, Lisbonne, Tunisie, Algérie,
  Maroc, Moonsighting Committee (Fajr et Icha saisonniers, après le
  crépuscule général, rouge ou blanc), Téhéran et Jafari, ou des angles
  personnalisés. Asr chaféite ou hanafite. Un décalage en minutes par prière
  permet de s'aligner sur le calendrier de votre mosquée.
- **La méthode de votre région** : au premier lancement, le panneau suggère
  la méthode habituellement suivie dans le pays du fuseau horaire de votre
  ordinateur (Diyanet en Turquie, Kemenag en Indonésie, Musulmans de France
  en France, la Ligue islamique mondiale là où aucune méthode n'est
  connue). Le fuseau est lu sur votre ordinateur, celui réglé dans le menu
  d'Omarchy ; rien n'est envoyé. Confirmer
  l'applique ; En choisir une autre ouvre la méthode dans la vue des
  réglages. Tant que vous n'avez pas choisi, les horaires suivent la Ligue
  islamique mondiale. Rien n'est décidé à votre place, et une fois la
  méthode choisie, la suggestion ne revient pas.
- **Plusieurs écrans, mise en veille** : une seule notification même avec
  plusieurs écrans, et pas de rafale de notifications au réveil.
- **Votre langue** : la barre, le panneau, les notifications et la ligne de
  commande suivent la langue d'Omarchy et en changent avec elle, sans
  redémarrage. En arabe, le panneau se lit de droite à gauche. Les nombres
  s'écrivent comme ceux de l'horloge d'Omarchy. Les noms des prières se
  lisent dans les mots de votre langue (`Öğle`, `Dzuhur`), en écriture
  arabe, ou dans la translittération internationale (`Dhuhr`), quelle que
  soit la langue. Les heures suivent l'horloge de 12 ou 24 heures de votre
  région Omarchy (`2:37 PM` en anglais américain, `14:37` en français),
  ou celle que vous choisissez.

## Prérequis

Omarchy 4 (le shell « Quattro »). Le plugin n'a aucune dépendance à installer.

## Installation

### Depuis GitHub

```bash
omarchy plugin add https://github.com/MedAfkir/omarchy-salat.git --enable
```

### À la main (pour tester une copie locale)

Le dossier d'installation doit porter l'identifiant du plugin
(`io.github.medafkir.salat`). Depuis le dossier du projet, copiez seulement les
fichiers du plugin (`node_modules/` et `test/` ne servent qu'aux tests) :

```bash
dest=~/.config/omarchy/plugins/io.github.medafkir.salat
mkdir -p "$dest"
cp -r manifest.json Service.qml BarWidget.qml Panel.qml Language.qml lib i18n LICENSE README.md README.fr.md config.example.json "$dest/"
omarchy plugin validate "$dest"
omarchy-shell shell rescanPlugins
omarchy plugin enable io.github.medafkir.salat
```

Le widget se place à droite de l'horloge. Pour le déplacer :
`omarchy bar move io.github.medafkir.salat --section right`.

### Mettre à jour depuis la v0.1

La version 0.1 utilisait l'identifiant provisoire `salat.horaires`.
Supprimez-la, puis ajoutez la version actuelle :

```bash
omarchy plugin remove salat.horaires
omarchy plugin add https://github.com/MedAfkir/omarchy-salat.git --enable
```

Si `omarchy plugin remove` ne la trouve pas, supprimez
`~/.config/omarchy/plugins/salat.horaires` et lancez
`omarchy-shell shell rescanPlugins`.

Vos réglages (`~/.config/salat/config.json`) et la liste des notifications déjà
envoyées sont conservés : ils ne dépendent pas de l'identifiant du plugin. La
méthode de vos réglages compte comme choisie : le panneau n'en suggère pas
d'autre. Si
un raccourci clavier lance `omarchy-shell salat.horaires toggle`, remplacez-le
par `omarchy-shell io.github.medafkir.salat toggle`.

## Régler la position

Dans la vue des réglages du panneau (l'engrenage), la section Position
propose trois sources, en pastilles :

1. **Météo** : la position météo d'Omarchy, partagée avec le widget météo,
   par défaut. Réglez-la depuis le panneau météo d'Omarchy, ou :

   ```bash
   omarchy-weather-location --set "Paris" 48.8566,2.3522
   ```

2. **Recherche** : tapez le nom de votre ville (deux lettres au moins) ; les
   lieux trouvés s'affichent avec leur région et leur pays, dans la langue
   d'Omarchy, pour distinguer les homonymes. Choisissez-en un à la souris, ou
   avec les flèches haut et bas puis Entrée : son nom et ses coordonnées sont
   enregistrés. La recherche envoie à
   [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) (gratuit, sans
   clé) ce que vous tapez, et rien d'autre ; c'est le seul accès réseau du
   plugin. Hors connexion, elle le dit.

3. **Coordonnées** : saisissez votre latitude et votre longitude, en degrés
   (sud et ouest en négatif), comme votre langue écrit les nombres.

Une ville trouvée ou des coordonnées saisies passent avant la position
météo. Sous les pastilles, la vue affiche la position utilisée et d'où elle
vient. Les coordonnées peuvent aussi s'écrire à la main dans `location` dans
`~/.config/salat/config.json` (voir plus bas).

Sans position, la barre affiche `Salat` et le panneau explique quoi faire.

## Réglages

Le fichier `~/.config/salat/config.json` est créé au premier lancement. Les
modifications s'appliquent immédiatement, sans redémarrage. Un exemple complet
est dans [`config.example.json`](config.example.json). Une valeur absente ou
invalide reprend sa valeur par défaut.

Tous les réglages se changent aussi dans la vue des réglages du panneau,
qui écrit ce fichier pour vous ; une modification à la main s'y affiche. La
vue a sept sections :

- Position : d'où elle vient (la position météo d'Omarchy, une ville
  recherchée, ou des coordonnées), et dessous la position utilisée (voir
  [Régler la position](#régler-la-position)).
- Calcul : la méthode, ses angles, l'école de l'Asr, la règle des hautes
  latitudes.
- Prières : un tableau des horaires du jour, Chourouq compris, chacun avec
  son décalage (− / +, minute par minute) et l'heure qu'il donne, pour voir
  l'effet d'un décalage là où on le règle.
- Joumou'a : une heure fixe au lieu de celle du Dhohr, pour le vendredi ;
  activée, l'heure, saisie comme votre horloge l'écrit (`13:30`, `1:30 PM`)
  ou avancée cinq minutes à la fois.
- Affichage : ce qu'affiche la barre, les noms des prières et l'horloge.
- Date hégirienne : son décalage, de -2 à +2 jours, en cinq pastilles, et
  dessous la date qu'il donne aujourd'hui.
- Notifications, leur interrupteur dans l'en-tête de la section.
  Désactivées, la section le dit et n'affiche rien d'autre. Activées : les
  horaires notifiés, une pastille chacun ; le rappel, aucun ou 5, 10, 15 ou
  30 minutes avant chaque prière (un rappel réglé à la main dans le fichier
  s'affiche en pastille de plus) ; et quand il arrive pour la prochaine
  prière.

`omarchy-shell salat test` envoie une notification d'essai : l'annonce de la
prochaine prière, dans votre langue, qui dit que c'est un essai. Elle part
même quand les notifications sont désactivées, mais le mode Ne pas déranger
la retient quand même.

Dans la vue des réglages, au clavier : `j`/`k` ou les flèches haut et bas
passent d'un champ à l'autre, `h`/`l` ou les flèches gauche et droite changent
la valeur (l'option suivante, un demi-degré, une minute, cinq minutes pour
l'heure de la Joumou'a ; vers le côté où le bouton d'un interrupteur est
activé, il s'active, dans l'autre sens il se désactive) ou parcourent les
pastilles des horaires notifiés, Entrée ou Espace saisit un nombre ou une
heure, ouvre une liste ou la recherche de ville, passe à l'option suivante,
bascule un interrupteur ou la pastille sous le curseur (taper un chiffre
commence aussi la saisie), Échap revient à la journée, et Tab passe au panneau voisin. Dans une langue écrite de droite à gauche, la vue est en miroir, et
`h`/`l` avec elle : `h` va vers + (à gauche dans ce cas). Dans la recherche
de ville, les flèches haut et bas parcourent les lieux trouvés, Entrée en
choisit un, et Échap ou Tab rendent les touches à la vue.

| Clé | Valeurs | Par défaut | Rôle |
|---|---|---|---|
| `location` | `{ "source", "name", "latitude", "longitude" }` ; `source` : `omarchy`, `search`, `coordinates` | `omarchy`, vide | Votre position : la position météo d'Omarchy, une ville trouvée par la recherche, ou des coordonnées saisies. Des coordonnées complètes servent quelle que soit la source ; sans elles, la position météo d'Omarchy |
| `method` | `france12`, `mwl`, `isna`, `egypt`, `karachi`, `ummalqura`, `gulf`, `kuwait`, `qatar`, `dubai`, `singapore`, `malaysia`, `indonesia`, `turkey`, `russia`, `jordan`, `portugal`, `tunisia`, `algeria`, `morocco`, `moonsighting`, `tehran`, `jafari`, `custom` | `mwl` | Méthode de calcul |
| `methodConfirmed` | `true`, `false` | `false` | Si vous avez choisi la méthode ; tant que c'est `false`, le panneau suggère celle du pays de votre fuseau horaire. Un fichier qui nomme une méthode sans cette clé, comme celui de la v0.1, compte comme choisi, de même que toute méthode autre que `mwl` |
| `custom` | `{ "fajrAngle", "ishaAngle", "ishaInterval" }` | 12°, 12°, 0 | Angles utilisés quand `method` vaut `custom` ; `ishaInterval` (minutes après le Maghrib) remplace l'angle de l'Icha s'il est supérieur à 0 |
| `asr` | `shafi`, `hanafi` | `shafi` | Calcul de l'Asr |
| `highLatitudeRule` | `middleOfTheNight`, `seventhOfTheNight`, `twilightAngle` | `middleOfTheNight` | Borne de sécurité quand l'aube ne « commence » jamais (été, hautes latitudes) ; `moonsighting` a ses propres bornes saisonnières à la place |
| `shafaq` | `general`, `ahmer`, `abyad` | `general` | Avec `moonsighting`, le crépuscule qui finit à l'Icha : général, rouge (chaféites, malékites, hanbalites) ou blanc (hanafites) |
| `offsets` | minutes par prière, de -60 à 60 | 0 | Décalage manuel, par exemple `"isha": 5` |
| `display` | `both`, `time`, `countdown` | `both` | `Asr 15:42 · 1h12`, `Asr 15:42` ou `Asr dans 1h12` |
| `prayerNames` | `local`, `arabic`, `transliteration` | `local` | Noms des prières dans les mots de votre langue, en écriture arabe, ou en Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha, Jumu'a quelle que soit la langue |
| `timeFormat` | `auto`, `24h`, `12h` | `auto` | `auto` suit votre région Omarchy (`14:37` en français, `2:37 PM` en anglais américain) ; les heures sur 12 heures prennent les indicateurs AM/PM de la région |
| `includeSunrise` | `true`, `false` | `true` | Afficher le Chourouq (fin du temps du Fajr) comme prochaine échéance |
| `nowMinutes` | 0 à 60 | 10 | Durée de l'affichage `Asr · maintenant` |
| `hijriAdjustment` | -2 à 2 | 0 | Jours ajoutés à la date Umm al-Qura, pour suivre l'observation de la lune de votre pays |
| `jumua` | `{ "fixed", "time" }` | `false`, `"13:30"` | Quand `fixed` vaut `true`, la Joumou'a du vendredi à `time` (`HH:MM` sur 24 heures) au lieu du Dhohr calculé |
| `notifications.enabled` | `true`, `false` | `true` | Activer les notifications |
| `notifications.reminderMinutes` | 0 à 120 | 0 | Rappel avant chaque prière (0 = pas de rappel) |
| `notifications.prayers` | `true`/`false` par prière | tout sauf `sunrise` | Prières notifiées |

### Quelle méthode choisir ?

Prenez celle de votre mosquée. La méthode que le panneau suggère au premier
lancement est celle habituellement suivie dans votre région, un bon point de
départ. En France, beaucoup de mosquées utilisent **Musulmans de France
(12°)**, d'autres la **Ligue islamique mondiale
(18° / 17°)** ou des réglages propres. Si vos horaires diffèrent de quelques
minutes de ceux de votre mosquée, corrigez-les avec les décalages du tableau
Prières de la vue des réglages (`offsets` dans le fichier).

## Commandes

```bash
omarchy-shell salat next                        # prochaine prière
omarchy-shell salat today                       # horaires du jour
omarchy-shell salat test                        # notification d'essai
omarchy-shell salat reload                      # relire les réglages
omarchy-shell io.github.medafkir.salat toggle     # ouvrir ou fermer le panneau
omarchy-shell io.github.medafkir.salat settings   # ouvrir les réglages du panneau
```

Les deux dernières commandes peuvent être associées à des raccourcis clavier.

Avec la souris : un clic gauche ouvre le panneau, un clic du milieu relit les
réglages.

## Tester sur une machine Omarchy

1. Valider le manifeste :
   `omarchy plugin validate ~/.config/omarchy/plugins/io.github.medafkir.salat`
2. Vérifier le QML :

   ```bash
   cd ~/.config/omarchy/plugins/io.github.medafkir.salat
   qmllint -I "$OMARCHY_PATH/shell" BarWidget.qml Panel.qml Service.qml Language.qml
   ```

3. Lire les journaux du shell :
   `qs log -p "$OMARCHY_PATH/shell" --tail 100 | grep -i salat`
4. Comparer `omarchy-shell salat today` avec le calendrier de votre mosquée.
5. Envoyer une notification d'essai : `omarchy-shell salat test`.
6. Cliquer sur le widget : le panneau s'ouvre ; Échap le ferme.
7. Changer la langue d'Omarchy (Setup > Region > Language ; Setup > Language
   avant les versions d'Omarchy 4 de fin novembre 2026) pour l'anglais, puis
   l'arabe : en quelques secondes la barre, l'infobulle et le panneau suivent,
   sans redémarrer le shell, et en arabe le panneau se lit de droite à gauche.
8. Passer la langue d'Omarchy en turc : la barre affiche par exemple
   `Öğle 13:05 · 1h12`. En anglais, les heures s'écrivent `1:05 PM`.
9. Dans la section Affichage de la vue des réglages, mettre les noms des
   prières en arabe, puis en translittération, et le format de l'heure sur
   12 heures, puis 24 heures : la barre, le panneau et
   `omarchy-shell salat today` suivent aussitôt. Faire afficher à la barre
   l'heure seule, puis le compte à rebours seul. Entre le Fajr et le
   Chourouq, désactiver le compte à rebours jusqu'au Chourouq : la barre
   compte jusqu'au Dhohr. Juste après le début d'une prière, mettre
   « Maintenant » dans la barre à 0 : la barre affiche aussitôt la prière
   suivante.
10. Lancer `omarchy-shell io.github.medafkir.salat settings` : le panneau
    s'ouvre sur ses réglages. Au clavier seul, changer la méthode, choisir
    Personnalisée et saisir des angles, calculer l'Icha en minutes, changer
    l'école de l'Asr et la règle des hautes latitudes, et décaler un horaire
    du tableau Prières avec `h`/`l`, puis avec − et + à la souris : l'heure
    de sa ligne bouge aussitôt, en couleur d'accent tant qu'elle est
    décalée, la barre, la vue du jour (Échap) et `omarchy-shell salat today`
    suivent en quelques secondes, et `~/.config/salat/config.json` contient
    le changement. Saisir `45` comme angle : la valeur est refusée avec une
    explication et le fichier n'est pas touché. Modifier le fichier à la main
    pendant que la vue est ouverte : la vue affiche la modification. Après
    avoir choisi Personnalisée dans la liste, puis l'avoir quittée, les
    touches déplacent toujours le curseur. Maintenir `l` sur un décalage : il
    monte jusqu'à 60 sans à-coups, et le fichier finit à 60. Tab passe au
    panneau voisin.
11. Dans la section Notifications, les désactiver avec l'interrupteur de
    l'en-tête de la section (à la souris, puis `j`/`k` jusqu'à lui et
    Entrée) : la section n'affiche plus que son en-tête et « Les
    notifications sont désactivées. » ; les réactiver : le reste revient.
    Parcourir les pastilles avec `h`/`l`, activer celle du Chourouq avec
    Entrée ou Espace, et choisir un rappel de quelques minutes de plus que le
    temps restant avant la prochaine prière : la ligne sous les rappels dit
    quand il arrive, et il arrive en quelques secondes. Mettre
    `notifications.reminderMinutes` à 20 à la main dans
    `~/.config/salat/config.json` : 20 s'affiche en pastille de plus.
    Désactiver la pastille de la prochaine prière, puis les notifications :
    elle n'envoie rien. Le fichier contient chaque changement ; y mettre
    `includeSunrise` à `false` à la main pendant que la vue est ouverte : son
    interrupteur se désactive. En français et en arabe, de même, la vue en
    miroir en arabe, `h`/`l` avec elle. `omarchy-shell salat test` envoie une
    notification dans la langue courante, qui dit que c'est un essai ; avec
    les noms des prières en arabe, elle nomme la prière en arabe.
12. Un vendredi matin, la barre, l'infobulle, l'en-tête et la liste du
    panneau et `omarchy-shell salat today` disent Joumou'a là où ils
    disaient Dhohr la veille, en arabe aussi, et dans chaque style de noms.
    Dans la section Joumou'a de la vue des réglages, activer l'heure fixe :
    son heure s'affiche, sur votre horloge ; taper `13:15` (ou `1:15 PM`),
    la faire avancer avec `h`/`l` : la barre et la liste du jour la prennent
    aussitôt, et la Joumou'a est annoncée à cette heure, pas à celle du
    Dhohr calculé. Taper `25:00` : c'est refusé avec une explication. La
    ligne du Dhohr dans le tableau Prières montre toujours le Dhohr tel que
    son décalage le déplace. Désactiver l'heure fixe : l'heure calculée
    revient, et l'heure reste dans le fichier pour la prochaine fois.
13. Le pied du panneau montre la date hégirienne sous la date grégorienne,
    le même jour que le calendrier Umm al-Qura d'Arabie saoudite, le mois
    dans votre langue : en français, puis en arabe, puis en turc. Dans la
    section Date hégirienne de la vue des réglages, choisir +1 puis -2 à la
    souris, puis avec `h`/`l` : la ligne sous les pastilles et le pied du
    panneau avancent ou reculent d'autant de jours aussitôt, et
    `hijriAdjustment` suit dans le fichier. Laisser le panneau ouvert
    pendant le passage de minuit : les deux dates changent en quelques
    secondes.
14. Dans un terminal, surveiller les requêtes de la recherche de ville :
    `while sleep 0.2; do pgrep -af 'geocoding-api.*count=10'; done`.
    Redémarrer le shell, attendre quelques secondes, ouvrir le panneau et sa
    vue des réglages : rien ne s'affiche. Dans la section Position, Météo
    choisi, la ligne sous les pastilles nomme la position météo d'Omarchy.
    Choisir Recherche et taper `P` : toujours rien, et une indication dit
    ce qui sera envoyé. Taper `Paris` : une requête s'affiche,
    « Recherche… », puis les lieux nommés Paris avec leur région et leur
    pays. Choisir Paris, Texas avec les flèches et Entrée : les horaires de
    la barre changent aussitôt, la ligne sous les pastilles dit « Position
    utilisée : Paris · 33,661 ; -95,556 », et `location` le contient dans
    le fichier. Couper le réseau (`nmcli networking off`) et chercher de
    nouveau : la vue dit que la recherche est injoignable, et rien d'autre
    ne change ; rétablir le réseau. Choisir Coordonnées, saisir une latitude
    et une longitude : les horaires suivent ; taper `91` : c'est refusé
    avec une explication. Choisir Météo : la position météo d'Omarchy sert de
    nouveau. En anglais et en arabe, les lieux sont nommés dans cette
    langue, la vue en miroir en arabe.
15. Mettre `~/.config/salat/config.json` de côté (le déplacer dans `/tmp`)
    et lancer `omarchy-shell salat reload` : le fichier revient avec
    `"method": "mwl"` et `"methodConfirmed": false`. Avec le fuseau
    Europe/Paris, la vue du jour suggère Musulmans de France dans toutes les
    langues, dit que les horaires suivent la Ligue islamique mondiale en
    attendant, et le pied du panneau montre la Ligue islamique mondiale.
    Passer le fuseau à Europe/Istanbul depuis le menu d'Omarchy (ou
    `sudo timedatectl set-timezone Europe/Istanbul`), fermer et rouvrir le
    panneau : il suggère Diyanet ; à Europe/Berlin : la Ligue islamique
    mondiale, aucune méthode n'étant connue pour la région. Parcourir les
    deux boutons avec `h`/`l` et appuyer sur Entrée sur En choisir une
    autre : la vue des réglages s'ouvre, le curseur sur la méthode. Échap,
    puis cliquer sur Confirmer : la suggestion disparaît, le pied du panneau
    et la barre suivent la méthode, et le fichier la contient avec
    `"methodConfirmed": true` ; redémarrer le shell, changer encore de
    fuseau : elle ne revient pas. Recommencer en anglais et en arabe, les
    boutons en miroir, puis en choisissant la Ligue islamique mondiale dans
    la liste des méthodes : cela compte aussi comme un choix. Remettre votre
    fuseau et votre propre fichier : un fichier de la v0.1, ou un fichier
    avec une méthode et sans `methodConfirmed`, ne montre aucune suggestion.

## Traductions

Chaque texte vient d'un catalogue dans `i18n/`, un fichier JSON plat par code
de langue d'Omarchy (`en.json`, `fr.json`, `ar.json` ; les codes sont ceux de
`$OMARCHY_PATH/default/i18n/locales.json`). L'anglais est la source et le
repli : une clé absente d'un catalogue s'affiche en anglais. Deux textes ne
viennent pas des catalogues : les noms translittérés des prières
(`prayerNames` à `transliteration`), les mêmes dans toutes les langues, et
les indicateurs AM/PM, qui sont ceux de votre région Omarchy.

Pour ajouter une langue, copiez `i18n/en.json` en `i18n/<code>.json` et
traduisez les valeurs. Gardez les emplacements (`%1`, `%2` …) et placez-les là
où votre langue en a besoin. Une entrée qui compte quelque chose a une forme
par catégorie de pluriel CLDR de votre langue (`one`, `few`, `many`, `other`
…). Vous pouvez omettre des clés ; `npm test` signale toute clé que l'anglais
n'a pas et tout emplacement différent.

Les noms des prières (les clés `prayer.*`, longues et courtes, Jumu'a
compris) et ceux des mois hégiriens (`hijri.month.1` à `hijri.month.12`)
sont la seule partie que chaque catalogue contient : un catalogue peut ne
contenir qu'eux, comme ceux du turc, de l'indonésien, du malais, de
l'ourdou, du persan, du bengali, de l'ouzbek, du swahili, du russe et de
l'allemand, et le reste de l'interface s'affiche alors en anglais.

## Développement

Le moteur (`lib/PrayerTimes.js`), le calendrier hégirien (`lib/Hijri.js`)
et le modèle (`lib/Model.js`) sont du JavaScript pur, testé sous node 18 ou
plus récent :

```bash
npm install   # installe adhan-js, la référence des tests
npm test
```

Les tests tournent à chaque push et à chaque pull request (GitHub Actions). Ils
passent par Model, la seule interface qu'utilise le shell, sauf pour
l'astronomie du ciel du panneau, que le test du moteur vérifie lui-même : la
hauteur du soleil par rapport à
[JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) au dixième de degré près, et
la phase de la lune par rapport aux nouvelles et pleines lunes de l'U.S. Naval
Observatory à une demi-journée près. Pour chaque méthode,
la journée de prières que renvoie Model est comparée à
[adhan-js](https://github.com/batoulapps/adhan-js) pour 12 villes, une date sur
trois de 2026 : au plus une minute d'écart, et plus de 96 % de résultats
identiques à la minute près. Les méthodes qu'adhan-js ne définit pas sont
comparées de la même façon aux horaires
d'[Aladhan](https://aladhan.com/prayer-times-api), enregistrés une fois et
conservés dans `test/fixtures/aladhan` pour que les tests ne fassent aucune
requête réseau : plus de 92 % identiques à la minute près, autant qu'adhan-js
lui-même face à Aladhan. Seule exception : les nuits d'été où le soleil
descend à peine sous l'angle du Fajr ou de l'Icha, ou pas jusque-là (par
exemple Lille à 17°, Oslo à 18°). L'horaire y devient très sensible et les
bibliothèques divergent ; ces cas sont mesurés et bornés dans le test. L'Asr
d'Aladhan dépend de l'heure à laquelle son serveur répond : l'Asr n'est donc
vérifié que face à adhan-js. La date hégirienne est vérifiée sur les débuts du
Ramadan, les Aïds et les débuts d'année annoncés par l'Arabie saoudite de 1445 à
1448, et jour par jour sur les calendriers de node lui-même (ICU) : son
calendrier Umm al-Qura de 1420 à 1450 de l'hégire, où il concorde avec le
calendrier officiel, et son calendrier tabulaire sur le quart de siècle de
part et d'autre de la table.

```
manifest.json        déclaration du plugin (service + widget de barre)
Service.qml          notifications, une seule instance par session
BarWidget.qml        texte de la barre, un exemplaire par écran ; écrit les réglages changés dans le panneau
Panel.qml            panneau de la journée et vue des réglages ; lance la recherche de ville, seul accès réseau
Language.qml         la langue d'Omarchy, sous la forme qu'attendent les textes de Model
i18n/                catalogues de traduction, un par langue
lib/Model.js         réglages, position, journée, ciel, textes, commande et réponses de la recherche de ville,
                     décision des notifications
lib/PrayerTimes.js   calcul astronomique, interne à Model
lib/Hijri.js         calendrier hégirien (table Umm al-Qura, tabulaire en dehors), interne à Model
lib/TimeZones.js     le pays d'un fuseau horaire, pour la méthode suggérée, interne à Model
test/                tests node
```

## Limites connues

- Pas d'adhan audio pour l'instant.
- Pas d'import des horaires d'une mosquée : Mawaqit n'a pas d'API publique.
  Les décalages par prière permettent de s'en approcher.
- Si le soleil ne se lève ou ne se couche pas (régions polaires), aucun
  horaire n'est affiché.
- La Grande Mosquée de Paris ne publie pas ses angles de calcul : partez d'une
  méthode proche et ajustez avec `offsets`.
- La méthode suggérée suit le fuseau horaire de votre ordinateur, pas votre
  langue : Omarchy lie sa région à la langue (l'anglais américain pour tout
  anglophone), ce qui ne dit rien de l'endroit où vous vivez. Un fuseau
  réglé sur UTC, ou sur un pays sans méthode propre, suggère la Ligue
  islamique mondiale.

## Licence et crédits

Licence MIT. Position du soleil d'après les coordonnées solaires approchées de
l'U.S. Naval Observatory ; phase de la lune d'après les plus grands termes de
*Astronomical Algorithms* de Jean Meeus (chapitre 47). Les règles de calcul (méthodes, Asr, hautes
latitudes, arrondi) suivent [adhan-js](https://github.com/batoulapps/adhan-js)
(MIT), qui ne sert qu'aux tests et n'est pas embarqué dans le plugin ; les
méthodes qu'il ne définit pas suivent la liste publiée par
[Aladhan](https://aladhan.com/). Les
débuts de mois Umm al-Qura viennent de
[hijridate](https://github.com/dralshehri/hijridate) (MIT), qui les a vérifiés
sur les archives du journal Umm al-Qura et le calendrier de la Cité du roi
Abdulaziz pour la science et la technologie ; l'arithmétique du calendrier
tabulaire est celle de *Calendrical Calculations* de Reingold et Dershowitz.

L'architecture s'inspire de
[omarchy-salah-reminder](https://github.com/sifenfisaha/omarchy-salah-reminder)
(MIT) : un service unique pour les notifications, un widget qui relit lui-même
les réglages, une fenêtre de grâce après la mise en veille. L'intégration à la
barre (panneau, IPC, resynchronisation) suit le code de l'horloge intégrée
d'Omarchy.

D'autres plugins d'horaires de prière existent pour Omarchy, notamment
[omaprayers](https://github.com/salemsayed/omaprayers). Salat se distingue par
un calcul entièrement hors ligne, un accès réseau réservé à la recherche de
ville que vous tapez, et l'absence de toute dépendance.
