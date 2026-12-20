# Dualo

Ton iPhone et ton PC, reliés : depuis l'iPhone, tu parcours les dossiers du PC, tu lis ses vidéos et ses photos, tu envoies et récupères des fichiers. Tout reste sur ton Wi-Fi, rien ne passe par Internet.

- **Étape 1** : l'agent PC et son interface web (l'iPhone parcourt le PC).
- **Étape 2** : l'app iPhone (dans Expo Go) : le PC voit la galerie et les fichiers de l'iPhone, et peut lui envoyer des fichiers.
- **Étape 3** : renommer, supprimer, créer des dossiers des deux côtés (menu « ⋯ » et sélection multiple).
- **Étape 4** : piloter le PC depuis l'iPhone (écran en direct, souris, clavier).
- **Étape 5** : l'app Windows (Tauri) : une vraie fenêtre, un installeur, Node embarqué.

## App Windows (recommandé)

Installe `desktop/src-tauri/target/release/bundle/nsis/Dualo_0.1.0_x64-setup.exe` (installation pour ton compte, sans droits admin). Ensuite, Dualo se lance depuis le menu Démarrer : une fenêtre s'ouvre sur l'interface, et l'icône Dualo reste près de l'horloge quand tu fermes la fenêtre (clic droit › Quitter pour l'arrêter vraiment).

- L'app embarque Node.js et l'agent : rien d'autre à installer, sauf ffmpeg (vidéos, aperçus, pilotage).
- Au démarrage de Windows, c'est l'app qui se relance, discrètement près de l'horloge.
- Quand un iPhone pilote le PC, une notification Windows le signale.
- Le serveur de l'app iPhone (Expo Go) est lancé depuis le dossier `mobile/` du projet : garde le projet à sa place.

Recompiler l'app (Rust et les Build Tools C++ de Microsoft doivent être installés) :

```powershell
cd desktop; npm run build
```

## Lancer Dualo sans l'app

Double-clique sur **`Dualo.vbs`**. Dualo démarre sans fenêtre : une icône apparaît près de l'horloge, et l'interface s'ouvre dans ton navigateur (`http://localhost:4747`).

- **Clic gauche sur l'icône** : ouvrir Dualo.
- **Clic droit** : Connecter un iPhone, Réglages, Quitter.
- Dualo se relance tout seul au démarrage de Windows (désactivable dans les Réglages).

Si tu as modifié l'interface (`web/`), reconstruis-la d'abord :

```powershell
npm run build
```

## Connecter l'iPhone

1. iPhone et PC sur le même Wi-Fi.
2. Installe **Expo Go** depuis l'App Store (gratuit).
3. Sur le PC : icône Dualo → **Connecter un iPhone**, onglet « App Dualo ».
4. Scanne le QR code avec l'appareil photo de l'iPhone et touche le lien : Dualo s'ouvre dans Expo Go, déjà relié au PC.
5. Accepte l'accès au réseau local, puis, dans l'onglet **Partager**, l'accès aux photos.

Sans app : onglet « Safari, sans app » sur la même page. Safari s'ouvre sur tes dossiers (Partager → « Sur l'écran d'accueil » pour l'avoir comme une app). Le PC ne voit alors pas la galerie.

L'agent lance tout seul le serveur de l'app (Expo / Metro, port 8081). Journal : `%LOCALAPPDATA%\Dualo\cache\metro.log`. Le premier chargement de l'app sur l'iPhone prend une trentaine de secondes.

Chaque appareil s'appaire **une seule fois** et le PC doit **confirmer** : une fenêtre « Nouvel appareil » s'ouvre dans Dualo (et une bulle près de l'horloge), il suffit de cliquer sur **Autoriser**. Le QR code contient un code à 6 chiffres, valable 10 minutes. On peut aussi le taper à la main : dans Safari sur l'adresse du PC, ou dans l'app, « Saisir le code à la main ».

**Appareils** (barre latérale, sur le PC) : la liste des appareils appairés, s'ils sont connectés ou quand ils ont été vus, leur adresse. On peut **renommer** chacun ou le **déconnecter** seul, sans toucher aux autres. Plusieurs iPhone peuvent être ouverts en même temps : la section iPhone de la barre latérale permet de choisir lequel on parcourt. « Déconnecter tous les appareils » (page d'appairage) les retire tous.

