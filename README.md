# D2R Item Scoring

Évalue un objet de Diablo II Resurrected à partir de texte ou d’une capture en français ou en anglais. La note sur 100 estime l’utilité des bonus reconnus pour le profil choisi. Les poids sont des choix de conception de cette application. Ils ne donnent ni une valeur d’échange ni un classement officiel.

## Essayer

1. Ouvrir `index.html` dans un navigateur moderne. Garder `rating.js`, `scoring.js`, `tooltip.js`, `app.js` et `style.css` dans le même dossier.
2. Choisir **Corps à corps**, **Lanceur de sorts**, **Lancer d’armes** ou **Arc et arbalète**.
3. Coller une capture avec ⌘V ou Ctrl+V, déposer une image ou saisir un bonus par ligne. Inclure le type et les dégâts de l’arme si possible. **Voir un exemple** remplit le formulaire sans charger le moteur de lecture.
4. Vérifier l’**emplacement** et les valeurs lues. L’en-tête sert à identifier l’emplacement et la plage de dégâts. Si la détection échoue, sélectionner l’emplacement à la main. Le barème général reste disponible.
5. Ouvrir **Mon personnage** pour préciser la classe, les paliers de vitesse et les résistances sans l’objet. Les réglages sont facultatifs.
6. Cliquer sur **Garder pour comparer** et charger un autre objet. La référence garde ses propres valeurs. Un changement de profil ou de personnage recalcule les deux notes. **Effacer** retire l’objet courant, **Retirer** supprime la référence. Le rechargement de la page vide cette mémoire locale.

## Barème

| Note | Appréciation |
|---|---|
| De 0 à moins de 25 | Faible |
| De 25 à moins de 50 | Correct |
| De 50 à moins de 80 | Bon |
| De 80 à 100 | Excellent |

Le **poids** est le maximum de points qu’un bonus peut apporter. Le **repère** indique la valeur qui donne ce maximum pour cet emplacement. Cocher **Voir les repères** sous le tableau pour les afficher. Pour une ligne ordinaire, le calcul est `poids × min(1, valeur utile / repère)`. Les points sont arrondis au dixième par ligne, puis additionnés. La note est plafonnée à 100 et le total initial reste visible en cas de dépassement.

Sur un anneau, 40 points de vie ont un poids de 25. Un bonus de 20 points de vie apporte donc 12,5 points. Sur une ceinture, la même vie se compare au repère de 60 et au poids de 28. Les repères ne sont pas des limites de génération d’objets.

| Exemple, emplacement général | Corps à corps | Sorts |
|---|---:|---:|
| +2 à toutes les compétences | 22 | 32 |
| +6 au mana | 0,2 | 0,5 |
| +80 % de défense améliorée | 1,6 | 1,2 |
| +10 % au feu, sans plafonnement | 3 | 3 |
| +10 % à toutes les résistances, sans plafonnement | 12 | 12 |
| +20 % de vitesse d’attaque, sans palier renseigné | 22 | 0 |
| +20 % de vitesse de lancement, sans palier renseigné | 0 | 26 |

Les 27 catégories de bonus, les repères généraux et les exceptions par emplacement sont définis dans [rating.js](rating.js). Le tableau montre aussi les bonus reconnus de poids nul. La note ne tient pas compte du niveau du personnage. Un objet pratique au début de la partie peut obtenir une note basse.

### Compétences, attaques et résistances

