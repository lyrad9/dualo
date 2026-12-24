/*
 * Comparaison avec WhatsApp et LocalSend. Chaque fait vient des pages officielles listées dans « sources »,
 * lues le 24 décembre 2026. À relire avant toute mise à jour.
 */
export type Mark = "yes" | "no" | "part";
export type Cell = [Mark | null, string];
const SRC = {
  waMedia: "https://faq.whatsapp.com/453914586839706",
  waDevices: "https://faq.whatsapp.com/378279804439436",
  waE2e: "https://faq.whatsapp.com/820124435853543",
  ls: "https://github.com/localsend/localsend",
  lsWeb: "https://web.localsend.org",
};

export const compare = {
  fr: {
    meta: { title: "Dualo, WhatsApp ou LocalSend : lequel choisir ?", description: "Ce que chaque app fait pour passer des fichiers entre ton téléphone et ton ordinateur, et ce que seul Dualo sait faire." },
    title: "Dualo, WhatsApp ou LocalSend ?",
    lead: "Les trois envoient un fichier du téléphone à l'ordinateur. La différence est dans tout le reste.",
    web: "/web", webCta: "Essayer dans le navigateur", download: "/telecharger", downloadCta: "Télécharger l'app",
    tableLabel: "Tableau de comparaison", words: { yes: "Oui", no: "Non", part: "En partie" },
    groups: [
      { name: "Passer des fichiers", rows: [
        { k: "Sans créer de compte", d: ["yes", "Un code à scanner"], w: ["no", "Compte WhatsApp ouvert depuis le téléphone"], l: ["yes", "Aucun compte"] },
        { k: "Photos en qualité d'origine", d: ["yes", "Toujours"], w: ["part", "Compressées en général, sauf envoyées comme document"], l: ["yes", "Toujours"] },
        { k: "Taille maximale", d: [null, "Aucune limite fixée"], w: [null, "2 Go par document"], l: [null, "Aucune limite annoncée"] },
        { k: "Sans Internet", d: ["yes", "L'app, sur ton Wi-Fi"], w: ["no", "Passe par Internet"], l: ["yes", "Sur ton Wi-Fi"] },
        { k: "Envoi chiffré", d: ["part", "Version web oui, app sur le Wi-Fi local pas encore"], w: ["yes", "De bout en bout"], l: ["yes", "HTTPS"] },
        { k: "Dans le navigateur", d: ["yes", "Dualo web"], w: ["yes", "WhatsApp Web"], l: ["yes", "LocalSend Web"] },
        { k: "Parcourir les dossiers du PC depuis le téléphone", d: ["yes", "Ceux que tu partages"], w: ["no", ""], l: ["no", ""] },
      ] },
      { name: "Se servir du PC", rows: [
        { k: "Piloter la souris et le clavier", d: ["yes", "Avec l'écran en direct"], w: ["no", ""], l: ["no", ""] },
        { k: "Téléphone comme webcam du PC", d: ["yes", "Windows 11"], w: ["no", ""], l: ["no", ""] },
        { k: "Volume, musique, veille, extinction", d: ["yes", ""], w: ["no", ""], l: ["no", ""] },
      ] },
      { name: "Où ça marche", rows: [
        { k: "Ordinateur", d: ["part", "Windows. Mac et Linux en bêta"], w: ["part", "Windows et Mac"], l: ["yes", "Windows, Mac et Linux"] },
        { k: "Téléphone", d: ["part", "Android et iPhone, par le navigateur"], w: ["yes", "Apps Android et iPhone"], l: ["yes", "Apps Android et iPhone"] },
        { k: "Écrire à d'autres personnes, partout", d: ["no", ""], w: ["yes", ""], l: ["no", ""] },
        { k: "Code ouvert", d: ["yes", "GPL-3.0"], w: ["no", ""], l: ["yes", "Apache 2.0"] },
      ] },
    ],
    versus: [
      { id: "whatsapp", title: "Dualo ou WhatsApp ?", text: "S'envoyer ses photos à soi-même sur WhatsApp marche, mais elles arrivent en général compressées et se perdent dans une discussion. Dualo les pose telles quelles dans un dossier de ton PC.",
        us: "Prends Dualo", usList: ["Tu veux tes photos et tes vidéos sans perte de qualité.", "Tu déplaces de gros fichiers, sans dépenser de données mobiles.", "Tu veux aussi voir et piloter ton PC."],
        them: "Garde WhatsApp", themList: ["Le fichier est pour quelqu'un d'autre.", "Tes deux appareils ne sont pas au même endroit."] },
      { id: "localsend", title: "Dualo ou LocalSend ?", text: "LocalSend est une très bonne app libre pour envoyer des fichiers, et elle existe déjà sur tous les systèmes. Dualo commence là où elle s'arrête : une fois reliés, le téléphone et le PC restent ensemble.",
        us: "Prends Dualo", usList: ["Tu veux ouvrir les dossiers du PC depuis le téléphone, pas seulement recevoir.", "Tu veux piloter le PC, ou te servir du téléphone comme webcam.", "Tu ne veux rien installer sur le téléphone."],
        them: "Garde LocalSend", themList: ["Tu es sur Mac ou Linux et tu veux une app déjà éprouvée.", "Tu envoies souvent des fichiers aux gens autour de toi.", "Tu veux un envoi chiffré même sur le Wi-Fi local."] },
    ],
    finalTitle: "Essaie avec un vrai fichier.", finalLead: "Ouvre Dualo web sur tes deux appareils. Rien à installer, aucun compte.",
    checked: "Vérifié le 24 décembre 2026 sur les pages officielles :", marks: "WhatsApp et LocalSend appartiennent à leurs propriétaires. Dualo n'est lié à aucun des deux.",
    sources: [["WhatsApp, envoi de médias", SRC.waMedia], ["WhatsApp, appareils connectés", SRC.waDevices], ["WhatsApp, chiffrement", SRC.waE2e], ["LocalSend, dépôt GitHub", SRC.ls], ["LocalSend Web", SRC.lsWeb]],
  },
  en: {
    meta: { title: "Dualo, WhatsApp or LocalSend: which one to pick?", description: "What each app does to move files between your phone and your computer, and what only Dualo can do." },
    title: "Dualo, WhatsApp or LocalSend?",
    lead: "All three send a file from the phone to the computer. The difference is everything else.",
    web: "/en/web", webCta: "Try it in the browser", download: "/en/download", downloadCta: "Download the app",
    tableLabel: "Comparison table", words: { yes: "Yes", no: "No", part: "Partly" },
    groups: [
      { name: "Moving files", rows: [
        { k: "No account needed", d: ["yes", "Just a code to scan"], w: ["no", "WhatsApp account, set up on the phone"], l: ["yes", "No account"] },
        { k: "Photos in original quality", d: ["yes", "Always"], w: ["part", "Usually compressed, unless sent as a document"], l: ["yes", "Always"] },
        { k: "Maximum size", d: [null, "No set limit"], w: [null, "2 GB per document"], l: [null, "No stated limit"] },
        { k: "Without internet", d: ["yes", "The app, on your Wi-Fi"], w: ["no", "Goes over the internet"], l: ["yes", "On your Wi-Fi"] },
        { k: "Encrypted transfer", d: ["part", "Web version yes, app on local Wi-Fi not yet"], w: ["yes", "End to end"], l: ["yes", "HTTPS"] },
        { k: "In the browser", d: ["yes", "Dualo web"], w: ["yes", "WhatsApp Web"], l: ["yes", "LocalSend Web"] },
        { k: "Browse the PC's folders from the phone", d: ["yes", "The ones you share"], w: ["no", ""], l: ["no", ""] },
      ] },
      { name: "Using the PC", rows: [
        { k: "Control the mouse and keyboard", d: ["yes", "With the live screen"], w: ["no", ""], l: ["no", ""] },
        { k: "Phone as the PC's webcam", d: ["yes", "Windows 11"], w: ["no", ""], l: ["no", ""] },
        { k: "Volume, music, sleep, shutdown", d: ["yes", ""], w: ["no", ""], l: ["no", ""] },
      ] },
      { name: "Where it runs", rows: [
        { k: "Computer", d: ["part", "Windows. Mac and Linux in beta"], w: ["part", "Windows and Mac"], l: ["yes", "Windows, Mac and Linux"] },
        { k: "Phone", d: ["part", "Android and iPhone, in the browser"], w: ["yes", "Android and iPhone apps"], l: ["yes", "Android and iPhone apps"] },
        { k: "Message other people, anywhere", d: ["no", ""], w: ["yes", ""], l: ["no", ""] },
        { k: "Open source", d: ["yes", "GPL-3.0"], w: ["no", ""], l: ["yes", "Apache 2.0"] },
      ] },
    ],
    versus: [
      { id: "whatsapp", title: "Dualo or WhatsApp?", text: "Sending photos to yourself on WhatsApp works, but they usually arrive compressed and get lost in a chat. Dualo puts them, untouched, in a folder on your PC.",
        us: "Pick Dualo", usList: ["You want your photos and videos with no quality loss.", "You move big files and don't want to spend mobile data.", "You also want to see and control your PC."],
        them: "Stay on WhatsApp", themList: ["The file is for someone else.", "Your two devices are not in the same place."] },
      { id: "localsend", title: "Dualo or LocalSend?", text: "LocalSend is a very good open source app for sending files, and it already runs on every system. Dualo starts where it stops: once linked, the phone and the PC stay together.",
        us: "Pick Dualo", usList: ["You want to open the PC's folders from the phone, not only receive files.", "You want to control the PC, or use the phone as a webcam.", "You don't want to install anything on the phone."],
        them: "Stay on LocalSend", themList: ["You're on Mac or Linux and want a proven app.", "You often send files to people around you.", "You want encrypted transfers even on local Wi-Fi."] },
    ],
    finalTitle: "Try it with a real file.", finalLead: "Open Dualo web on both devices. Nothing to install, no account.",
    checked: "Checked on 24 December 2026 on the official pages:", marks: "WhatsApp and LocalSend belong to their owners. Dualo is not affiliated with either.",
    sources: [["WhatsApp, sending media", SRC.waMedia], ["WhatsApp, linked devices", SRC.waDevices], ["WhatsApp, encryption", SRC.waE2e], ["LocalSend, GitHub repository", SRC.ls], ["LocalSend Web", SRC.lsWeb]],
  },
} satisfies Record<string, CompareText>;

