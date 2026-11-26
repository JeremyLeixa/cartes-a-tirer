# Cartes à tirer — design court

## Pourquoi

Remplacer les cartes imprimées en cours : évènements tirés pendant un cas d'étude, éléments tirés au hasard en début d'activité. Le tirage se fait sur le téléphone de Jérémy (ou projeté). Chaque étudiant ou groupe repart uniquement avec la carte qu'il a tirée.

## Ce que ça fait

1. **Créer un jeu** : un nom, un nombre de cartes, puis un champ texte par carte. Le nombre reste modifiable (ajout / suppression de cartes).
2. **Tirer** : les cartes s'affichent face cachée, mélangées. Un toucher retourne la carte en plein écran : texte + QR code.
3. **Récupérer sa carte** : l'étudiant scanne le QR. Il arrive sur une page qui n'affiche que sa carte, avec un bouton « Me l'envoyer par mail » (ouvre son appli mail, texte prérempli).
4. **Suite du tirage** : une carte tirée reste marquée comme tirée (pas de doublon). Un bouton « Remélanger » remet tout face cachée dans un nouvel ordre.
5. **Réutiliser** : les jeux sont enregistrés sur le téléphone, avec une liste pour les rouvrir, dupliquer ou supprimer.

## Hors périmètre (pour l'instant)

- Habillage graphique des cartes et carte en image : étape suivante, une fois le reste posé.
- Tirage par chaque étudiant sur son propre téléphone.
- Comptes, serveur, base de données, liste d'adresses d'étudiants.

## Ce qui serait un échec

- Un étudiant peut voir les autres cartes depuis ce qu'il reçoit.
- Jérémy doit taper des adresses mail en plein cours.
- L'ordre des cartes à l'écran laisse deviner leur contenu.

## Approches

- **Retenue — page web statique, carte encodée dans le QR.** Le QR contient l'adresse de l'appli suivie du texte de la carte (dans le fragment `#`, qui n'est jamais envoyé au serveur). Aucun serveur, aucun compte ; l'étudiant ne reçoit matériellement que sa carte. Contrainte : l'appli doit être en ligne à une adresse publique pour que le scan fonctionne.
- **Écartée — QR contenant le texte brut.** Aucun hébergement nécessaire, mais l'affichage dépend du lecteur QR de chaque téléphone, pas de bouton mail, et pas de carte en image possible plus tard.
- **Écartée — serveur qui distribue les cartes (Supabase).** Utile seulement si chacun tire sur son téléphone ; hors périmètre.

## Choix techniques (les miens, à corriger si besoin)

- Un seul dossier, HTML / CSS / JS sans framework ni étape de build. Générateur de QR embarqué dans le projet (pas de dépendance réseau).
- Installable sur l'écran d'accueil et utilisable hors ligne côté formateur.
- Jeux stockés dans le stockage local du navigateur ; export / import d'un jeu en fichier pour ne pas dépendre d'un seul téléphone.
- Texte d'une carte limité à environ 500 caractères, pour que le QR reste lisible à la caméra.
- Hébergement statique sur GitHub Pages (dépôt public : le code ne contient aucun contenu de cours, les jeux restent sur le téléphone). Mise en ligne sur feu vert.
- La même page sert au formateur et à l'étudiant : sans fragment, elle ouvre l'atelier ; avec un fragment de carte, elle n'affiche que la carte.