## Ce que l'iPhone peut faire

- Parcourir les **dossiers partagés** (et seulement eux : Vidéos, Documents, Téléchargements par défaut, à modifier dans les Réglages).
- Lire les vidéos : MP4 et MOV directement, les autres formats (MKV, AVI…) convertis à la volée par **ffmpeg**.
- Voir les photos, écouter la musique, télécharger n'importe quel fichier.
- **Envoyer** des fichiers vers le PC (jamais d'écrasement : `photo (1).jpg`), créer des dossiers.

## L'app iPhone

- **Mon PC** : l'interface du PC, intégrée à l'app. Les fichiers téléchargés vont dans Fichiers › Dualo › Téléchargés.
- **Partager** : tant que cet onglet est ouvert et connecté, l'écran reste allumé et le PC voit :
  - **la galerie** (photos et vidéos), lue à la demande, rien n'est copié ;
  - **les fichiers de l'app** (Fichiers › Dualo), dont « Reçus du PC » où arrive ce que le PC envoie.
- iOS met l'app en pause quand elle quitte l'écran : le PC ne voit l'iPhone que pendant que Dualo est ouvert.

Côté PC : section **iPhone** dans la barre latérale (Galerie, Fichiers de l'app, bouton « Envoyer vers l'iPhone »). La galerie se filtre (Tout, Photos, Vidéos, Captures) et se trie (plus récent ou plus ancien d'abord) ; les fichiers de l'app se filtrent par type et se trient par nom, date ou taille, comme les dossiers du PC.

**Ce que le PC envoie à l'iPhone** : les photos et vidéos (JPEG, PNG, HEIC, GIF, MP4, MOV…) arrivent dans l'app **Photos**, album « Dualo » ; les autres fichiers dans Fichiers › Dualo › Reçus du PC. Réglable dans l'onglet Partager de l'app (« Ranger dans Photos ce que le PC envoie »). Les photos HEIC sont converties en JPEG par l'iPhone pour l'affichage ; « Télécharger » donne l'original. Les vidéos se lisent directement, ou après copie et conversion si le navigateur ne sait pas lire le HEVC.

## Renommer, supprimer, créer

- Menu **⋯** sur chaque élément (Renommer, Télécharger, Supprimer) et **sélection multiple** (rond en haut à gauche des cartes) pour télécharger ou supprimer plusieurs éléments.
- **Sur le PC**, supprimer envoie à la **Corbeille de Windows** : tout se récupère.
- **Galerie de l'iPhone** : iOS demande de confirmer sur l'iPhone, et les photos restent 30 jours dans « Supprimés récemment ».
- **Fichiers de l'app iPhone** : suppression définitive (les fichiers d'app n'ont pas de corbeille), le dialogue le dit.
- Renommer ne remplace jamais un élément existant.

## Piloter le PC depuis l'iPhone

Dans Dualo sur l'iPhone : **Piloter le PC** (accueil ou barre latérale). En paysage, l'écran du PC prend tout le téléphone (touche le haut de l'écran pour faire revenir les barres).

- **Un doigt** : bouger la souris. Lent = précis, rapide = traverse l'écran (accélération). Le curseur est dessiné sur l'iPhone : il suit le doigt sans attendre l'image.
- **Toucher** : clic. **Toucher puis glisser** : sélectionner ou déplacer. **Appui long** ou **toucher à deux doigts** : clic droit.
- **Pincer** : zoomer (jusqu'à ×6). **Deux doigts** : défiler, ou se déplacer dans l'image zoomée. Le bouton « ×2,3 » revient à 100 %.
- **Barre de défilement** à droite de l'écran : molette.
- **Mode toucher direct** (bouton « Pavé / Toucher ») : on touche là où on veut cliquer.
- **Clavier** : bouton clavier, tout ce que tu tapes arrive sur le PC (accents, emoji, Retour arrière, Entrée).
- **Barre de touches fixe** en bas, au-dessus du clavier : Ctrl, Alt, Maj et ⊞ sont « collants » (un toucher = pour la touche suivante, deux = verrouillé), plus Échap, Tab, Suppr, flèches, Début/Fin, Pg↑/Pg↓. Le bouton « F1… » affiche F1 à F12 et les raccourcis (Alt+Tab, Bureau, Verrouiller, Copier, Coller, Capture…).
- **Plusieurs écrans** : bouton « 1/2 » pour changer d'écran.
- **Qualité** : Économe, Équilibrée, Nette.

Fonctionnement : ffmpeg filme un écran (gdigrab) et l'encode en H.264 à 30 images/s, avec la puce Intel (Quick Sync) quand elle est là. Sur l'iPhone (page http, où iOS interdit WebCodecs), la vidéo est décodée par un décodeur WebAssembly intégré à la page (tinyh264) et affichée en WebGL. Sur une page sécurisée (localhost), le décodeur matériel du navigateur (WebCodecs) est utilisé. En dernier recours, ce sont des images JPEG. Un téléphone qui prend du retard saute à l'image clé suivante plutôt que d'accumuler du décalage. Les gestes sont rejoués par `agent/tray/input.ps1` (API Windows SendInput), qui renvoie aussi la position et la forme du curseur 30 fois par seconde.

Sécurité : seul un appareil appairé peut piloter, jamais le PC lui-même. Une bulle de l'icône Dualo prévient sur le PC dès qu'un iPhone prend la main. Désactivable dans Réglages › Pilotage.

Limites : les fenêtres lancées en administrateur et les confirmations Windows (écran assombri) ignorent les clics à distance, l'écran de verrouillage aussi. Le PC doit être allumé et déverrouillé.

## Afficher l'écran du PC (TV, iPhone, tablette, autre PC)

- **Sur une TV connectée** : ouvre le navigateur de la TV, va à l'adresse du PC (Dualo › Connecter un appareil l'affiche, par exemple `http://192.168.1.117:4747`), tape le **code à 6 chiffres** avec la télécommande, puis autorise la TV sur le PC. La TV va directement sur l'écran du PC.
- **Sur l'iPhone** (app ou Safari) : accueil › **Afficher l'écran du PC**.
- **Recopie** : l'écran du PC tel quel (choix de l'écran s'il y en a plusieurs).
- **Second écran** : un écran de plus pour Windows, à droite de l'écran du PC, où l'on glisse des fenêtres. Quand tu le choisis, Dualo étend le bureau sur l'écran virtuel, à la forme de l'appareil (1920×1080 pour une TV, format allongé pour un iPhone) ; quand plus personne ne l'utilise, Dualo remet « écran du PC uniquement » (sauf si le PC avait déjà un vrai deuxième écran).
- **Écran virtuel** : pilote [Virtual Display Driver](https://github.com/VirtualDrivers/Virtual-Display-Driver) (MIT, signé SignPath), installé une fois en administrateur avec `agent/tray/install-vdd.ps1` (fichiers dans `%LOCALAPPDATA%\Dualo\vdd`, réglages du pilote dans `C:\VirtualDisplayDriver\vdd_settings.xml`). `agent/tray/repair-vdd.ps1` répare une installation incomplète. Pour l'enlever : Gestionnaire de périphériques › Cartes graphiques › Virtual Display Driver › Désinstaller.
- Affichage seul : une TV ou un iPhone en mode écran ne peut ni cliquer ni taper sur le PC. Le PC est prévenu (« … affiche l'écran du PC »).
- Les commandes (mode, écran, qualité, plein écran) s'affichent au moindre appui, y compris avec les flèches de la télécommande, et disparaissent seules.

## Webcam : la caméra du téléphone pour le PC

- **Téléphone** : app Dualo › Partager › **Utiliser comme webcam** (ou la tuile Webcam de l'accueil). La page s'ouvre dans le navigateur (Chrome sur Android, Safari sur iPhone), déjà connectée, par l'adresse https de l'accès hors domicile : les navigateurs ne donnent la caméra qu'aux pages https. Caméra avant ou arrière, « Envoyer au PC » : images JPEG (20 i/s) par `/ws/camera?role=send`.
- **PC** : Dualo › **Caméra** affiche l'image en direct (`/ws/camera?role=view`, `agent/src/camera.ts`).
- **Webcam « Dualo » pour Meet, Teams, Zoom** : caméra virtuelle Windows 11 (`MFCreateVirtualCamera`), adaptée de [VCamSample](https://github.com/smourier/VCamSample) (MIT, licence dans `agent/tray/webcam/LICENSE-VCamSample.txt`). Code source modifié dans `webcam/VCamSample` (identifiant `{2374cf84-999f-4c2c-ba3f-b0e5ce90c7c4}`, 1280×720, image demandée à Dualo sur `http://127.0.0.1:4747/api/camera/frame`, écran « en attente du téléphone » sinon).
  - `DualoWebcam.dll` (la source vidéo) est chargée par le service caméra de Windows : elle est copiée dans `C:\ProgramData\Dualo\webcam` sous un nom par version (`DualoWebcam-<hash>.dll`) et inscrite dans HKLM, avec une seule confirmation Windows (bouton « Installer la webcam » de la page Caméra, `agent/src/webcam.ts`).
  - `dualo-webcam.exe` fait apparaître la caméra tant qu'il tourne ; Dualo le lance au démarrage.
  - Compiler : `cmd /c "<BuildTools>\VC\Auxiliary\Buildcvars64.bat && msbuild webcam\VCamSample\VCamSample.sln /p:Configuration=Release /p:Platform=x64 /p:PlatformToolset=v143"`, puis copier `VCamSampleSource.dll` → `agent/tray/webcam/DualoWebcam.dll` et `VCamSample.exe` → `agent/tray/webcam/dualo-webcam.exe`.
  - Limite connue (de l'exemple d'origine) : dans Teams, l'image peut ne s'afficher qu'en aperçu. Meet et Zoom passent par le même chemin que les navigateurs.

## Commandes, sonnerie, lien, dictée, laser, batterie

- **Commandes** (`#/actions`, `agent/src/quickactions.ts`) : verrouiller, veille, redémarrer, éteindre, fermer la session, faire sonner le PC ; commandes perso (ouvrir un site/app, PowerShell) ajoutées depuis le PC seulement.
- **Ouvrir un lien sur le PC** (`/api/openurl`, http/https seulement) et **Dicter sur le PC** (`/api/type`, respecte « Piloter ce PC ») : `agent/src/pcinput.ts`, page Commandes ; raccourci iOS « Ouvrir sur le PC » dans la feuille de partage.
- **Verrouiller quand je pars** : verrouillage dynamique de Windows (`EnableGoodbye`), Réglages du PC.
- **Faire sonner** le PC (alarme 20 s au volume max, puis volume d'avant) ou le téléphone (`agent/src/ring.ts`).
- **Pointeur laser** : `agent/tray/laser.exe` (C#, point rouge au-dessus de tout, clics traversants) piloté par `/ws/laser` depuis la Télécommande › Présentation.
- **Batterie du téléphone** affichée sur le PC, alerte sous 15 % (`expo-battery`).

## Accès hors domicile

- Réglages (sur le PC) › **Accès hors domicile** : Dualo ouvre un tunnel chiffré Cloudflare (`cloudflared`, gratuit, sans compte, livré avec l'app) et obtient une adresse `https://….trycloudflare.com`.
- Le tunnel arrive par un port local à part (4749). Tout ce qui passe par là est traité comme venant d'Internet : clé d'appareil obligatoire, pages réservées au PC (réglages, appareils, appairage, pare-feu…) fermées (`agent/src/auth.ts` `viaTunnel`, `agent/src/tunnel.ts`). Vérifié : 401 sans clé, 403 sur les pages du PC même avec une clé.
- L'adresse change à chaque ouverture du tunnel : les téléphones connectés la reçoivent tout de suite (message `tunnel`) et la gardent. L'app iPhone essaie d'abord le Wi-Fi de la maison, puis l'adresse Internet, et revient au Wi-Fi dès que possible.
- Limite actuelle : l'app iPhone tourne dans Expo Go, qui charge son code depuis le PC (Metro) sur le Wi-Fi ; hors de chez toi, elle doit déjà être ouverte. Avec notre propre app (compte Apple), elle marchera partout.

## Notifications de l'iPhone sur le PC (Bluetooth)

- `agent/tray/ancs.exe` (source `agent/tray/ancs/ancs.cs`, compilé par `ancs/build.ps1` avec le compilateur C# de Windows et le SDK Windows) lit le service de notifications d'Apple (ANCS) comme une montre connectée. L'iPhone doit être appairé au PC dans Paramètres › Bluetooth, avec « Partager les notifications système » activé.
- `agent/src/ancs.ts` le lance, transforme chaque notification en notification Dualo (bulle Windows + onglet Notifications) et retient les apps vues ; Réglages › Notifications de l'iPhone permet de couper chaque app.

## Voir l'écran de l'iPhone sur le PC (AirPlay)

- **Récepteur** : [UxPlay](https://github.com/FDH2/UxPlay) officiel (GPL-3.0), programme séparé livré avec l'app dans `uxplay\` (avec la partie de GStreamer qu'il utilise). Dualo le lance au démarrage, sans fenêtre, le relance s'il s'arrête, et récupère la vidéo en RTP sur `127.0.0.1:5600` (`-vrtp`). Réglages : `-vsync no -al 0.1` (moins de délai), `-db -24:12` (son plus fort), `-reset 0 -nohold` (pas de coupure automatique).
- **Sur l'iPhone** : Centre de contrôle › **Recopie de l'écran** › **Dualo**.
- **Sur le PC** : Dualo › **Écran de l'iPhone** (`http://localhost:4747/#/iphone`), dans une coque d'iPhone dessinée selon le modèle (encoche, Dynamic Island ou bouton d'accueil). C'est cette page que Claude peut ouvrir pour étudier une app iPhone.
- **Capture** (PNG dans Téléchargements) et **Enregistrer** (MP4 dans `Vidéos\Dualo`). Vision seulement : Windows ne peut pas piloter un iPhone.
- **Pare-feu** : l'accueil de Dualo sur le PC affiche un encart « Autorise Dualo sur le réseau » tant que les règles manquent (Node de Dualo et UxPlay, réseaux privés et publics) ; un bouton les ajoute avec une seule confirmation Windows (`agent/src/firewall.ts`).
- **Préparer le récepteur pour l'installeur** (une fois par mise à jour d'UxPlay) : installer [MSYS2](https://www.msys2.org), compiler UxPlay en UCRT64 (paquets `mingw-w64-ucrt-x86_64-{cmake,gcc,ninja,pkgconf,libplist,openssl,gstreamer,gst-plugins-base,gst-libav,gst-plugins-good,gst-plugins-bad}` et `git`, puis `cmake -G Ninja .. && ninja && cmake --install . --prefix /ucrt64`), puis `bash desktop/scripts/bundle-uxplay.sh` dans le terminal UCRT64 : il copie `uxplay.exe`, les extensions GStreamer utiles et leurs DLL dans `desktop/src-tauri/uxplay/` (environ 180 Mo, non versionné).

## Sauvegarde des photos sur le PC

- Sur l'iPhone : app Dualo › Partager › **Sauvegarder mes photos sur le PC**, puis choisir : les nouvelles seulement, les 30 derniers jours ou toute la galerie. Option « Inclure les vidéos ».
- Les photos sont copiées dans `Images\Dualo\<nom de l'iPhone>\<année-mois>\`, avec la date de prise de vue comme date du fichier. Rien n'est supprimé de l'iPhone.
- Ça tourne quand l'app est ouverte (iOS ne permet pas mieux sans compte Apple payant) : au lancement, puis chaque minute. Une bulle sur le PC dit combien de photos ont été copiées.
- Fonctionnement : `agent/src/backup.ts` liste les photos récentes de l'iPhone, tire celles qu'il n'a pas encore (mémorisées par identifiant dans `%APPDATA%\Dualo\backup.json`).

## Historique des transferts

- Page **Historique** (`#/history`) : tout ce qui est passé entre le PC et les appareils (envois depuis le menu ou la page iPhone, fichiers reçus dans un dossier du PC, presse-papiers, sauvegarde des photos, photos de l'iPhone téléchargées sur le PC), regroupé par jour.
- Recherche (nom de fichier, appareil, dossier ; sans tenir compte des accents), filtres par sens (vers l'iPhone / vers le PC), par type de fichier et par appareil.
- Sur le PC : bouton pour afficher le fichier dans l'Explorateur, et pour effacer la liste (les fichiers ne sont pas touchés).
- Stockage : `%APPDATA%\Dualo\history.jsonl` (une ligne par transfert, 5 000 au plus). Code : `agent/src/history.ts`.

## Télécommande (musique, vidéo, présentation)

- Page **Télécommande** (`#/player`), depuis l'app iPhone, Safari ou un autre PC.
- Ce qui joue sur le PC (Spotify, YouTube dans le navigateur, VLC, Films et TV…) : titre, artiste, pochette, avancement. Boutons précédent / lecture-pause / suivant, barre pour avancer dans le morceau, volume du PC et coupure du son.
- **Présentation** : diapo précédente / suivante, démarrer (F5), depuis cette diapo (Maj+F5), écran noir (B), quitter (Échap). La fenêtre de la présentation doit être au premier plan.
- Fonctionnement : `agent/src/player.ts` parle à `agent/tray/media.ps1` (programme séparé, pour ne jamais ralentir la souris du pilotage) : sessions multimédia de Windows (WinRT) et volume principal (Core Audio). Sans session, les touches multimédia du clavier sont simulées.

## Presse-papiers partagé

Rien à ouvrir côté PC : on copie, ça part.

- **PC → iPhone** (app Dualo ouverte sur l'iPhone) :
  - Ctrl+C sur du **texte** → presse-papiers de l'iPhone ;
  - **capture d'écran** (Win+Maj+S, Impr écran) ou image copiée → presse-papiers de l'iPhone (image) ;
  - Ctrl+C sur des **fichiers** dans l'Explorateur → envoyés à l'iPhone (photos et vidéos dans Photos › Dualo, le reste dans Fichiers › Dualo ; une seule image copiée va aussi dans le presse-papiers). Pas les dossiers, 1 Go maximum.
- **iPhone → PC** (iOS interdit de lire le presse-papiers en arrière-plan) :
  - en revenant dans l'app Dualo, ce qui a été copié entre-temps (texte ou image) part au PC. Pour ne pas avoir la question « Autoriser à coller » à chaque fois : Réglages › Expo Go (plus tard Dualo) › Coller depuis d'autres apps › Autoriser ;
  - **sans ouvrir Dualo** : raccourci « Toucher le dos ». App Dualo › Partager › Copier le lien du raccourci, puis dans Raccourcis : « Obtenir le presse-papiers » → « Obtenir le contenu de l'URL » (le lien, méthode POST, corps « Fichier » = Presse-papiers). Réglages › Accessibilité › Toucher › Toucher le dos › Toucher deux fois → ce raccourci.
  - côté PC : texte et images vont dans le presse-papiers (Ctrl+V) ; un autre fichier (PDF, vidéo…) est enregistré dans `Téléchargements\Dualo` et mis dans le presse-papiers comme fichier (Ctrl+V dans l'Explorateur).
- Page web **Presse-papiers** (`#/clipboard`) : ce que contient le presse-papiers du PC (texte, image, fichiers), et depuis un autre appareil, envoi de texte ou d'un fichier.
- Réglage on/off dans Réglages › Pilotage.
- Fonctionnement : `agent/src/clipboard.ts` surveille le numéro de séquence du presse-papiers Windows (`input.ps1 clipseq`, toutes les 0,7 s, seulement quand un téléphone est connecté), lit le contenu (`clipread`) et écrit avec `clipset`/`clipsetimg`/`clipsetfiles`. `POST /api/clipboard` accepte du JSON (`{text}` ou `{image}` en base64) ou un corps brut (type deviné). Les écritures de Dualo sont ignorées par la surveillance : pas d'aller-retour.

## Notifications

- **Dualo te prévient** des deux côtés : fichier reçu, nouvel appareil qui demande l'accès, iPhone qui prend la main sur le PC, fichiers envoyés à l'iPhone.
- **Sur le PC** : page **Notifications** (cloche dans la barre latérale, avec le nombre de non lues), bulles dans l'interface, et **notification Windows** affichée par l'icône Dualo (clic = ouvre la bonne page).
- **Sur l'iPhone** : onglet **Notifications** dans l'app (pastille du nombre de non lues) et **bannière iOS** à chaque nouvelle notification, tant que l'app est ouverte.
- **Notifications Windows sur l'iPhone** : Réglages › « Notifications Windows sur l'iPhone » liste les apps qui ont déjà notifié sur ce PC (Outlook, Teams, Chrome…). Active celles que tu veux recevoir : rien n'est envoyé par défaut. Dualo lit la base de notifications de Windows (`%LOCALAPPDATA%\Microsoft\Windows\Notifications\wpndatabase.db`, en lecture seule).
- Limite sans compte Apple : pas de push quand l'app iPhone est fermée ; les notifications attendent dans l'onglet jusqu'à la prochaine ouverture.

## Sécurité

- Le PC lui-même a toujours accès. Chaque autre appareil a **sa propre clé**, remise une seule fois après confirmation sur le PC (cookie de 1 an dans Safari, trousseau iOS dans l'app). Le PC ne garde que l'empreinte (SHA-256) de chaque clé.
- Le code d'appairage (6 chiffres, 10 minutes) ne donne rien à lui seul : sans « Autoriser » sur le PC, aucun accès. Après 8 codes faux, l'adresse est bloquée 10 minutes.
- Les réglages et l'appairage ne sont accessibles que depuis le PC.
- Les chemins sont vérifiés : impossible de sortir d'un dossier partagé.
- Le trafic est en HTTP simple sur le réseau local : parfait chez toi, à éviter sur un Wi-Fi public.

## Où sont les données

| Quoi | Où |
|---|---|
| Réglages + appareils (empreintes des clés) | `%APPDATA%\Dualo\config.json` |
| Aperçus et conversions vidéo | `%LOCALAPPDATA%\Dualo\cache` (vidéos converties effacées après 24 h) |
| Démarrage automatique | `Démarrage\Dualo.vbs` (menu Démarrer) |

## Structure

```
agent/   agent PC (Node 24, TypeScript exécuté nativement, sans build)
  src/main.ts     serveur HTTP, routes
  src/files.ts    lecture des dossiers, envoi des fichiers avec Range
  src/media.ts    aperçus, analyse et conversion HLS (ffmpeg)
  src/upload.ts   réception des envois en flux
  src/auth.ts     qui fait la requête (PC ou appareil), détection du réseau
  src/devices.ts  appareils : clés, codes d'appairage, confirmation, renommer, révoquer
  src/notify.ts   fil de notifications (PC / téléphones)
  src/winnotify.ts notifications Windows → iPhone (lecture de wpndatabase.db)
  src/player.ts   télécommande : ce qui joue, lecture, volume, présentation (tray/media.ps1)
  src/airplay.ts  écran de l'iPhone : RTP d'uxplay-windows → H.264 → /ws/airplay, enregistrement MP4
  src/system.ts   icône, démarrage auto, sélecteur de dossiers
  tray/tray.ps1   icône près de l'horloge (PowerShell)
  src/phone.ts    canal WebSocket avec l'app iPhone (requêtes, lecture par morceaux, envois)
  src/metro.ts    lance le serveur Expo pour l'app iPhone
  src/remote.ts   pilotage : flux H.264 (ffmpeg, Quick Sync), curseur, gestes
  src/actions.ts  renommer, corbeille Windows
  tray/input.ps1  rejoue souris et clavier (SendInput)
web/     interface (React + Vite + Tailwind v4 + shadcn/ui), construite dans agent/public
         src/components/ui : composants shadcn (Radix) ; src/controls.tsx : tri, filtres, vue
mobile/  app iPhone (Expo SDK 58, Expo Router) : src/app (écrans), src/lib/bridge.ts (réponses au PC)
desktop/ app Windows (Tauri 2) : src-tauri/src/main.rs (fenêtre, icône, agent), ui/ (écran de démarrage)
brand/   logo et icônes
```

Développement de l'interface avec rechargement à chaud : lance l'agent, puis `npm run dev:web` (port 5174, l'API est relayée vers l'agent).

Options de l'agent : `--no-open` (pas de navigateur), `--no-tray`, `--no-metro` (pas de serveur pour l'app iPhone), `--autostart` (lancé par Windows), variable `DUALO_PORT` pour changer de port.