/* Une page par concurrent, avec les mêmes faits que le grand tableau. */
export const compareOne = {
  fr: {
    whatsapp: { meta: { title: "Envoyer ses photos au PC sans WhatsApp · Dualo", description: "WhatsApp compresse tes photos et passe par Internet. Compare avec Dualo, qui les pose telles quelles sur ton PC, sans compte." }, title: "Dualo ou WhatsApp pour passer tes fichiers ?", lead: "WhatsApp est fait pour parler aux autres. Pour ton propre PC, il y a plus direct." },
    localsend: { meta: { title: "Dualo ou LocalSend : quelle alternative choisir ?", description: "LocalSend envoie des fichiers sur le Wi-Fi. Dualo ouvre aussi les dossiers du PC, le pilote et sert de webcam. Comparaison point par point." }, title: "Dualo ou LocalSend ?", lead: "Deux projets libres, sans compte. L'un envoie des fichiers, l'autre relie ton téléphone et ton PC." },
  },
  en: {
    whatsapp: { meta: { title: "Send photos to your PC without WhatsApp · Dualo", description: "WhatsApp compresses your photos and goes over the internet. Compare it with Dualo, which puts them untouched on your PC, no account." }, title: "Dualo or WhatsApp to move your files?", lead: "WhatsApp is made for talking to others. For your own PC, there is a shorter way." },
    localsend: { meta: { title: "Dualo or LocalSend: which alternative to pick?", description: "LocalSend sends files over Wi-Fi. Dualo also opens the PC's folders, controls it and works as a webcam. A point by point comparison." }, title: "Dualo or LocalSend?", lead: "Two open source projects, no account. One sends files, the other links your phone and your PC." },
  },
};

export type CompareText = {
  meta: { title: string; description: string }; title: string; lead: string; web: string; webCta: string; download: string; downloadCta: string; tableLabel: string;
  words: Record<Mark, string>; groups: { name: string; rows: { k: string; d: Cell; w: Cell; l: Cell }[] }[];
  versus: { id: string; title: string; text: string; us: string; usList: string[]; them: string; themList: string[] }[];
  finalTitle: string; finalLead: string; checked: string; marks: string; sources: string[][];
};
