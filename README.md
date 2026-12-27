# D2R Item Scoring

Évalue les bonus d’un objet de Diablo II Resurrected à partir de texte ou d’une capture en français ou en anglais.

## Utilisation

1. Ouvrir `index.html` dans un navigateur moderne en gardant `app.js`, `scoring.js`, `tooltip.js` et `style.css` dans le même dossier. Aucune installation requise.
2. Choisir **Corps à corps** ou **Lanceur de sorts**.
3. Coller une capture avec ⌘V ou Ctrl+V, déposer une image, ou saisir un bonus par ligne. Préférer une infobulle par image. Recadrer si plusieurs objets apparaissent.
4. Vérifier les chiffres et les bonus reconnus dans le tableau. La saisie et le changement de profil recalculent immédiatement le score. **Détails de lecture** conserve le texte reconnu avant correction.
5. Pour essayer sans capture, cliquer sur **Voir un exemple** lorsque le formulaire est vide. Pour tester la lecture réelle, déposer [l’infobulle Stone Buckle](tests/fixtures/stone-buckle.png) dans l’application.

## Exemple Stone Buckle

| Bonus | Valeur | Corps à corps | Lanceur de sorts |
|---|---:|---:|---:|
| Score d’attaque | +15 | 30 | 0 |
| Défense améliorée | +24 % | 48 | 24 |
| Force | +2 | 12 | 0 |
| Endurance maximale | +8 | 8 | 4 |
| Résistance à la foudre | +8 % | 80 | 96 |
| **Total** | | **178** | **124** |