- Les compétences de classe sont supposées utilisables quand la classe reste libre. Le choix de la classe écarte les restrictions reconnues qui ne correspondent pas. Si plusieurs lignes sont présentes, seul le plus haut bonus compatible compte. La [maîtrise du lancer](https://classic.battle.net/diablo2exp/items/normal/throw.shtml) ne contribue qu’au profil de lancer. Les compétences d’arc demandent le profil d’arc.
- Le score d’attaque général en points est prioritaire sur le pourcentage. Un bonus contre les démons ou les morts-vivants reste visible et ne compte pas dans l’évaluation générale. Le résultat ne dépend donc plus de l’ordre de ces deux lignes.
- Une résistance globale s’applique au feu, au froid, à la foudre et au poison. Le calcul mesure le gain effectif de chaque élément après combinaison des bonus. Le plafond est de 75 % par défaut, réglable séparément jusqu’à 95 %. [Règles de résistance de Blizzard](https://classic.battle.net/diablo2exp/basics/resistances.shtml)
- Saisir si possible les valeurs non plafonnées, après les pénalités de difficulté et sans l’objet. Une augmentation du plafond peut rendre un excédent utile. Les pénalités élémentaires reconnues sur l’objet diminuent la contribution totale des résistances, avec un minimum de zéro. Une réduction des résistances ennemies ne pénalise pas le porteur.

### Paliers

**Sorts (FCR)** · Choisir la classe et renseigner la vitesse sans l’objet, même si elle vaut zéro. Le prochain palier est alors calculé automatiquement. Les valeurs sont celles des formes humaines. L’option **Sorcière · Foudre / Chaîne d’éclairs** a sa propre table. Par exemple, avec 95 % et un anneau à 10 %, la sorcière standard franchit 105 %. Pour Foudre, elle reste sous 117 %. Un objectif saisi à la main est prioritaire. [Tableaux de vitesse de lancement](https://d2r.guide/)

**Attaques (IAS)** · Le palier dépend notamment de la classe, de l’arme et de la compétence. Saisir le total hors objet et le prochain palier correspondant à l’attaque utilisée. Pour comparer des armes différentes, préférer les cadences finales respectives. [Mécanique des paliers](https://d2r.org/tools/breakpoints) et [calculateur de vitesse](https://warren1001.github.io/IAS_Calculator/)

Sans palier connu, la note est proportionnelle au bonus. Avec un palier, l’objet doit le franchir pour obtenir des points. Le franchissement débloque 60 % du poids, puis les 40 % restants dépendent de la fraction du repère atteinte. Cette répartition est un choix de notation. Un palier déjà atteint avant d’équiper l’objet ne donne aucun point supplémentaire.

### Armes

La plage physique de l’arme donne les dégâts moyens par coup. Saisir **Attaques/s** pour utiliser la moyenne multipliée par la cadence finale. Les mentions « rapide » et « très rapide » ne suffisent pas pour en déduire une cadence. Les données de lancer et de mêlée sont séparées. Une famille d’armes reconnue et incompatible avec l’attaque choisie est signalée **Hors profil**.

Le calcul utilise les dégâts affichés de l’arme une seule fois. Il exclut alors les pourcentages de dégâts augmentés et les dégâts physiques déjà intégrés à sa plage. Le modificateur fixe `Damage +X` est ajouté à la moyenne, comme sur Grief. Quand la cadence finale est connue, la vitesse d’attaque ne rapporte pas de points séparés. [Calcul des dégâts sur arme](https://d2runewizard.com/articles/mechanics/damage-calculation) et [modificateur Damage +](https://www.theamazonbasin.com/wiki/index.php/Damage_%2B)

Sans plage physique, seuls les bonus sont évalués. Une plage de dégâts ajoutés utilise sa moyenne. Si les bonus aux dégâts minimum et maximum sont sur des lignes distinctes, chacun contribue pour moitié. Par exemple, +2 au minimum et +6 au maximum ajoutent en moyenne 4 dégâts. Les éléments sont évalués séparément. La cadence ne multiplie pas le poison. L’indication par seconde couvre la composante physique de l’arme avant les compétences, les chances de toucher et les défenses adverses.

## Quatre exemples

Notes sans classe, résistances initiales à zéro, aucun palier ni cadence renseignés.

| Objet | Emplacement | Corps à corps | Sorts | Lancer | Arc |
|---|---|---:|---:|---:|---:|
| [Stone Buckle](tests/fixtures/stone-buckle.png) | Ceinture | 7 | 5 | 7 | 7 |
| Howltusk | Casque | 4,9 | 2,5 | 30,9 | 5,9 |
| Bone Rend | Arme | 16,3 | 3,3 | Hors profil | Hors profil |
| Hellplague | Arme | 31,7 | 25,3 | Hors profil | Hors profil |

- **Stone Buckle** donne en mêlée 3,6 points de résistance à la foudre, 1,5 de force, 1,3 de score d’attaque, 0,5 de défense améliorée et 0,1 d’endurance. L’infobulle contient +15 au score d’attaque et +8 d’endurance.
- **Howltusk** conserve les sept effets reconnus. En mêlée, les +5 en dextérité donnent 3,3 points et les +80 % de défense améliorée donnent 1,6 point. La récupération de mana selon les dégâts subis ne gonfle pas la réserve de mana.
- **Bone Rend** conserve les treize effets. Les 14 à 48 dégâts à deux mains donnent 31 en moyenne. Les +61 % de dégâts augmentés y sont déjà inclus. Les +32 au score d’attaque général comptent, les +50 contre les morts-vivants restent indiqués à part. Une capture limitée aux lignes bleues demande de préciser **Arme** et la plage physique pour obtenir la même note.
- **Hellplague** conserve les six effets de la capture testée. Les dégâts physiques affichés de 7 à 35 donnent une moyenne de 21 et incluent déjà les +75 % de dégâts augmentés. La lecture distingue les +2 aux compétences de feu, les 25 à 75 dégâts de feu, les 28 à 56 dégâts de poison sur 6 secondes et les deux vols à 5 %. Le vol de mana reste visible hors barème. Les valeurs proviennent de la capture, même si d’autres exemplaires de cette épée ont des dégâts différents.

## Lecture et limites

La lecture d’image s’effectue localement dans le navigateur. Tesseract.js 5.1.1, le moteur WebAssembly et les données de langue anglaises et françaises sont chargés à la demande depuis jsDelivr. L’application n’envoie pas la capture à un serveur. La saisie manuelle fonctionne hors ligne.

Le navigateur cherche les lignes de bonus, les agrandit et redresse les photos légèrement inclinées ou tournées. Deux lectures à des tailles ou contrastes différents peuvent être départagées par une troisième. Le choix est indépendant du profil. L’en-tête est traité séparément pour empêcher les prérequis, la durabilité ou le texte autour de la capture d’ajouter des points. Sur les infobulles courtes, le cadrage se resserre si l’inventaire est trop lumineux. Si cette lecture échoue, l’application recherche aussi le type de l’objet dans le texte principal.

Sur une petite infobulle, l’application peut isoler les lignes de bonus et les relire à plusieurs contrastes. Deux de ces lectures doivent s’accorder sur les bonus avant de remplacer le résultat initial. Les contrôles de forme aident à distinguer les chiffres 3 et 8, 5 et 6 et à compter les 1 et les 0 consécutifs. Pour les armes de lancer, vérifier les deux plages de dégâts, en main et au lancer.

Si une image réunit plusieurs infobulles, recadrer chaque objet séparément. Lorsque l’application détecte plusieurs groupes distincts, elle demande un recadrage et laisse la note vide. Sur une fiche de catalogue, une plage comme `+(180–220) %` indique plusieurs jets possibles. La lecture la signale et laisse ce bonus de côté. En revanche, `Ajoute 1 à 50 points de dégâts de foudre` décrit les dégâts d’un même objet.

**Agrandir la zone de lecture**, **Détails de lecture** et **Lignes à vérifier** aident à comparer les résultats à l’image. Plusieurs lectures peuvent faire la même erreur. Vérifier les chiffres, la classe et l’emplacement. Pour une plage de valeurs possibles sur une fiche de catalogue, entrer le jet exact.

La majorité des catégories gardent la première valeur reconnue. Le calcul ne simule pas toutes les restrictions d’équipement, les synergies, les déclenchements de sorts, les effets conditionnels ou les malus. Les effets hors barème restent visibles lorsqu’ils sont reconnus. Un texte tronqué ou une formulation inconnue peut produire une note partielle.

## Vérification

Avec Node.js 20 ou plus récent, lancer `npm test` sans installation. La suite vérifie le calcul, les seuils, les cas limites de lecture et les notes attendues sur les quatre profils. Les [100 références publiques](tests/series.json), les [9 cas particuliers](tests/special.json) et le [lot complémentaire](tests/extra.json) incluent des transcriptions simplifiées pour rejouer le barème hors ligne. Les champs `expected` conservent les valeurs brutes du relevé. Les transcriptions précisent entre autres les éléments des résistances, les bornes des dégâts et les unités.

Pour les tests en navigateur, installer Playwright et ses deux moteurs.

```sh
npm ci
npx playwright install chromium webkit
npm run test:ui
npm run test:ocr
```

Le test d’interface est hors ligne. Il couvre la comparaison, les paliers, le changement de classe, les plafonds, l’effacement, les désaccords de lecture et la mise en page jusqu’à 320 pixels. Le test d’image nécessite Internet pour le moteur. Il lit Stone Buckle seul puis dans un cadre plus large, et des images générées avec les bonus de Howltusk, Bone Rend et Hellplague. Les captures originales de la hache et de l’épée peuvent être fournies localement, ensemble ou séparément.

```sh
D2R_BONE_REND=/chemin/vers/bone-rend.png D2R_HELLPLAGUE=/chemin/vers/hellplague.png npm run test:ocr
```

### Rejouer les captures publiques

```sh
npm run test:series -- --download
npm run test:series -- --webkit
npm run test:series -- --special --download
npm run test:series -- --special --webkit
npm run test:series -- --extra --download
npm run test:series -- --extra --webkit
```

Les images de tiers restent hors du dépôt. Le téléchargement est facultatif. Les URL publiques peuvent expirer. Les fichiers sont vérifiés par leur empreinte SHA-256, puis réutilisés depuis `tests/.cache/`. Un fichier absent ou modifié compte comme non vérifié et fait échouer la commande. Pour choisir une copie locale ou un sous-ensemble, utiliser par exemple la commande suivante.

```sh
npm run test:series -- --images /chemin/vers/mes-captures jht0.jpg finalh0.png extra14.png
```

Le lot principal comporte 26 infobulles en français et 74 en anglais. Pour chaque capture, le test laisse l’emplacement en mode automatique et les champs de dégâts vides. Il compare les 436 valeurs brutes, les détails utiles au calcul, les notes et les tableaux affichés. Un emplacement attendu ou une plage physique manquante ou erronée suffit à faire échouer le contrôle. Les neuf cas particuliers couvrent les images sans bonus, les planches de plusieurs objets, les valeurs variables et un véritable 6.

Le lot complémentaire couvre 36 captures de jeu, deux fiches de catalogue et trois montages issus d’une série de 182 images publiques. Il teste notamment les compétences en français, les bonus contre des cibles particulières, les photos et les armes de lancer. Pour ces objets, la vérification hors ligne utilise directement l’en-tête transcrit pour retrouver l’emplacement, les dégâts et les plages variables.

Ces images servent à suivre les régressions. Elles ont été sélectionnées pendant le développement. Le taux de réussite sur ces cas ne prédit ni la qualité d’une future lecture ni la valeur réelle d’un équipement.
