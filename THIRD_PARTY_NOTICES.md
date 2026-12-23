# Composants tiers

Dualo est distribué sous licence [GPL-3.0](LICENSE). Il s'appuie sur les projets suivants, chacun sous sa propre licence.

## Embarqués dans les installeurs

| Composant | Rôle dans Dualo | Licence | Source |
|---|---|---|---|
| Node.js | exécute l'agent | MIT | https://github.com/nodejs/node |
| UxPlay (et GStreamer) | récepteur AirPlay (écran de l'iPhone sur le PC), lancé comme programme séparé | GPL-3.0 (GStreamer : LGPL-2.1) | https://github.com/FDH2/UxPlay |
| scrcpy (serveur) et adb | écran d'un téléphone Android sur le PC, lancés comme programmes séparés | Apache-2.0 | https://github.com/Genymobile/scrcpy |
| cloudflared | tunnel pour l'accès hors du domicile | Apache-2.0 | https://github.com/cloudflare/cloudflared |
| Virtual Display Driver | écran virtuel | MIT | https://github.com/VirtualDrivers/Virtual-Display-Driver |
| VCamSample (adapté) | webcam virtuelle « Dualo » (`apps/agent/tray/webcam`) | MIT | https://github.com/smourier/VCamSample |
| FFmpeg (avec x264) | vidéos, aperçus, écran en direct, lancé comme programme séparé | GPL (v3 sur Windows et Linux, v2 ou ultérieure sur macOS) | Windows et Linux : https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1 ; macOS : compilé par `apps/desktop/scripts/ffmpeg-macos.sh` |

UxPlay, scrcpy, l'écran virtuel et la webcam ne sont que dans l'installeur Windows.

## Bibliothèques

Les dépendances npm (agent, interface, app mobile) et Rust (app de bureau, `apps/helper`) sont listées dans les fichiers `package.json`, `package-lock.json` et `Cargo.toml` de chaque application, avec leurs licences respectives.
