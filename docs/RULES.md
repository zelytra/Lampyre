# Lampyre : les règles

Lampyre est un jeu coopératif pour 1 à 6 joueurs. Votre équipe descend dans un gouffre qui dévore
la lumière, et le câble du monte-charge a rompu derrière elle. Trouvez l'autre sortie, le **puits de
lumière**, et remontez avant que le gouffre ne se referme.

Ce document décrit ce que fait le moteur (`backend/crates/engine`). S'ils se contredisent, le code
a raison : corrigez le document dans le même changement.

## Le gouffre

Le plateau est fait de salles carrées, découvertes une à une. La pile en compte **64**, et le puits
de lumière se cache toujours parmi les **5 dernières**.

| Salle | Nombre | Ce qu'on y risque |
|---|---|---|
| Galerie | 24 | rien |
| Bassin | 12 | la crue |
| Faille | 11 | la secousse |
| Champignonnière | 7 | les spores, jusque dans les salles reliées |
| Tanière | 5 | un rôdeur peut en sortir |
| Foyer | 4 | rien, une fois rallumé |
| Puits de lumière | 1 | rien : c'est la sortie |

On passe d'une salle à l'autre quand leurs deux côtés sont ouverts. Le monte-charge, au départ, est
ouvert des quatre côtés.

## La règle à retenir

> **Une case éclairée résiste au gouffre.** Quand un danger la frappe, la lanterne s'éteint à la
> place, et retourne dans la réserve de l'équipe.

Le monte-charge, le puits de lumière et les foyers rallumés sont sûrs en permanence.

## Le tour d'un explorateur

Vous avez **2 actions**. Une fois par tour, vous pouvez brûler une dose d'huile commune pour en
gagner une troisième.

| Action | Coût | Condition |
|---|---|---|
| Avancer | 1 (2 si la case est inondée) | un passage ouvert, pas d'éboulis |
| Courir | 2 | 3 cases d'affilée, sans éboulis, sans eau (sauf la Sourcière) et sans rôdeur |
| Révéler | 1 | une sortie libre ; vous tirez une salle, vous la posez, et restez où vous êtes |
| Explorer | 1 | comme révéler, mais vous entrez dans la salle dès qu'elle est posée |
| Poser une lanterne | 1 | il en reste, la case n'est ni éclairée, ni inondée, ni éboulée, sans rôdeur |
| Reprendre une lanterne | 1 | la case porte une lanterne |
| Allumer un foyer | 2 | être sur le foyer, sans rôdeur |
| Déblayer | 2 | un éboulis sur votre case ou une case reliée |
| Secourir | 1 | un équipier blessé ou à terre sur votre case : +2 souffles |
| Se reposer | 2 | une case éclairée ou sûre : +1 souffle |
| Remonter | 0 | être dans le puits de lumière |

Révéler ou explorer se décide **avant** de tirer. La salle tirée se pose ensuite sur n'importe quelle
sortie libre de la salle où vous êtes, dans n'importe quel sens qui la relie. Seule limite : elle ne
peut pas boucher le dernier passage vers l'inconnu. Si la salle du dessus n'a aucune place possible,
c'est la suivante qui est tirée.

Entrer sur la case d'un rôdeur coûte 1 souffle. Un foyer rallumé est un abri pour le reste de la
partie : rien ne peut y frapper, et l'on peut s'y reposer.

## Le gouffre répond

À la fin de votre tour, une carte **écho** est tirée. Elle frappe les salles situées à **2 cases ou
moins** de vous : l'endroit où vous vous arrêtez compte autant que ce que vous faites.

| Écho | Effet |
|---|---|
| Silence | les eaux se retirent partout |
| Crue | les bassins proches sont inondés ; -1 souffle à qui s'y trouve |
| Secousse | les failles proches s'éboulent ; -2 souffles à qui s'y trouve |
| Spores | les champignonnières proches crachent ; -1 souffle sur place et dans les salles reliées |
| Rôde | un rôdeur sort d'une tanière libre, puis les autres avancent de 2 cases vers la proie la plus proche |
| Courant d'air | l'équipe perd une dose d'huile, ou vous perdez 1 souffle s'il n'y en a plus |

La carte reste visible jusqu'à la suivante. Le nombre de cartes restantes est public, leur contenu
ne l'est pas. Quand le paquet est vide, une **veille** s'achève : les échos sont mélangés à nouveau,
avec une rôde de plus. À la fin de la dernière veille, le gouffre se referme.

## Souffle, victoire, défaite

Chaque explorateur a 6 souffles (5 en descente impitoyable). À zéro, il est à terre et ne joue plus
tant qu'un équipier ne le secourt pas.

- **Victoire** : tous ceux qui tenaient debout sont remontés par le puits de lumière. Ceux restés à
  terre sont perdus.
- **Défaite** : plus personne ne tient debout, ou le gouffre se referme, sans que personne soit
  remonté.

## Difficulté

| | Tranquille | Soutenue | Impitoyable |
|---|---|---|---|
| Souffle | 6 | 6 | 5 |
| Veilles (+1 par paire de joueurs) | 3 | 3 | 3 |
| Doses d'huile | 8 | 6 | 5 |
| Lanternes | 10 | 7 | 7 |
| Silences dans le paquet (+1 par paire de joueurs) | 7 | 3 | 4 |
| Rôdes dans le paquet | 3 | 4 | 5 |

Tous les nombres du jeu sont dans `backend/crates/engine/rules.json`. Certains sont aussi cités ici et
dans les textes de l'interface (`webapp/src/i18n/locales`) : corrigez-les dans le même changement.

Ces valeurs se règlent en mesurant : `cargo run --release --example balance` joue des centaines de
parties en suivant les conseils du jeu, et affiche comment elles finissent.

## Les six explorateurs

| Rôle | Talent |
|---|---|
| Allumeuse | sa première lanterne posée à chaque tour est gratuite |
| Arpenteur | tire deux salles au lieu d'une, et choisit ; l'autre retourne dans la pile, au-dessus des 5 dernières |
| Sourcière | traverse les cases inondées sans surcoût, et la crue ne la blesse pas |
| Charpentier | déblaie pour 1 action, et peut étayer une faille (1) : elle ne s'éboulera plus |
| Herboriste | secourt de 3 souffles, et ne craint pas les spores |
| Siffleur | étourdit un rôdeur à 3 cases ou moins (1) : il rate sa prochaine sortie |
