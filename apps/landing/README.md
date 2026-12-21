# Landing de Dualo

Site de présentation de Dualo, prévu pour `dualo.lyrad.dev` (Next.js, déployé sur Vercel).

- Français à la racine (`src/app/(fr)`), anglais sur `/en` (`src/app/(en)`).
- Tous les textes sont dans `src/content/fr.ts` et `src/content/en.ts`.
- Liens de téléchargement : `src/lib/links.ts`. Remplace `OWNER` par le compte GitHub qui porte le dépôt public `dualo-releases`.
- Les appareils et les démos sont dessinés en code (`src/components/devices.tsx`, `HeroDemo.tsx`, `FeatureDemo.tsx`).
- Les captures de l'interface (`public/shots/`) sont prises sur l'interface réelle, avec le nom du PC et le nom d'utilisateur remplacés par « Bureau d'Alex » et « Alex ».

```powershell
npm install
npm run dev
```
