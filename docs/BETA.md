Deuxième bêta de Dualo pour **Mac** et **Linux** : accueil mieux aligné, passage d'un appareil à l'autre, réglages en onglets, envoi des fichiers du téléphone vers l'ordinateur et choix du dossier après un enregistrement d'écran. Elle est essayée par des robots, pas encore par beaucoup de vraies personnes. Quelque chose coince ? [Dis-le ici](https://github.com/lyrad9/dualo/issues), avec ton système et ce que tu faisais.

## Quel fichier prendre

| Ton ordinateur | Fichier |
| :-- | :-- |
| Mac avec puce Apple (M1 et suivants) | `Dualo_0.2.0-2-beta_mac-puce-apple.dmg` |
| Mac Intel | `Dualo_0.2.0-2-beta_mac-intel.dmg` |
| Ubuntu, Debian, Mint | `Dualo_0.2.0-2-beta_linux.deb` |
| Fedora, openSUSE | `Dualo_0.2.0-2-beta_linux.rpm` |
| Autre Linux | `Dualo_0.2.0-2-beta_linux.AppImage` |

Un fichier manque dans la liste ci-dessous ? Il est encore en construction et arrivera sur cette page.

## Première ouverture

- **Mac (macOS 13.5 et plus)** : l'app n'est pas signée par Apple, macOS la bloque donc la première fois. Ouvre-la, ferme le message, puis va dans Réglages Système › Confidentialité et sécurité et clique sur « Ouvrir quand même » en bas. Pour piloter le Mac, autorise aussi « Enregistrement de l'écran » et « Accessibilité », puis relance Dualo.
- **Linux** : `sudo apt install ./Dualo_0.2.0-2-beta_linux.deb` installe aussi ce qu'il faut pour l'écran de l'iPhone.

## Ce qui est là

| | Mac | Linux |
| :-- | :-- | :-- |
| Fichiers, presse-papiers, commandes, accès hors domicile | oui | oui |
| Pilotage depuis le téléphone | oui | session X11 seulement, pas Wayland |
| Écran de l'iPhone et de l'Android sur l'ordinateur | oui | oui |
| Téléphone comme webcam | non | oui |
| Notifications de l'ordinateur sur le téléphone | non | oui |
| Second écran | non | non |

Ce qui manque et pourquoi : [le guide](https://github.com/lyrad9/dualo/blob/main/docs/GUIDE.md#ce-qui-nest-pas-faisable-et-ce-qui-lempêche).

Cette bêta ne se met pas à jour toute seule : la prochaine version sera à télécharger ici.
