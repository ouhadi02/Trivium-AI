# Interface de Trivium AI

React 19, TypeScript, Vite et Tailwind. L'interface parle seulement à `platform_api` : elle ne calcule ni écart ni verdict.

## Démarrer

`scripts\demarrer.ps1`, à la racine, lance toute la plateforme et l'interface sur <http://localhost:5173>.
Pour travailler sur l'interface seule, quand les services tournent déjà :

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

Vite transmet `/api` et `/auth` au port 8003. Ne jamais préfixer un secret par `VITE_` : il serait visible dans le navigateur.

## Où se trouve quoi

| Fichier | Rôle |
| :--- | :--- |
| `src/Connected.tsx` | Adresses, connexion, menus par rôle, tableau de bord, dossiers, journal |
| `src/states.ts` | Les quatre situations d'un dossier et leur explication en mots simples |
| `src/Case.tsx`, `Checks.tsx`, `controls.ts` | Un dossier : le verdict, les quatre étapes, puis chaque écart avec sa preuve |
| `src/Parcours.tsx`, `Reading.tsx`, `ReviewPanel.tsx` | Étapes suivies, lecture d'une pièce, décision |
| `src/Assistant.tsx` | Questions sur les dossiers et les contrats, avec leurs preuves |
| `src/Quality.tsx` | Mesures de l'IA, lues dans `evaluation/results` |
| `src/Insights.tsx` | Synthèses du tableau de bord : montants, écarts, lecture des pièces, export pour un tableur |
| `src/Scene.tsx` | Les trois pièces animées : lecture, cadre sur la valeur, fil entre les valeurs qui se contredisent |
| `src/Landing.tsx`, `Film.tsx` | Présentation, et le film que le défilement fait avancer ([comment il est fait](./film/README.md)) |
| `src/style.css` | Toutes les couleurs et tous les styles |
| `src/api/http.ts` | Tous les appels à la plateforme |
| `src/api/schemas.ts`, `src/data/demo.json` | Générés par `scripts/build_demo_data.py` |

## Principes de l'interface

- Chaque écran répond à une seule question. Le tableau de bord : que faire maintenant ? Le dossier : peut-on payer, et pourquoi ?
- Quatre situations, toujours dans le même ordre : à contester, à vérifier, à traiter, prêt à approuver.
- Un dossier avance en quatre étapes : pièces, contrôle, rapport et courrier, décision.
- Les écarts d'abord, avec la valeur imprimée, le calcul et l'article du contrat. Ce qui concorde est replié.
- Le rouge signale un écart, l'ambre un doute, le vert ce qui concorde. L'or désigne l'action principale. La couleur double toujours un mot.
- Une animation montre toujours une preuve : la page lue, la valeur trouvée, l'écart entre deux pièces. Elle se joue une fois, peut se revoir, et disparaît si la personne préfère moins de mouvement.

## Règles suivies

- Une valeur absente s'affiche « Non disponible ». Elle n'est jamais remplacée par zéro.
- Un total ne mélange pas deux devises.
- Les résultats de la présentation viennent des réponses enregistrées des services. Seuls les trois curseurs recalculent, avec les seuils du contrat de démonstration.
- Les polices sont embarquées : aucune requête ne part vers un autre site.

## Vérifier

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
```

`npm run build` contrôle aussi les types. Refaire les données de la présentation, depuis la racine :

```powershell
doc_service\.venv\Scripts\python.exe -B frontend/scripts/build_demo_data.py
```
