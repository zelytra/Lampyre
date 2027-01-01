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

Chaque explorateur a **3 souffles**.

## Le gouffre

Le plateau est fait de salles carrées, découvertes une à une. La pile en compte **64, plus la
sortie**, mélangée aux 5 dernières : elle est donc toujours parmi les **6 dernières salles**.

| Salle | Nombre | Particularité |
|---|---|---|
| Galerie | 16 | aucune |
| Bassin | 8 | une crue l'inonde, pour toute la partie |
| Champignonnière | 8 | dangereuse quand les spores volent |
| Faille | 12 | s'effondre sur 2 des 6 faces du dé, gravées dans la salle |
| Tanière | 8 | un rôdeur peut en sortir |
| Étroiture | 3 | on y entre en se faufilant, jamais en marchant |
| Ressaut | 3 | on ne passe pas de l'autre côté sans corde |
| Toboggan | 3 | on le descend librement, on ne le remonte pas sans corde |
| Chaos | 3 | un jet de dé en entrant, ou 1 souffle perdu |
| Puits de lumière | 1 | la sortie : plus rien ne peut y atteindre personne |

On passe d'une salle à l'autre quand leurs deux côtés sont ouverts, jamais en diagonale. Le
monte-charge, au départ, est ouvert des quatre côtés. Un ressaut et un toboggan se posent toujours
en descente, vus de la salle où l'on se tient. On peut toujours ressortir par où l'on est entré.

## Le jet de dé

Un jet réussit sur **4 ou plus**, avec un dé à 6 faces.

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
| Explorer | 1 | comme révéler, mais vous entrez dans la salle dès qu'elle est posée, étroiture comprise |
| Avancer | 1 | une salle reliée, ni inondée, ni éboulée, ni étroiture |
| Courir | 2 | jusqu'à 3 salles d'affilée, aux mêmes conditions |
| Nager | 2 | entrer dans un bassin inondé |
| Se faufiler | 2 | entrer dans une étroiture |
| Soigner | 2 | 1 souffle, à vous ou à un équipier de la même salle ; il se relève s'il était à terre |
| Déblayer | 2 | un éboulis, sur votre salle ou une salle reliée |
| Fixer une corde | 2 | sur un ressaut ou un toboggan, si le jet de dé réussit |
| Se cacher | 2 | si le jet réussit, aucun rôdeur ne vous vise de la manche ; à la troisième manche de suite, c'est assuré |
| Se dépasser | 0 | 1 action de plus, une fois par tour ; à la fin du tour, 1 souffle perdu si le jet rate |

Révéler ou explorer se décide **avant** de tirer. La salle tirée se pose ensuite sur n'importe quelle
sortie libre de la salle où vous êtes, dans n'importe quel sens qui la relie. Seule limite : elle ne
peut pas boucher le dernier passage vers l'inconnu. Une salle qui n'a aucune place possible est
écartée, et la suivante est tirée.

## Les dangers

| Carte | Effet |
|---|---|
| Secousse | chaque explorateur debout lance le dé : 1 souffle perdu si le jet rate |
| Crue | tous les bassins s'inondent ; 1 souffle perdu dans chacun d'eux |
| Spores | 2 souffles perdus dans une champignonnière ; jusqu'à la prochaine carte, y entrer coûte autant |
| Éboulement | un dé est lancé : les failles qui portent sa face s'effondrent ; 3 souffles perdus dessous |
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
- Seules les parois l'arrêtent : ni l'eau, ni les éboulis, ni les ressauts.
- Partager la salle d'un rôdeur fait perdre **tous ses souffles**.
- Il ne vise ni un explorateur à terre, ni un explorateur caché, ni un explorateur sur la sortie.
  Sans personne à viser, il s'en va.
- Un nouveau rôdeur sort de la tanière libre la plus proche d'une proie, à 7 salles au plus ; sinon il
  ne sort pas. Il n'y en a jamais plus de **3** à la fois.

## À terre, et la fin

Sans souffle, un explorateur est à terre : il ne joue plus et perd son talent, tant qu'un équipier ne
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

## Les six explorateurs

Dans l'ordre où les rôdeurs les préfèrent, à distance égale.

| Rôle | Talent |
|---|---|
| Allumeuse | dans sa salle, un jet de dé réussit dès 3 |
| Arpenteur | garde une salle en réserve, face visible : à chaque tirage, il pose l'une ou l'autre ; déblaie pour 1 action, même à travers une paroi |
| Sourcière | nage pour 1 action, et la crue ne la blesse pas |
| Charpentier | porte 3 charges : chacune perce une paroi de sa salle, pour 2 actions et pour toute la partie |
| Herboriste | rend 2 souffles au lieu d'un, et ne craint pas les spores |
| Siffleur | étourdit un rôdeur à 3 cases ou moins, pour 1 action : il ne bouge plus de la manche |