Dans cette police, le 5 a un trait horizontal en haut. Comparer le dernier chiffre de +15 avec le 5 des 25 points de force requis et le 6 de la durabilité maximale de 16. Ces deux repères figurent aussi dans le [tableau des ceintures de Blizzard](https://classic.battle.net/diablo2exp/items/normal/belts.shtml). Un +16 saisi manuellement reste à +16 et donne 180 points en mêlée.

Les dégâts renvoyés et le rayon lumineux apparaissent dans **Effets hors barème**. Les prérequis, la durabilité et la défense de base sont exclus du calcul.

## Exemple Howltusk

Sur l’infobulle testée, les sept effets sont reconnus. Trois entrent dans le tableau.

| Bonus | Valeur | Corps à corps | Lanceur de sorts |
|---|---:|---:|---:|
| Défense améliorée | +80 % | 160 | 80 |
| Dextérité | +5 | 20 | 0 |
| Maîtrise du lancer | +2 | 24 | 30 |
| **Total** | | **204** | **110** |

Le calcul applique le coefficient des compétences à la [Maîtrise du lancer](https://classic.battle.net/diablo2exp/skills/barbarian-combatmasteries.shtml). L’avantage en jeu dépend de l’utilisation d’armes de lancer. Les valeurs proviennent du texte lu, indépendamment du nom du casque.

Le détail hors barème affiche la fuite du monstre touché (25 %), le recul, la réduction des dégâts magiques (2) et la récupération de mana selon les dégâts subis (35 %). Ces deux derniers effets n’augmentent ni la réduction des dégâts physiques ni la réserve de mana.

## Exemple Bone Rend

Sur la capture testée, l’infobulle de la grande hache contient treize lignes bleues. Sept entrent dans le tableau. Les dégâts élémentaires utilisent le minimum de chaque plage.

| Bonus | Valeur | Corps à corps | Lanceur de sorts |
|---|---:|---:|---:|
| Dégâts augmentés | +61 % | 488 | 0 |
| Score d’attaque contre les morts-vivants | +50 | 100 | 0 |
| Réduction des dégâts | 7 | 84 | 42 |
| Vol de vie | 3 % | 30 | 0 |
| Dégâts de froid | 3 à 14 | 6 | 12 |
| Dégâts de foudre | 1 à 8 | 2 | 4 |
| Dégâts de feu | 1 à 4 | 2 | 4 |
| **Total** | | **712** | **62** |

Le barème conserve le premier bonus au score d’attaque. Une note précise que les +50 contre les morts-vivants comptent et que le +32 général est exclu. L’ordre de ces deux lignes influence donc le résultat. Les dégâts contre les morts-vivants (175 %), le vol de mana (3 %), la réduction des dégâts magiques (2), le recul et les trois châsses restent visibles hors barème.

## Interprétation

Chaque ligne vaut la valeur détectée multipliée par le poids du profil. Les coefficients et les seuils sont définis dans `scoring.js`. Les bonus de poids nul restent visibles. Le calcul retient le premier bonus reconnu de chaque catégorie et le minimum des plages de dégâts. Il additionne les résistances élémentaires et compte une seule fois la résistance globale.

Si un catalogue indique plusieurs valeurs possibles, par exemple 150 à 200 % de dégâts améliorés, vérifier les **valeurs variables** et saisir la valeur de l’objet. Les plafonds de résistance, les points de défense fixes et les effets sans coefficient ne rapportent aucun point. Les bonus qui dépendent de la cible peuvent être comptés à leur valeur affichée. Un avertissement le précise lorsqu’une condition est reconnue.

Ce score indicatif ne modélise ni les paliers, ni les synergies, ni la valeur marchande. Les pénalités ne sont pas déduites. Les formulations inconnues, les lignes coupées et les erreurs de lecture peuvent changer le résultat. Comparer des objets du même emplacement et vérifier les valeurs avant toute décision.

## Reconnaissance d’image

Le navigateur repère les lignes de bonus, sélectionne la zone à lire et agrandit le texte. Il peut aussi redresser une photo légèrement inclinée ou tournée de côté. La lecture standard reste disponible si la détection échoue.

Deux lectures de la zone sélectionnée sont comparées à des tailles ou contrastes différents. L’application peut privilégier une lecture plus complète ou en demander une troisième pour départager les chiffres. Le choix reste indépendant du profil. **Agrandir la zone de lecture** permet de vérifier les nombres. **Détails de lecture** donne les textes bruts et les bonus retenus.

Lorsque chaque ligne de l’image correspond à une ligne de texte, **Lignes à vérifier** signale les effets que l’application n’a pas compris. Cliquer sur une ligne sélectionne son texte dans l’éditeur. Le score et la liste se mettent à jour pendant la correction.

Pour les longs blocs peu contrastés en police classique, l’application isole les lignes bleues de l’inventaire et les compare à deux échelles. Elle examine la forme des chiffres pour distinguer le 3 du 8 et le 5 du 6. Ces corrections visuelles ne s’appliquent pas aux valeurs numériques saisies au clavier. Une alerte signale les chiffres ambigus et les écarts entre lectures. Plusieurs lectures peuvent faire la même erreur. Recadrer sans changer la résolution aide à préserver la forme des chiffres.

Le navigateur charge Tesseract.js 5.1.1 à la demande depuis jsDelivr, avec le moteur WebAssembly et les données de langue anglaises et françaises. La reconnaissance s’exécute localement. L’application n’envoie pas la capture à un serveur. Prévoir une connexion pour le téléchargement des ressources. La saisie manuelle fonctionne hors ligne.

## Vérification

Avec Node.js 20 ou plus récent, lancer `npm test` depuis la racine du dépôt. Aucune dépendance à installer. Les tests appellent le même calcul que la page et couvrent les 27 catégories de bonus pour les deux profils.

Pour tester la lecture d’images avec accès Internet, exécuter les commandes suivantes depuis le dossier du projet.

```sh
npm ci
npx playwright install chromium webkit
npm run test:ocr
```

Dans Chromium et WebKit, le test importe le PNG de Stone Buckle seul et dans un cadre de 1 080 × 850 pixels. Il vérifie les cinq lignes, les deux effets hors barème, le changement de profil et les modifications manuelles de l’endurance et du score d’attaque. Il génère aussi des images des sept lignes de Howltusk et des treize lignes de Bone Rend pour vérifier les deux scores, la correction d’une ligne mal lue et l’affichage sur écran étroit. Playwright n’est utilisé que pour les tests.

Pour rejouer le test avec la capture originale de Bone Rend (313 × 466 pixels), préciser son chemin local. Le test vérifie alors les treize lignes reconnues, y compris les bornes supérieures des plages de dégâts. Le PNG reste en dehors du dépôt.

```sh
D2R_BONE_REND=/chemin/vers/bone-rend.png npm run test:ocr
```

Pour vérifier la lecture dans le navigateur, importer une image contenant les trois lignes suivantes.

```text
+16 à la force
+26 à la vie
Résistance au feu +8%
```

Le profil corps à corps donne 254 points (96 + 78 + 80). Le lanceur de sorts donne 200 points (0 + 104 + 96). Vérifier aussi qu’un effacement ou une saisie pendant la lecture empêche l’ancien résultat de remplacer le nouveau texte.

### Rejouer les tests sur 100 captures publiques

[Le fichier de référence](tests/series.json) donne la page source, l’adresse de chaque image, son empreinte SHA-256, les bonus relevés à la main et les scores des deux profils. Les images de tiers restent hors du dépôt. Après l’installation de Playwright décrite plus haut, ces commandes lancent les vérifications.

```sh
npm run test:series -- --download
npm run test:series -- --webkit
```

La première commande télécharge les fichiers manquants dans `tests/.cache/` et lance Chromium. La seconde relit les mêmes fichiers avec WebKit. Une image absente, modifiée ou indisponible est comptée comme non vérifiée et la commande renvoie un code d’erreur. Les annonces en ligne peuvent expirer. Un écart est signalé même si les deux scores concordent par hasard.

Pour tester seulement quelques objets ou utiliser une copie locale du jeu de données, préciser les fichiers ou le dossier.

```sh
npm run test:series -- --download jht0.jpg finalh0.png extra14.png
npm run test:series -- --images /chemin/vers/mes-captures --webkit
```

Le corpus comprend 26 infobulles en français et 74 en anglais. Le contrôle porte sur 436 valeurs réparties entre les catégories du barème. Une résistance globale et la somme de plusieurs résistances élémentaires sont toutes deux évaluées dans la catégorie des résistances. Le nom de l’objet et les effets hors barème sont exclus de ce décompte.

Le dernier lot de dix captures anglaises a donné neuf lectures exactes sur dix dans chaque navigateur avant la dernière correction. Le niveau du sort Life Tap sur [Exile](https://i.imgur.com/HFEi0cI.png) avait ajouté cinq points de vie fictifs. Après correction, les deux navigateurs ont retrouvé les valeurs des 100 captures et leurs scores. Les images constituent désormais des tests de régression. Le résultat ne prédit pas la précision sur de nouvelles captures.

### Cas particuliers

Les neuf images de [cette série séparée](tests/special.json) vérifient les illustrations sans bonus, les planches de plusieurs objets, les valeurs variables et la lecture d’un véritable 6. Les trois planches doivent déclencher une demande de recadrage. Les deux illustrations sans statistiques doivent laisser le score vide.

```sh
npm run test:series -- --special --download
npm run test:series -- --special --webkit
```
