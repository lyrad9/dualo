# Politique de signature du code

Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

> Statut : demande à déposer auprès de SignPath Foundation. Tant qu'elle n'est pas acceptée, les installeurs de Dualo ne sont pas signés.

## Ce qui est signé

L'installeur Windows de Dualo (`Dualo_<version>_x64-setup.exe`) et le programme `dualo.exe`, compilés automatiquement par GitHub Actions à partir du code de ce dépôt. Aucun binaire compilé ailleurs n'est signé.

## Rôles

| Rôle | Personne |
|---|---|
| Auteur et relecteur (committers, reviewers) | [@lyrad9](https://github.com/lyrad9) |
| Approbation des signatures (approvers) | [@lyrad9](https://github.com/lyrad9) |

Chaque membre utilise l'authentification à deux facteurs sur GitHub et sur SignPath.

## Confidentialité

Dualo ne transmet aucune donnée à un serveur de Dualo : le PC et le téléphone communiquent directement sur le réseau local. Les seules connexions vers Internet sont celles que l'utilisateur active lui-même (par exemple l'accès hors du domicile via un tunnel Cloudflare, ou le serveur Expo pour l'app mobile en développement).
