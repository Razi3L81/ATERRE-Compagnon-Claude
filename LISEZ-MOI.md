# ATERRE Compagnon 1.2 — guide pas à pas

Application Windows (Tauri v2) reliée à https://creazi3l.com/sc-aterre :
Loot · Wikelo's Emporium · Loaners · Verse Time (complet, hors-ligne) · Timers & HUD (overlay) · Prix des vaisseaux · L'agence.

## 1. Installer le plugin WordPress (une seule fois)
1. Zippe le dossier `wordpress/aterre-app-bridge/` (le dossier lui-même doit être à la racine du zip).
2. WordPress → Extensions → Ajouter → Téléverser → active **ATERRE – App Bridge**.
3. Réglages → **ATERRE Compagnon** : coche les modules envoyés à l'app (Loot, Wikelo, Trade Route, SC Miner…), renomme-les, change leur ordre ou ajoute une page web / un lien.
4. Test : ouvre `https://creazi3l.com/sc-aterre/wp-json/aterre/v1/app-config` dans ton navigateur : tu dois voir ton code de parrainage et le calage du hangar.

## 2. Compiler l'application
Dans PowerShell, dans ce dossier :
```
npm install
npm run tauri build
```
Les installeurs apparaissent dans `src-tauri\target\release\bundle\msi\` et `...\nsis\`.
Pour tester sans installer : `npm run tauri dev`.

## 3. Utiliser l'app
- **Trade Route** : module natif (plugin « ATERRE - TRADE ROUTE » actif + token UEX renseigné sur le site). **SC Miner** : page scminer.rocks dans l'app (bouton « Ouvrir dans le navigateur » si le site refuse l'affichage intégré).
- **Menu** : il vient du site (Réglages → ATERRE Compagnon). Chaque utilisateur peut masquer des modules dans ⚙ Réglages → Général.
- **Loot** : recherche, catégories, fiche détaillée au clic, onglet Localisations (système → planète → lune → lieu).
- **Wikelo** : mêmes onglets/filtres que le site, bouton SCDB = fiche Loot de l'objet.
  Pour synchroniser avec ton compte : « Se connecter au compte ATERRE » → identifiant WordPress + *mot de passe d'application*
  (WordPress → Utilisateurs → Profil → Mots de passe d'application). Il est rangé dans le Gestionnaire d'identification Windows.
- **Timers & HUD** : « Récupérer le calage du site » pour le Hangar exécutif.
- **HUD (overlay)** : lance Star Citizen en **Fenêtré sans bordure** (pas en plein écran exclusif).
  Par défaut `Alt+Maj+A` affiche/masque, `Alt+Maj+L` bascule les clics traversants, `Alt+Maj+M` active le mode « déplacer ».
  Tout est modifiable dans ⚙ Réglages → « HUD & raccourcis » : raccourcis, position libre (glisser-déposer ou coins), taille, opacité.
- **Fermeture** : ⚙ Réglages → Général : « réduire dans la zone de notification » (icône près de l'horloge, l'app reste active) ou « quitter complètement ».
- **Site ATERRE** : à chaque lancement l'app interroge le site ; si un plugin est installé ou mis à jour, ses données locales sont rafraîchies (⚙ Réglages → Site ATERRE).

## Dépannage
- *401 sur la synchro Wikelo* : certains hébergeurs suppriment l'en-tête Authorization. Ajoute dans `.htaccess`, avant `# BEGIN WordPress` :
  `RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]` (la synchro exige HTTPS).
- *Catégories ou liste des lieux vides* : le plugin App Bridge n'est pas actif.
- *Textures VerseTime* : l'app embarque les textures standard ; les textures HD (150 Mo) ne sont pas incluses.

## Licences
Le dossier `public/versetime/` est VerseTime de dydrmr (GPL-3.0, voir `public/versetime/LICENSE`), embarqué avec ses données. Le code de parrainage y a été remplacé par le tien.
