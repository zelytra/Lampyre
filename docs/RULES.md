# Lampyre : les règles

Lampyre est un jeu coopératif pour 1 à 6 joueurs. Une équipe de **4 à 6 explorateurs** descend dans
un gouffre, et le câble du monte-charge rompt derrière elle. Trouvez l'autre sortie, le **puits de
lumière**, et rejoignez-la tous avant que les lampes ne meurent.

Ce document décrit ce que fait le moteur (`backend/crates/engine`). S'ils se contredisent, le code
a raison : corrigez le document dans le même changement.

## L'équipe

| Joueurs | Explorateurs |
|---|---|
| 1 | 4 à 6, au choix |
| 2 ou 3 | 2 chacun |
| 4 à 6 | 1 chacun |

Chaque explorateur a **3 points de vie**, et le garde du corps **5**.

## Le gouffre

Le plateau est fait de salles carrées, découvertes une à une. La pile en compte **64, plus la
sortie**, mélangée aux 5 dernières : elle est donc toujours parmi les **6 dernières salles**.

| Salle | Nombre | Particularité |
|---|---|---|
| Galerie | 16 | aucune ; 3 d'entre elles sont des culs-de-sac |
| Bassin | 8 | une crue l'inonde, pour toute la partie |
| Champignonnière | 8 | dangereuse quand les spores volent |
| Faille | 12 | s'effondre sur 2 des 6 faces du dé, gravées dans la salle |
| Tanière | 8 | un rôdeur peut en sortir |
| Rétrécissement | 3 | on y entre en se faufilant, jamais en marchant |
| Corniche | 3 | une paroi à pic : on ne passe pas de l'autre côté sans corde |
| Chute | 3 | une pente glissante : on la descend dès qu'on y entre, on ne la remonte pas sans corde |
| Terrain accidenté | 3 | un jet de dé en entrant, ou 1 point de vie perdu |
| Puits de lumière | 1 | la sortie : plus rien ne peut y atteindre personne |

On passe d'une salle à l'autre quand leurs deux côtés sont ouverts, jamais en diagonale. Le
monte-charge, au départ, est ouvert des quatre côtés. Une corniche se pose toujours
au pied de sa paroi et une chute en haut de sa pente, vues de la salle où l'on se tient. On peut
toujours ressortir par où l'on est entré, sauf d'une chute prise par le haut.

## Le jet de dé

Un jet réussit sur **4 ou plus**, avec un dé à 6 faces. Ceux du leader réussissent dès **3**.

## Une manche

1. **Actions.** Chaque explorateur debout joue son tour, l'un après l'autre.
2. **Rôdeurs.** Chaque rôdeur avance d'une salle.
3. **Danger.** Une carte est tirée et résolue. Elle reste affichée toute la manche suivante.
4. L'explorateur suivant ouvre la manche d'après.

## Le tour d'un explorateur

Vous avez **2 actions**.

| Action | Coût | Effet |
|---|---|---|
| Révéler | 1 | vous tirez une salle, vous la posez, et restez où vous êtes |
| Explorer | 1 | comme révéler, mais vous entrez dans la salle dès qu'elle est posée, rétrécissement compris |
| Avancer | 1 | une salle reliée, ni inondée, ni éboulée, ni rétrécissement |
| Courir | 2 | jusqu'à 3 salles d'affilée, aux mêmes conditions |
| Nager | 2 | entrer dans un bassin inondé |
| Se faufiler | 2 | entrer dans un rétrécissement |
| Soigner | 2 | 1 point de vie, à vous ou à un équipier de la même salle ; il se relève s'il était à terre |
| Déblayer | 2 | un éboulis, sur votre salle ou une salle reliée |
| Fixer une corde | 2 | sur une corniche ou une chute, si le jet de dé réussit |
| Se cacher | 2 | si le jet réussit, aucun rôdeur ne vous vise de la manche ; à la troisième manche de suite, c'est assuré |
| Se dépasser | 0 | 1 action de plus, une fois par tour ; à la fin du tour, 1 point de vie perdu si le jet rate |

