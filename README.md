<div align="center">

<img src="docs/readme/logo.svg" alt="" width="96" height="96" />

# Dualo

**Tous tes appareils enfin connectés.**

Partage de fichiers, accès à distance, webcam, télécommande : Dualo relie tes appareils.<br />
Sans compte, sans serveur : tout passe par ton Wi-Fi.

[![Licence GPL-3.0](https://img.shields.io/badge/licence-GPL--3.0-2e5bff?style=flat-square)](LICENSE)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0b1020?style=flat-square&logo=windows&logoColor=white)](https://github.com/lyrad9/dualo/releases/latest)
![macOS](https://img.shields.io/badge/macOS-b%C3%AAta-0b1020?style=flat-square&logo=apple&logoColor=white)
![Linux](https://img.shields.io/badge/Linux-b%C3%AAta-0b1020?style=flat-square&logo=linux&logoColor=white)

[Site](https://dualo.lyrad.dev) · [Télécharger](https://dualo.lyrad.dev/telecharger) · [Guide complet](docs/GUIDE.md) · [Signaler un problème](https://github.com/lyrad9/dualo/issues)

<br />

<img src="docs/readme/hero.png" alt="Dualo ouvert sur un MacBook, et l'app mobile Dualo sur un iPhone" width="900" />

</div>

<br />

## Sommaire

- [Pourquoi Dualo](#pourquoi-dualo)
- [Ce que fait Dualo](#ce-que-fait-dualo)
- [Télécharger](#télécharger)
- [Comment ça marche](#comment-ça-marche)
- [Ta vie privée](#ta-vie-privée)
- [Compiler depuis les sources](#compiler-depuis-les-sources)
- [Structure du dépôt](#structure-du-dépôt)
- [Contribuer](#contribuer)
- [Licence](#licence)

## Pourquoi Dualo

Ton téléphone est toujours dans ta main, ton PC est souvent à l'autre bout de la pièce. Dualo les relie sur ton réseau local : tu vois l'écran du PC en direct, tu le pilotes du bout du doigt, tu échanges des fichiers dans les deux sens, et ta caméra de téléphone devient sa webcam.

Pas de compte à créer, pas de serveur au milieu, pas d'abonnement. Les deux appareils se parlent directement.

## Ce que fait Dualo

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/readme/pilot.png" alt="Pilotage du PC depuis le téléphone" />
      <h3>Pilotage</h3>
      L'écran du PC s'affiche en direct sur le téléphone, en H.264 à 30 images par seconde. Ton doigt devient la souris, ton clavier tape sur le PC, et un pointeur laser t'accompagne pendant tes présentations.
    </td>
    <td width="50%" valign="top">
      <img src="docs/readme/files.png" alt="Parcourir les dossiers du PC depuis le téléphone" />
      <h3>Fichiers</h3>
      Parcours les dossiers que tu as choisi de partager, lis les vidéos (MKV et AVI convertis à la volée), ouvre les photos, envoie et récupère dans les deux sens. Rien n'est écrasé, et ce que tu supprimes part à la corbeille du PC.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/readme/webcam.png" alt="La caméra du téléphone utilisée comme webcam en visio" />
      <h3>Webcam</h3>
      Sur Windows 11, la caméra du téléphone devient une vraie caméra, visible par Meet, Teams, Zoom et toutes les autres apps. Avant ou arrière, tu changes pendant l'appel.
    </td>
    <td width="50%" valign="top">
      <h3>Et aussi</h3>
      <ul>
        <li><b>Contrôle à distance</b> : verrouiller, veille, redémarrer, éteindre, en un toucher.</li>
        <li><b>Télécommande</b> : musique, vidéos et volume du PC.</li>
        <li><b>L'écran ailleurs</b> : recopie sur une TV, une tablette, un autre PC, ou second écran (Windows).</li>
        <li><b>Presse-papiers partagé</b>, texte comme images.</li>
        <li><b>Ouvrir un lien</b> du téléphone sur le PC, <b>dicter</b> au clavier du PC.</li>
        <li><b>Batterie</b> du téléphone affichée sur le PC, <b>faire sonner</b> l'un ou l'autre.</li>
        <li><b>Hors de chez toi</b> : un tunnel chiffré, seulement si tu l'ouvres.</li>
      </ul>
    </td>
  </tr>
</table>

## Télécharger

| Appareil | Comment | État |
| :-- | :-- | :-- |
| **Windows** 10 et 11 (64 bits) | [Dernière version](https://github.com/lyrad9/dualo/releases/latest) | Disponible |
| **iPhone et Android** | Dans le navigateur, sans app : ouvre l'adresse du PC et tape le code | Disponible |
| **macOS** 13.5 et plus (puce Apple ou Intel) | [Page des versions](https://github.com/lyrad9/dualo/releases) | Bêta |
| **Linux** (deb, rpm, AppImage) | [Page des versions](https://github.com/lyrad9/dualo/releases) | Bêta |
| **App Android** | Google Play | Bientôt |
| **Version web** (fichiers seulement) | Sans rien installer | [dualo.lyrad.dev/web](https://dualo.lyrad.dev/web) |

> [!NOTE]
> macOS et Linux sont en bêta. Le second écran n'y existe pas encore, ni la webcam et les notifications de l'ordinateur sur macOS ([pourquoi](docs/GUIDE.md#ce-qui-nest-pas-faisable-et-ce-qui-lempêche)). Sous Linux, le pilotage demande une session X11 (pas Wayland). Sur Mac, il faut autoriser Dualo dans Réglages Système › Confidentialité et sécurité.

La webcam demande Windows 11. Les vidéos, les aperçus et le pilotage utilisent [ffmpeg](https://ffmpeg.org), livré avec l'app. Sous Windows, au premier lancement, Dualo te montre ses composants et à quoi ils servent : ceux que ton PC a déjà sont détectés, et tu décoches ceux dont tu n'as pas besoin.

## Comment ça marche

```mermaid
flowchart LR
    P["Téléphone<br/>app Dualo ou Safari"] -- "Wi-Fi local<br/>HTTP + WebSocket" --> A["Agent Dualo<br/>sur le PC"]
    A -- "écran en H.264" --> P
    A --- F[("Dossiers partagés")]
    A --- W["Souris, clavier,<br/>caméra virtuelle (Windows)"]
```

1. **L'agent** tourne sur le PC, lancé par l'app (Tauri). Il sert l'interface et fait le travail : lire les dossiers, encoder l'écran, simuler la souris et le clavier, exposer la caméra virtuelle. Le travail propre à chaque système est fait par des scripts PowerShell sous Windows, et par un petit programme Rust (`apps/helper`) sous macOS et Linux.
2. **Le téléphone** s'y connecte sur le Wi-Fi, avec l'app Dualo ou simplement dans le navigateur.
3. **L'appairage** se fait une seule fois : un QR code ou un code à 6 chiffres, valable 10 minutes, puis ton accord sur le PC. Chaque appareil reçoit sa propre clé, que tu peux retirer à tout moment.

## Ta vie privée

- **Tout reste chez toi.** Les fichiers, l'écran, la souris et la webcam passent directement entre tes deux appareils, sur ton réseau.
- **Pas de compte, pas de serveur, pas de mesure d'audience.**
- **Internet n'entre en jeu que si tu le demandes** : l'accès hors de chez toi passe par un tunnel chiffré que tu ouvres et refermes dans les réglages. Les pages réservées au PC (réglages, appareils, appairage) restent fermées par ce tunnel.

## Compiler depuis les sources

Il te faut [Node.js](https://nodejs.org) 24 ou plus récent. Pour l'app de bureau, ajoute [Rust](https://www.rust-lang.org/tools/install), et les [outils demandés par Tauri](https://tauri.app/start/prerequisites/) sur ton système.

```powershell
git clone https://github.com/lyrad9/dualo.git
cd dualo
npm install
```

| Commande | Ce qu'elle fait |
| :-- | :-- |
| `npm start` | Lance l'agent : interface sur `http://localhost:4747` |
| `npm run dev:interface` | Interface web en développement |
| `npm run build` | Compile l'interface web |
| `npm run desktop:build` | Construit l'app et son installeur pour le système où tu es (après `npm install` dans `apps/desktop`) |
| `npm run mobile:start` | Lance l'app mobile (Expo) |
| `npm run typecheck` | Vérifie les types de l'agent et de l'interface |

Le site vitrine se lance à part, dans `apps/landing` : `npm install` puis `npm run dev`.

Le [guide complet](docs/GUIDE.md) détaille l'installation, l'appairage, chaque fonction et les réglages.

## Structure du dépôt

```
apps/
├── agent/       le cœur, qui tourne sur le PC (Node.js)
├── interface/   l'interface web, servie par l'agent (Vite + React)
├── desktop/     l'app Windows, macOS et Linux qui embarque l'agent (Tauri)
├── helper/      souris, clavier, presse-papiers sous macOS et Linux (Rust)
├── mobile/      l'app du téléphone (Expo)
└── landing/     le site dualo.lyrad.dev (Next.js)
docs/            guide d'utilisation et notes
```

## Contribuer

Les contributions sont les bienvenues.

- **Un bug, une idée** : ouvre une [issue](https://github.com/lyrad9/dualo/issues), avec ton système, sa version, ton téléphone, et ce que tu as fait juste avant.
- **Du code** : crée une branche, garde les changements ciblés, lance `npm run typecheck`, puis ouvre une pull request qui explique le pourquoi.

## Licence

Dualo est un logiciel libre, distribué sous licence [GPL-3.0](LICENSE). Les composants tiers sont listés dans [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<div align="center">
<br />
<sub>Un projet <a href="https://lyrad.dev">lyrad.dev</a></sub>
</div>
