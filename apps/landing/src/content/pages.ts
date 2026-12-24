import type { PageId } from "./features";

/* Une page courte par fonction : ce que les gens cherchent dans le titre, trois étapes, trois questions. */
export type PageText = { title: string; description: string; h1: string; lead: string; steps: string[]; faq: { q: string; a: string }[]; next: [PageId, PageId] };
type Pages = Record<PageId, PageText>;

export const WORDS = {
  fr: { steps: "En trois étapes", faq: "Bon à savoir", next: "À voir aussi", home: "Accueil", more: "En savoir plus", path: "Fil d'Ariane" },
  en: { steps: "In three steps", faq: "Good to know", next: "See also", home: "Home", more: "Learn more", path: "Breadcrumb" },
};

export const PAGES: Record<"fr" | "en", Pages> = {
  fr: {
    pilot: {
      title: "Contrôler son PC depuis son téléphone · Dualo",
      description: "Vois l'écran de ton PC en direct sur ton téléphone, bouge la souris du doigt et tape au clavier. Android et iPhone, sans compte.",
      h1: "Contrôle ton PC depuis ton téléphone",
      lead: "L'écran du PC s'affiche en direct sur le téléphone. Ton doigt devient la souris, ton clavier tape sur le PC.",
      steps: ["Installe Dualo sur ton PC Windows.", "Scanne le code avec ton téléphone et autorise-le sur le PC.", "Active le pilotage dans les réglages, puis touche Piloter."],
      faq: [
        { q: "Faut-il une app sur le téléphone ?", a: "Non. Chrome ou Safari suffit, sur Android comme sur iPhone." },
        { q: "Est-ce que ça passe par Internet ?", a: "Non, tout reste sur ton Wi-Fi. Internet ne sert que si tu ouvres l'accès hors de chez toi." },
        { q: "Y a-t-il des fenêtres que je ne peux pas piloter ?", a: "Oui. Windows protège l'écran de verrouillage et les fenêtres lancées en administrateur." },
      ],
      next: ["remote", "away"],
    },
    files: {
      title: "Transférer des fichiers entre téléphone et PC sans câble · Dualo",
      description: "Envoie photos, vidéos et documents du téléphone au PC, et parcours les dossiers du PC depuis le téléphone. En Wi-Fi, qualité d'origine.",
      h1: "Transfère tes fichiers entre ton téléphone et ton PC",
      lead: "Envoie tes photos et tes vidéos sans câble et sans perte de qualité. Et ouvre les dossiers du PC depuis ton téléphone.",
      steps: ["Installe Dualo sur ton PC et choisis les dossiers à partager.", "Scanne le code avec ton téléphone et autorise-le sur le PC.", "Envoie, récupère ou lis tes fichiers sur place."],
      faq: [
        { q: "Y a-t-il une taille maximale ?", a: "Dualo n'en fixe aucune. C'est la place libre sur l'appareil qui compte." },
        { q: "Mes photos sont-elles compressées ?", a: "Non, elles arrivent telles quelles." },
        { q: "Et sans rien installer ?", a: "La version web échange tes fichiers dans le navigateur, sur les deux appareils." },
      ],
      next: ["pilot", "webcam"],
    },
    remote: {
      title: "Son téléphone en télécommande pour PC : son, veille · Dualo",
      description: "Mets en pause, change le volume, verrouille, mets en veille ou éteins ton PC depuis ton téléphone. Android et iPhone.",
      h1: "Fais de ton téléphone la télécommande du PC",
      lead: "Musique, vidéo et volume depuis le canapé. Et un toucher pour verrouiller, mettre en veille ou éteindre le PC.",
      steps: ["Installe Dualo sur ton PC.", "Scanne le code avec ton téléphone et autorise-le sur le PC.", "Ouvre Commandes sur le téléphone."],
      faq: [
        { q: "Avec quelles apps ça marche ?", a: "Avec ce qui joue sur le PC : la télécommande suit la musique et les vidéos en cours." },
        { q: "Puis-je retrouver mon PC ou mon téléphone ?", a: "Oui. Chacun peut faire sonner l'autre." },
        { q: "Peut-on rallumer le PC à distance ?", a: "Non. Le PC doit être allumé pour répondre." },
      ],
      next: ["pilot", "screen"],
    },
    screen: {
      title: "Afficher l'écran du PC sur la TV sans câble · Dualo",
      description: "Ouvre l'écran de ton PC dans le navigateur de ta TV avec un code à 6 chiffres, ou ajoute un second écran sans fil. Rien à installer sur la TV.",
      h1: "Affiche l'écran de ton PC sur ta TV",
      lead: "Ouvre l'adresse du PC dans le navigateur de la TV, tape le code, et l'écran s'affiche. Ou fais-en un second écran.",
      steps: ["Installe Dualo sur ton PC.", "Ouvre l'adresse affichée par Dualo dans le navigateur de la TV.", "Tape le code à 6 chiffres et autorise la TV sur le PC."],
      faq: [
        { q: "Quelles TV sont compatibles ?", a: "Celles qui ont un navigateur récent. Une tablette ou un autre ordinateur marche aussi." },
        { q: "Et le second écran ?", a: "Il ajoute un écran au PC, où tu glisses tes fenêtres. Il est réservé à Windows." },
        { q: "La TV peut-elle piloter le PC ?", a: "Non. Elle affiche l'écran, sans pouvoir cliquer ni taper." },
      ],
      next: ["mirror", "remote"],
    },
    mirror: {
      title: "Afficher l'écran de son téléphone sur PC · Dualo",
      description: "Recopie l'écran de ton Android ou de ton iPhone sur ton PC Windows, en direct. Capture une image ou filme en un clic.",
      h1: "Affiche l'écran de ton téléphone sur ton PC",
      lead: "Montre une app, une photo ou un jeu en grand, en direct sur Windows. Et enregistre l'écran en un clic.",
      steps: ["Installe Dualo sur ton PC et ouvre Écran.", "Android : autorise le PC, par câble ou par Wi-Fi.", "iPhone : Centre de contrôle, Recopie de l'écran, puis Dualo."],
      faq: [
        { q: "Faut-il installer une app sur l'iPhone ?", a: "Non. La recopie passe par AirPlay, déjà présent sur l'iPhone." },
        { q: "Puis-je filmer l'écran du téléphone ?", a: "Oui. Les images et les vidéos sont enregistrées sur le PC." },
        { q: "Ça marche sur Mac ?", a: "Oui, dans la version bêta pour Mac. Elle existe aussi pour Linux." },
      ],
      next: ["screen", "webcam"],
    },
    webcam: {
      title: "Utiliser son téléphone comme webcam sur PC · Dualo",
      description: "Transforme ton Android ou ton iPhone en webcam sans fil pour Windows 11. Visible dans Meet, Teams et Zoom, sans app sur le téléphone.",
      h1: "Utilise ton téléphone comme webcam",
      lead: "Ton téléphone devient la webcam « Dualo » de ton PC. Elle apparaît dans Meet, Teams et Zoom comme n'importe quelle caméra.",
      steps: ["Installe Dualo sur ton PC et active la webcam.", "Ouvre Webcam sur le téléphone, puis autorise la caméra.", "Choisis « Dualo » dans la liste des caméras de ta visio."],
      faq: [
        { q: "Quelle version de Windows faut-il ?", a: "Windows 11. Elle marche aussi sur Linux, en bêta." },
        { q: "Puis-je changer de caméra pendant l'appel ?", a: "Oui, entre l'avant et l'arrière, depuis le téléphone." },
        { q: "Et le micro ?", a: "Dualo n'envoie que l'image. Garde le micro de ton PC ou de ton casque." },
      ],
      next: ["mirror", "files"],
    },
    away: {
      title: "Accéder à son PC à distance depuis son téléphone · Dualo",
      description: "Retrouve les fichiers et l'écran de ton PC en 4G ou sur un autre Wi-Fi, par un tunnel chiffré. Sans compte et sans régler ta box.",
      h1: "Accède à ton PC hors de chez toi",
      lead: "En 4G ou sur un autre Wi-Fi, ton téléphone retrouve ton PC par un tunnel chiffré. Tu l'ouvres et tu le fermes quand tu veux.",
      steps: ["Relie d'abord ton téléphone au PC, à la maison.", "Sur le PC : Réglages, puis Accès hors domicile.", "Ouvre l'adresse affichée dans le navigateur du téléphone."],
      faq: [
        { q: "Faut-il toucher à ma box ?", a: "Non. Aucun port à ouvrir, et aucun compte à créer." },
        { q: "Qui peut entrer ?", a: "Seulement les appareils que tu as reliés. Les réglages du PC restent fermés de l'extérieur." },
        { q: "L'adresse est-elle fixe ?", a: "Non. Elle change à chaque démarrage de Dualo, et le PC doit rester allumé." },
      ],
      next: ["pilot", "files"],
    },
  },
  en: {
    pilot: {
      title: "Control your PC from your phone · Dualo",
      description: "See your PC's screen live on your phone, move the mouse with your finger and type on it. Android and iPhone, no account.",
      h1: "Control your PC from your phone",
      lead: "The PC's screen shows live on the phone. Your finger becomes the mouse, your keyboard types on the PC.",
      steps: ["Install Dualo on your Windows PC.", "Scan the code with your phone and allow it on the PC.", "Turn on remote control in the settings, then tap Control."],
      faq: [
        { q: "Do I need an app on the phone?", a: "No. Chrome or Safari is enough, on Android and iPhone." },
        { q: "Does it go through the internet?", a: "No, everything stays on your Wi-Fi. The internet is only used if you open access away from home." },
        { q: "Are there windows I can't control?", a: "Yes. Windows protects the lock screen and windows started as administrator." },
      ],
      next: ["remote", "away"],
    },
    files: {
      title: "Transfer files between phone and PC without a cable · Dualo",
      description: "Send photos, videos and documents from phone to PC, and browse the PC's folders from the phone. Over Wi-Fi, in original quality.",
      h1: "Transfer files between your phone and your PC",
      lead: "Send photos and videos with no cable and no quality loss. And open the PC's folders from your phone.",
      steps: ["Install Dualo on your PC and pick the folders to share.", "Scan the code with your phone and allow it on the PC.", "Send, fetch or play your files in place."],
      faq: [
        { q: "Is there a size limit?", a: "Dualo doesn't set one. The free space on the device is what counts." },
        { q: "Are my photos compressed?", a: "No, they arrive untouched." },
        { q: "What if I don't want to install anything?", a: "The web version moves your files in the browser, on both devices." },
      ],
      next: ["pilot", "webcam"],
    },
    remote: {
      title: "Use your phone as a PC remote: music, volume, sleep · Dualo",
      description: "Pause, change the volume, lock, sleep or shut down your PC from your phone. Android and iPhone.",
      h1: "Turn your phone into a PC remote",
      lead: "Music, video and volume from the couch. And one tap to lock, sleep or shut down the PC.",
      steps: ["Install Dualo on your PC.", "Scan the code with your phone and allow it on the PC.", "Open Commands on the phone."],
      faq: [
        { q: "Which apps does it work with?", a: "Whatever is playing on the PC: the remote follows the current music or video." },
        { q: "Can I find my PC or my phone?", a: "Yes. Each one can ring the other." },
        { q: "Can I turn the PC on remotely?", a: "No. The PC has to be on to answer." },
      ],
      next: ["pilot", "screen"],
    },
    screen: {
      title: "Show your PC screen on the TV without a cable · Dualo",
      description: "Open your PC's screen in the TV's browser with a 6-digit code, or add a wireless second screen. Nothing to install on the TV.",
      h1: "Show your PC screen on your TV",
      lead: "Open the PC's address in the TV's browser, type the code, and the screen appears. Or make it a second screen.",
      steps: ["Install Dualo on your PC.", "Open the address shown by Dualo in the TV's browser.", "Type the 6-digit code and allow the TV on the PC."],
      faq: [
        { q: "Which TVs work?", a: "Those with a recent browser. A tablet or another computer works too." },
        { q: "What about the second screen?", a: "It adds a screen to the PC where you drag your windows. Windows only." },
        { q: "Can the TV control the PC?", a: "No. It shows the screen but can't click or type." },
      ],
      next: ["mirror", "remote"],
    },
    mirror: {
      title: "Mirror your phone screen to your PC, Android and iPhone · Dualo",
      description: "Show your Android or iPhone screen live on your Windows PC. Take a picture or record it in one click.",
      h1: "Show your phone's screen on your PC",
      lead: "Show an app, a photo or a game in full size, live on Windows. And record the screen in one click.",
      steps: ["Install Dualo on your PC and open Screen.", "Android: allow the PC, by cable or over Wi-Fi.", "iPhone: Control Center, Screen Mirroring, then Dualo."],
      faq: [
        { q: "Do I need an app on the iPhone?", a: "No. Mirroring uses AirPlay, already on the iPhone." },
        { q: "Can I record the phone's screen?", a: "Yes. Pictures and videos are saved on the PC." },
        { q: "Does it work on Mac?", a: "Yes, in the Mac beta. There is one for Linux too." },
      ],
      next: ["screen", "webcam"],
    },
    webcam: {
      title: "Use your phone as a webcam on PC · Dualo",
      description: "Turn your Android or iPhone into a wireless webcam for Windows 11. Shows up in Meet, Teams and Zoom, no app on the phone.",
      h1: "Use your phone as a webcam",
      lead: "Your phone becomes your PC's \"Dualo\" webcam. It shows up in Meet, Teams and Zoom like any other camera.",
      steps: ["Install Dualo on your PC and turn on the webcam.", "Open Webcam on the phone, then allow the camera.", "Pick \"Dualo\" in your call's list of cameras."],
      faq: [
        { q: "Which version of Windows do I need?", a: "Windows 11. It also works on Linux, in beta." },
        { q: "Can I switch cameras during the call?", a: "Yes, between front and back, from the phone." },
        { q: "What about the microphone?", a: "Dualo only sends the picture. Keep using your PC's or headset's microphone." },
      ],
      next: ["mirror", "files"],
    },
    away: {
      title: "Access your PC remotely from your phone · Dualo",
      description: "Reach your PC's files and screen on mobile data or another Wi-Fi, through an encrypted tunnel. No account, no router setup.",
      h1: "Access your PC away from home",
      lead: "On mobile data or another Wi-Fi, your phone finds your PC through an encrypted tunnel. You open and close it when you want.",
      steps: ["First link your phone to the PC, at home.", "On the PC: Settings, then Access away from home.", "Open the address shown in the phone's browser."],
      faq: [
        { q: "Do I need to change my router?", a: "No. No port to open, and no account to create." },
        { q: "Who can get in?", a: "Only the devices you linked. The PC's settings stay closed from outside." },
        { q: "Is the address fixed?", a: "No. It changes each time Dualo starts, and the PC has to stay on." },
      ],
      next: ["pilot", "files"],
    },
  },
};