Les explorateurs ont aussi des actions à eux : voir [leur tableau](#les-huit-explorateurs).

Révéler ou explorer se décide **avant** de tirer. La salle tirée se pose ensuite sur n'importe quelle
sortie libre de la salle où vous êtes, dans n'importe quel sens qui la relie. Seule limite : elle ne
peut pas boucher le dernier passage vers l'inconnu. Une salle qui n'a aucune place possible est
écartée, et la suivante est tirée.

## Les dangers

| Carte | Effet |
|---|---|
| Secousse | chaque explorateur debout lance le dé : 1 point de vie perdu si le jet rate |
| Crue | tous les bassins s'inondent ; 1 point de vie perdu dans chacun d'eux |
| Spores | 2 points de vie perdus dans une champignonnière ; jusqu'à la prochaine carte, y entrer coûte autant |
| Éboulement | un dé est lancé : les failles qui portent sa face s'effondrent ; 3 points de vie perdus dessous |
| Rôde | les rôdeurs avancent d'une salle, puis un de plus sort d'une tanière |
| Nuit noire | toujours la dernière : voir plus bas |

Une carte **×2** s'applique deux fois de suite. Une rôde ×2 fait avancer les rôdeurs deux fois, puis
en fait sortir deux.

On peut quitter une salle éboulée, mais pas y entrer avant de l'avoir déblayée.

**La nuit noire.** Quand le paquet est vide, les lampes meurent. À la fin de cette manche et de
toutes les suivantes, chaque explorateur hors de la sortie, debout ou à terre, lance le dé. S'il
rate, le gouffre l'emporte.

## Les rôdeurs

- Un rôdeur va vers l'explorateur debout **le plus proche**, à **7 salles** au plus. À égalité, c'est
  le premier dans l'ordre du tableau des explorateurs, plus bas.
- Seules les parois l'arrêtent : ni l'eau, ni les éboulis, ni les corniches.
- Partager la salle d'un rôdeur fait perdre **tous ses points de vie**, sauf à l'éclaireur.
- Il ne vise ni l'éclaireur, ni un explorateur à terre, caché, sous l'eau ou sur la sortie. Sans personne à viser, il s'en va.
- Un nouveau rôdeur sort de la tanière libre la plus proche d'une proie, à 7 salles au plus ; sinon il
  ne sort pas. Il n'y en a jamais plus de **3** à la fois.

## À terre, et la fin

Sans point de vie, un explorateur est à terre : il ne joue plus et perd son talent, tant qu'un équipier ne
l'a pas soigné. S'il tombe pendant son tour, le reste du tour est perdu.

La partie s'arrête quand plus personne n'est debout dans le gouffre : les autres sont sur la sortie,
à terre, ou emportés. On compte alors ceux qui manquent à l'appel.

| Absents | Résultat |
|---|---|
| 0 | médaille d'or |
| 1 | médaille d'argent |
| 2 | médaille de bronze |
| 3 ou plus | défaite |

## Difficulté

La difficulté choisit les cartes mélangées. On n'en garde ensuite, sans les regarder, que le nombre
qui correspond à la taille de l'équipe : c'est le nombre de manches avant la nuit noire.

| | Tranquille | Soutenue | Impitoyable |
|---|---|---|---|
| Cartes pour 4 explorateurs | 22 | 20 | 18 |
| Cartes pour 5 explorateurs | 19 | 17 | 15 |
| Cartes pour 6 explorateurs | 17 | 15 | 13 |
| Secousses mélangées | 4 | 4 | 3 |
| Crues | 6 | 5 | 3 |
| Spores | 6 | 4 | 3 |
| Éboulements | 6 | 5 | 3 |
| Rôdes | 3 | 3 | 3 |
| Cartes ×2, en plus | aucune | 1 par danger | 1 par danger |

Tous les nombres du jeu sont dans `backend/crates/engine/rules.json`. Certains sont aussi cités ici et
dans les textes de l'interface (`webapp/src/i18n/locales`) : corrigez-les dans le même changement.

Ces valeurs se règlent en mesurant : `cargo run --release --example balance` joue des centaines de
parties en suivant les conseils du jeu, et affiche comment elles finissent.

## Les huit explorateurs

Dans l'ordre où les rôdeurs les préfèrent, à distance égale : c'est le rang écrit sur leur carte.

| Rôle | Coût | Talent |
|---|---|---|
| Plongeur | 2 | plonge dans le bassin où il se trouve, inondé ou non, et disparaît du plateau ; à son tour suivant, il refait surface dans le bassin découvert de son choix, et c'est sa seule action |
| | | entre dans un bassin inondé en marchant, et la crue ne le blesse pas |
| Éclaireur | 0 | écarte la salle qu'il vient de tirer, et doit alors poser la suivante ; 3 fois par partie |
| | | un rôdeur ne le vise pas, et ne le blesse pas dans sa salle |
| Géologue | 1 | déblaie un éboulis, sur sa salle ou une salle voisine, même à travers une paroi |
| | | garde une salle en réserve, face visible : à chaque tirage, il pose l'une ou l'autre |
| Ingénieur | 2 | perce une paroi de sa salle, pour toute la partie, ce qui provoque aussitôt un éboulement ; 3 fois par partie |
| | | un éboulement ne lui coûte que 1 point de vie |
| Grimpeur | 1 | fixe une corde, sans lancer le dé |
| | | entre en marchant dans un rétrécissement ou une salle éboulée |
| Médecin | 1 | soigne un équipier de sa salle |
| | 1 | fonce : 2 salles d'affilée, aux mêmes conditions que courir |
| Garde du corps | 1 | chasse un rôdeur d'une salle voisine, même à travers une paroi |
| | | dans sa salle, secousses, crues, spores et éboulements ne coûtent rien à ses équipiers ; il a 5 points de vie |
| Leader | 1 | donne un ordre, une fois par tour : un équipier debout joue aussitôt une action de coût 1, ou la laisse passer |
| | | ses jets de dé réussissent dès 3 |

Un explorateur sous l'eau ne craint ni rôdeur ni danger, sauf la nuit noire : il y lance le dé comme
les autres.
