# Dualo

Ton iPhone et ton PC, reliés : depuis l'iPhone, tu parcours les dossiers du PC, tu lis ses vidéos et ses photos, tu envoies et récupères des fichiers. Tout reste sur ton Wi-Fi, rien ne passe par Internet.

- **Étape 1** : l'agent PC et son interface web (l'iPhone parcourt le PC).
- **Étape 2** : l'app iPhone (dans Expo Go) : le PC voit la galerie et les fichiers de l'iPhone, et peut lui envoyer des fichiers.
- **Étape 3** : renommer, supprimer, créer des dossiers des deux côtés (menu « ⋯ » et sélection multiple).
- **Étape 4** : piloter le PC depuis l'iPhone (écran en direct, souris, clavier).
- **Étape 5** : l'app Windows (Tauri) : une vraie fenêtre, un installeur, Node embarqué.

## App Windows (recommandé)

Installe `apps/desktop/src-tauri/target/release/bundle/nsis/Dualo_0.1.0_x64-setup.exe` (installation pour ton compte, sans droits admin). Ensuite, Dualo se lance depuis le menu Démarrer : une fenêtre s'ouvre sur l'interface, et l'icône Dualo reste près de l'horloge quand tu fermes la fenêtre (clic droit › Quitter pour l'arrêter vraiment).

- L'app embarque Node.js et l'agent : rien d'autre à télécharger.
- **Prépare ton PC** : au premier lancement, Dualo liste ses composants avec leur utilité (pare-feu, ffmpeg, webcam, second écran, UxPlay, cloudflared). Tout ce qui manque est coché ; ce qui est déjà sur le PC est détecté, décoché, et Dualo s'en sert. Les composants cochés qui demandent un administrateur passent en une seule confirmation Windows. La même liste reste dans Réglages › Composants, pour ajouter ou retirer (`apps/agent/src/components.ts`).
- ffmpeg, UxPlay et cloudflared sont livrés compressés dans l'installeur et décompressés dans `%LOCALAPPDATA%\Dualo\components` seulement s'ils sont choisis, sans Internet. Désinstaller Dualo les supprime ; pour enlever aussi la webcam et le pilote du second écran, retire-les d'abord dans Réglages › Composants.
- Au démarrage de Windows, c'est l'app qui se relance, discrètement près de l'horloge.
- Quand un iPhone pilote le PC, une notification Windows le signale.
- Le serveur de l'app iPhone (Expo Go) est lancé depuis le dossier `apps/mobile/` du projet : garde le projet à sa place.

Recompiler l'app (Rust et les Build Tools C++ de Microsoft doivent être installés) :

```powershell
npm run desktop:build
```

## App macOS et Linux (bêta)

Même app, même interface. Ce qui passe par PowerShell sous Windows est fait par `dualo-helper` (`apps/helper`, en Rust), qui parle le même protocole. « Bêta » : ces versions sont construites et essayées par des robots, pas encore par beaucoup de vraies personnes.

| | macOS 13.5+ | Linux |
| :-- | :-- | :-- |
| Fichiers, vidéos, historique, accès hors domicile | oui | oui |
| Pilotage (écran, souris, clavier) | oui, après autorisation | session X11 seulement |
| Presse-papiers, commandes, sonnerie | oui | oui |
| Télécommande | Spotify et Musique ; touches multimédia pour le reste | via `playerctl` et `pactl` |
| Écran de l'iPhone (AirPlay) | oui | oui, avec GStreamer |
| Écran d'un Android | oui | oui |
| Webcam « Dualo » dans Meet, Teams, Zoom | non | oui, avec `v4l2loopback` |
| Notifications de l'ordinateur sur le téléphone | non | oui |
| Pointeur laser | non | oui (X11) |
| Second écran, notifications de l'iPhone par Bluetooth, verrouillage quand le téléphone s'éloigne | non | non |

- **Mac** : au premier pilotage, macOS demande deux autorisations (Réglages Système › Confidentialité et sécurité › « Enregistrement de l'écran » et « Accessibilité »). Active Dualo, puis relance-le. L'app n'est pas signée par un compte développeur Apple : à la première ouverture, il faut aussi l'autoriser en bas de « Confidentialité et sécurité ».
- **Linux, pilotage** : avec Wayland, tout marche sauf le pilotage et le pointeur laser. Choisis une session « Xorg » sur l'écran de connexion.
- **Linux, écran de l'iPhone** : il faut GStreamer (`gstreamer1.0-plugins-good`, `gstreamer1.0-plugins-bad`, `gstreamer1.0-libav`), proposé avec le paquet deb ou rpm.
- **Linux, webcam** : le bouton de la page Webcam installe `v4l2loopback` (mot de passe demandé une fois). Avec le démarrage sécurisé (Secure Boot), Linux peut demander d'approuver une clé au redémarrage. Si une autre caméra virtuelle s'en sert déjà (OBS), Dualo n'y touche pas.
- **Linux, écran d'un Android par câble** : si le téléphone reste « hors ligne », il manque les règles USB (paquet `android-sdk-platform-tools-common` sur Ubuntu et Debian). Par Wi-Fi, il n'y a rien à ajouter.

### Ce qui n'est pas faisable, et ce qui l'empêche

| Fonction | Système | Ce qui bloque | Ce qui la débloquerait |
| :-- | :-- | :-- | :-- |
| Notifications de l'ordinateur | macOS | Apple ne donne à une app aucun moyen officiel de lire les notifications des autres. | Rien à ce jour. |
| Webcam « Dualo » | macOS | Une caméra virtuelle est une « extension système » : macOS n'accepte que celles signées par un compte développeur Apple. | Le compte Apple (99 $ par an), puis l'extension à écrire. |
| Ouverture sans avertissement | macOS | Il faut une app signée et vérifiée par Apple. | Le même compte Apple. |
| Second écran | macOS | Pas de moyen officiel de créer un écran virtuel : seulement une fonction cachée, qui peut casser à chaque mise à jour. | Une fonction officielle d'Apple. |
| Second écran | Linux | La méthode change selon le bureau (GNOME, KDE…) et le pilote graphique. | Un travail séparé pour chaque bureau. |
| Pilotage et pointeur laser | Linux avec Wayland | Wayland interdit à une app de filmer l'écran et de bouger la souris. Il faut passer par le portail du système (PipeWire), pas encore écrit dans Dualo. | Faisable : chantier à part. |
| Pointeur laser | macOS | Rien ne l'empêche : pas encore écrit. | Faisable. |
| Notifications de l'iPhone, verrouillage quand le téléphone s'éloigne | macOS, Linux | Le code Bluetooth de Dualo est propre à Windows. Pas encore étudié sur les autres systèmes. | À étudier. |

Construire : `npm install` à la racine et dans `apps/desktop`, puis `npm run desktop:build` sur le système visé. Sur GitHub, le workflow « Apps macOS et Linux » (`.github/workflows/desktop.yml`) les construit, les essaie, et garde les paquets avec l'exécution.

Vérifier un paquet sans sa fenêtre : `node apps/desktop/scripts/smoke.mjs <dossier des ressources>`. Vérifier depuis Windows que `apps/helper` compile pour les deux systèmes : `apps\helper\check.cmd`.

## Lancer Dualo sans l'app

Double-clique sur **`Dualo.vbs`**. Dualo démarre sans fenêtre : une icône apparaît près de l'horloge, et l'interface s'ouvre dans ton navigateur (`http://localhost:4747`).

- **Clic gauche sur l'icône** : ouvrir Dualo.
- **Clic droit** : Connecter un iPhone, Réglages, Quitter.
- Dualo se relance tout seul au démarrage de Windows (désactivable dans les Réglages).

Si tu as modifié l'interface (`apps/interface/`), reconstruis-la d'abord :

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

Fonctionnement : ffmpeg filme un écran (gdigrab) et l'encode en H.264 à 30 images/s, avec la puce Intel (Quick Sync) quand elle est là. Sur l'iPhone (page http, où iOS interdit WebCodecs), la vidéo est décodée par un décodeur WebAssembly intégré à la page (tinyh264) et affichée en WebGL. Sur une page sécurisée (localhost), le décodeur matériel du navigateur (WebCodecs) est utilisé. En dernier recours, ce sont des images JPEG. Un téléphone qui prend du retard saute à l'image clé suivante plutôt que d'accumuler du décalage. Les gestes sont rejoués par `apps/agent/tray/input.ps1` (API Windows SendInput), qui renvoie aussi la position et la forme du curseur 30 fois par seconde.

Sécurité : seul un appareil appairé peut piloter, jamais le PC lui-même. Une bulle de l'icône Dualo prévient sur le PC dès qu'un iPhone prend la main. Désactivable dans Réglages › Pilotage.

Limites : les fenêtres lancées en administrateur et les confirmations Windows (écran assombri) ignorent les clics à distance, l'écran de verrouillage aussi. Le PC doit être allumé et déverrouillé.

## Afficher l'écran du PC (TV, iPhone, tablette, autre PC)

- **Sur une TV connectée** : ouvre le navigateur de la TV, va à l'adresse du PC (Dualo › Connecter un appareil l'affiche, par exemple `http://192.168.1.117:4747`), tape le **code à 6 chiffres** avec la télécommande, puis autorise la TV sur le PC. La TV va directement sur l'écran du PC.
- **Sur l'iPhone** (app ou Safari) : accueil › **Afficher l'écran du PC**.
- **Recopie** : l'écran du PC tel quel (choix de l'écran s'il y en a plusieurs).
- **Second écran** : un écran de plus pour Windows, à droite de l'écran du PC, où l'on glisse des fenêtres. Quand tu le choisis, Dualo étend le bureau sur l'écran virtuel, à la forme de l'appareil (1920×1080 pour une TV, format allongé pour un iPhone) ; quand plus personne ne l'utilise, Dualo remet « écran du PC uniquement » (sauf si le PC avait déjà un vrai deuxième écran).
- **Écran virtuel** : pilote [Virtual Display Driver](https://github.com/VirtualDrivers/Virtual-Display-Driver) (MIT, signé SignPath), installé depuis « Prépare ton PC » ou Réglages › Composants (`apps/agent/tray/install-vdd.ps1`, fichiers livrés dans `vdd\`, réglages du pilote dans `C:\VirtualDisplayDriver\vdd_settings.xml`). `apps/agent/tray/repair-vdd.ps1` répare une installation incomplète. Pour l'enlever : Réglages › Composants si Dualo l'a installé, sinon Gestionnaire de périphériques › Cartes graphiques › Virtual Display Driver › Désinstaller.
- Affichage seul : une TV ou un iPhone en mode écran ne peut ni cliquer ni taper sur le PC. Le PC est prévenu (« … affiche l'écran du PC »).
- Les commandes (mode, écran, qualité, plein écran) s'affichent au moindre appui, y compris avec les flèches de la télécommande, et disparaissent seules.

## Webcam : la caméra du téléphone pour le PC

- **Téléphone** : app Dualo › Partager › **Utiliser comme webcam**, puis « Filmer ». La vidéo va directement au PC par le Wi-Fi (WebRTC, H.264), sans passer par Internet. Elle s'adapte au réseau et se reconnecte seule après une coupure ou un appel.
  - La page qui filme est un seul petit fichier, `apps/interface/public/cam.html`. L'app l'affiche elle-même (`apps/mobile/src/app/webcam.tsx`) comme une page https, sans quoi le système refuse la caméra. Sans l'app, un navigateur peut l'ouvrir par l'adresse https de l'accès hors domicile ; la vidéo reste sur le Wi-Fi.
- **PC** : `apps/agent/src/rtc.ts` répond à l'offre du téléphone (`POST /api/camera/offer`), remet les paquets en ordre et fait décoder la vidéo par ffmpeg. Dualo › **Webcam** affiche l'image en direct (`/ws/camera?role=view`, `apps/agent/src/camera.ts`).
- **Webcam « Dualo » pour Meet, Teams, Zoom** : caméra virtuelle Windows 11 (`MFCreateVirtualCamera`), adaptée de [VCamSample](https://github.com/smourier/VCamSample) (MIT, licence dans `apps/agent/tray/webcam/LICENSE-VCamSample.txt`). Code source modifié dans `webcam/VCamSample` (identifiant `{2374cf84-999f-4c2c-ba3f-b0e5ce90c7c4}`, 1280×720, image demandée à Dualo sur `http://127.0.0.1:4747/api/camera/frame`, écran « en attente du téléphone » sinon).
  - `DualoWebcam.dll` (la source vidéo) est chargée par le service caméra de Windows : elle est copiée dans `C:\ProgramData\Dualo\webcam` sous un nom par version (`DualoWebcam-<hash>.dll`) et inscrite dans HKLM, avec une seule confirmation Windows (bouton « Installer la webcam » de la page Caméra, `apps/agent/src/webcam.ts`).
  - `dualo-webcam.exe` fait apparaître la caméra tant qu'il tourne ; Dualo le lance au démarrage.
  - Compiler : `cmd /c "<BuildTools>\VC\Auxiliary\Buildcvars64.bat && msbuild tools\windows\tools\windows\webcam\VCamSample\VCamSample.sln /p:Configuration=Release /p:Platform=x64 /p:PlatformToolset=v143"`, puis copier `VCamSampleSource.dll` → `apps/agent/tray/webcam/DualoWebcam.dll` et `VCamSample.exe` → `apps/agent/tray/webcam/dualo-webcam.exe`.
  - Limite connue (de l'exemple d'origine) : dans Teams, l'image peut ne s'afficher qu'en aperçu. Meet et Zoom passent par le même chemin que les navigateurs.

## Commandes, sonnerie, lien, dictée, laser, batterie

- **Commandes** (`#/actions`, `apps/agent/src/quickactions.ts`) : verrouiller, veille, redémarrer, éteindre, fermer la session, faire sonner le PC ; commandes perso (ouvrir un site/app, PowerShell) ajoutées depuis le PC seulement.
- **Ouvrir un lien sur le PC** (`/api/openurl`, http/https seulement) et **Dicter sur le PC** (`/api/type`, respecte « Piloter ce PC ») : `apps/agent/src/pcinput.ts`, page Commandes ; raccourci iOS « Ouvrir sur le PC » dans la feuille de partage.
- **Verrouiller quand je pars** : verrouillage dynamique de Windows (`EnableGoodbye`), Réglages du PC.
- **Faire sonner** le PC (alarme 20 s au volume max, puis volume d'avant) ou le téléphone (`apps/agent/src/ring.ts`).
- **Pointeur laser** : `apps/agent/tray/laser.exe` (C#, point rouge au-dessus de tout, clics traversants) piloté par `/ws/laser` depuis la Télécommande › Présentation.
- **Batterie du téléphone** affichée sur le PC, alerte sous 15 % (`expo-battery`).

## Accès hors domicile

- Réglages (sur le PC) › **Accès hors domicile** : Dualo ouvre un tunnel chiffré Cloudflare (`cloudflared`, gratuit, sans compte, à cocher dans Réglages › Composants) et obtient une adresse `https://….trycloudflare.com`.
- Le tunnel arrive par un port local à part (4749). Tout ce qui passe par là est traité comme venant d'Internet : clé d'appareil obligatoire, pages réservées au PC (réglages, appareils, appairage, pare-feu…) fermées (`apps/agent/src/auth.ts` `viaTunnel`, `apps/agent/src/tunnel.ts`). Vérifié : 401 sans clé, 403 sur les pages du PC même avec une clé.
- L'adresse change à chaque ouverture du tunnel : les téléphones connectés la reçoivent tout de suite (message `tunnel`) et la gardent. L'app iPhone essaie d'abord le Wi-Fi de la maison, puis l'adresse Internet, et revient au Wi-Fi dès que possible.
- Limite actuelle : l'app iPhone tourne dans Expo Go, qui charge son code depuis le PC (Metro) sur le Wi-Fi ; hors de chez toi, elle doit déjà être ouverte. Avec notre propre app (compte Apple), elle marchera partout.

## Notifications de l'iPhone sur le PC (Bluetooth)

- `apps/agent/tray/ancs.exe` (source `apps/agent/tray/ancs/ancs.cs`, compilé par `ancs/build.ps1` avec le compilateur C# de Windows et le SDK Windows) lit le service de notifications d'Apple (ANCS) comme une montre connectée. L'iPhone doit être appairé au PC dans Paramètres › Bluetooth, avec « Partager les notifications système » activé.
- `apps/agent/src/ancs.ts` le lance, transforme chaque notification en notification Dualo (bulle Windows + onglet Notifications) et retient les apps vues ; Réglages › Notifications de l'iPhone permet de couper chaque app.

## Voir l'écran de l'iPhone sur le PC (AirPlay)

- **Récepteur** : [UxPlay](https://github.com/FDH2/UxPlay) officiel (GPL-3.0), programme séparé livré avec l'app, à cocher dans Réglages › Composants (avec la partie de GStreamer qu'il utilise). Dualo le lance au démarrage, sans fenêtre, le relance s'il s'arrête, et récupère la vidéo en RTP sur `127.0.0.1:5600` (`-vrtp`). Réglages : `-vsync no -al 0.1` (moins de délai), `-db -24:12` (son plus fort), `-reset 0 -nohold` (pas de coupure automatique).
- **Sur l'iPhone** : Centre de contrôle › **Recopie de l'écran** › **Dualo**.
- **Sur le PC** : Dualo › **Écran de l'iPhone** (`http://localhost:4747/#/iphone`), dans une coque d'iPhone dessinée selon le modèle (encoche, Dynamic Island ou bouton d'accueil). C'est cette page que Claude peut ouvrir pour étudier une app iPhone.
- **Capture** (PNG dans Téléchargements) et **Enregistrer** (MP4 dans `Vidéos\Dualo`). Vision seulement : Windows ne peut pas piloter un iPhone.
- **Pare-feu** : l'accueil de Dualo sur le PC affiche un encart « Autorise Dualo sur le réseau » tant que les règles manquent (Node de Dualo et UxPlay, réseaux privés et publics) ; un bouton les ajoute avec une seule confirmation Windows (`apps/agent/src/firewall.ts`).
- **Préparer le récepteur pour l'installeur** (une fois par mise à jour d'UxPlay) : installer [MSYS2](https://www.msys2.org), compiler UxPlay en UCRT64 (paquets `mingw-w64-ucrt-x86_64-{cmake,gcc,ninja,pkgconf,libplist,openssl,gstreamer,gst-plugins-base,gst-libav,gst-plugins-good,gst-plugins-bad}` et `git`, puis `cmake -G Ninja .. && ninja && cmake --install . --prefix /ucrt64`), puis `bash desktop/scripts/bundle-uxplay.sh` dans le terminal UCRT64 : il copie `uxplay.exe`, les extensions GStreamer utiles et leurs DLL dans `desktop/src-tauri/uxplay/` (environ 180 Mo, non versionné).

## Sauvegarde des photos sur le PC

- Sur l'iPhone : app Dualo › Partager › **Sauvegarder mes photos sur le PC**, puis choisir : les nouvelles seulement, les 30 derniers jours ou toute la galerie. Option « Inclure les vidéos ».
- Les photos sont copiées dans `Images\Dualo\<nom de l'iPhone>\<année-mois>\`, avec la date de prise de vue comme date du fichier. Rien n'est supprimé de l'iPhone.
- Ça tourne quand l'app est ouverte (iOS ne permet pas mieux sans compte Apple payant) : au lancement, puis chaque minute. Une bulle sur le PC dit combien de photos ont été copiées.
- Fonctionnement : `apps/agent/src/backup.ts` liste les photos récentes de l'iPhone, tire celles qu'il n'a pas encore (mémorisées par identifiant dans `%APPDATA%\Dualo\backup.json`).

## Historique des transferts

- Page **Historique** (`#/history`) : tout ce qui est passé entre le PC et les appareils (envois depuis le menu ou la page iPhone, fichiers reçus dans un dossier du PC, presse-papiers, sauvegarde des photos, photos de l'iPhone téléchargées sur le PC), regroupé par jour.
- Recherche (nom de fichier, appareil, dossier ; sans tenir compte des accents), filtres par sens (vers l'iPhone / vers le PC), par type de fichier et par appareil.
- Sur le PC : bouton pour afficher le fichier dans l'Explorateur, et pour effacer la liste (les fichiers ne sont pas touchés).
- Stockage : `%APPDATA%\Dualo\history.jsonl` (une ligne par transfert, 5 000 au plus). Code : `apps/agent/src/history.ts`.

## Télécommande (musique, vidéo, présentation)

- Page **Télécommande** (`#/player`), depuis l'app iPhone, Safari ou un autre PC.
- Ce qui joue sur le PC (Spotify, YouTube dans le navigateur, VLC, Films et TV…) : titre, artiste, pochette, avancement. Boutons précédent / lecture-pause / suivant, barre pour avancer dans le morceau, volume du PC et coupure du son.
- **Présentation** : diapo précédente / suivante, démarrer (F5), depuis cette diapo (Maj+F5), écran noir (B), quitter (Échap). La fenêtre de la présentation doit être au premier plan.
- Fonctionnement : `apps/agent/src/player.ts` parle à `apps/agent/tray/media.ps1` (programme séparé, pour ne jamais ralentir la souris du pilotage) : sessions multimédia de Windows (WinRT) et volume principal (Core Audio). Sans session, les touches multimédia du clavier sont simulées.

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
- Fonctionnement : `apps/agent/src/clipboard.ts` surveille le numéro de séquence du presse-papiers Windows (`input.ps1 clipseq`, toutes les 0,7 s, seulement quand un téléphone est connecté), lit le contenu (`clipread`) et écrit avec `clipset`/`clipsetimg`/`clipsetfiles`. `POST /api/clipboard` accepte du JSON (`{text}` ou `{image}` en base64) ou un corps brut (type deviné). Les écritures de Dualo sont ignorées par la surveillance : pas d'aller-retour.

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
dualo/
├── apps/
│   ├── agent/       programme du PC (Node 24, TypeScript exécuté nativement, sans build)
│   ├── interface/   interface de Dualo (React + Vite + Tailwind v4 + shadcn/ui), construite dans apps/agent/public
│   ├── desktop/     app Windows, macOS et Linux (Tauri 2) : embarque l'agent, l'interface, Node et ffmpeg
│   ├── helper/      souris, clavier, presse-papiers sous macOS et Linux (Rust)
│   └── mobile/      app iPhone / Android (Expo SDK 58, Expo Router)
├── packages/
│   └── brand/       logo, couleurs, icônes (source unique pour les apps et le site)
├── tools/windows/   pièces natives Windows : caméra virtuelle (webcam/), écran virtuel (virtual-display/), sondes
├── docs/            notes (compte Apple…)
└── Dualo.vbs        lance l'agent depuis les sources, sans fenêtre
```

Développement de l'interface avec rechargement à chaud : lance l'agent, puis `npm run dev:interface` (port 5174, l'API est relayée vers l'agent).

Options de l'agent : `--no-open` (pas de navigateur), `--no-tray`, `--no-metro` (pas de serveur pour l'app iPhone), `--autostart` (lancé à l'ouverture de la session), variable `DUALO_PORT` pour changer de port.

## Licence

Dualo est un logiciel libre sous licence [GPL-3.0](LICENSE). Composants tiers : voir [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Signature du code : [docs/CODE_SIGNING_POLICY.md](docs/CODE_SIGNING_POLICY.md).
