# Composants tiers

Dualo est distribué sous licence [GPL-3.0](LICENSE). Il s'appuie sur les projets suivants, chacun sous sa propre licence.

## Embarqués dans l'installeur Windows

| Composant | Rôle dans Dualo | Licence | Source |
|---|---|---|---|
| Node.js | exécute l'agent | MIT | https://github.com/nodejs/node |
| UxPlay (et GStreamer) | récepteur AirPlay (écran de l'iPhone sur le PC), lancé comme programme séparé | GPL-3.0 (GStreamer : LGPL-2.1) | https://github.com/FDH2/UxPlay |
| cloudflared | tunnel pour l'accès hors du domicile | Apache-2.0 | https://github.com/cloudflare/cloudflared |
| Virtual Display Driver | écran virtuel | MIT | https://github.com/VirtualDrivers/Virtual-Display-Driver |
| VCamSample (adapté) | webcam virtuelle « Dualo » (`apps/agent/tray/webcam`) | MIT | https://github.com/smourier/VCamSample |

FFmpeg n'est pas embarqué : Dualo utilise celui qui est installé sur le PC.

## Bibliothèques

Les dépendances npm (agent, interface, app mobile) et Rust (app Windows) sont listées dans les fichiers `package.json`, `package-lock.json` et `Cargo.toml` de chaque application, avec leurs licences respectives.
