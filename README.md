# ImpôtsFrance — Calculateur légal (CGI / LF 2026), Fiches de paie & Aide 2042

Application web locale (100 % confidentielle) pour :
- **Importer vos fiches de paie PDF** (bulletin clarifié français : Silae, PayFit, ADP, Sage, Cegid, Fonction publique…) et extraire automatiquement le net imposable, le cumul annuel, le prélèvement à la source (PAS), le taux PAS et les heures supplémentaires exonérées.
- **Calculer votre impôt sur le revenu selon la légalité française (Loi de Finances 2026)** : barème progressif, quotient familial & plafonnement (1 807 € / demi-part, 4 262 € parent isolé case T), abattement 10 % (509 € – 14 555 €) vs frais réels (barème kilométrique 2026 + majoration +20 % électrique), décote, réductions (dons Coluche 75 % jusqu’à 2 000 €, dons 66 %, scolarité), crédits d’impôt (emploi à domicile, garde d’enfants, cotisations syndicales, plafonnement des niches 10 000 €), CEHR, CDHR, seuil de mise en recouvrement (61 €) et étalement légal en 4 mensualités (> 300 €).
- **Déterminer le solde exact à payer (ou le remboursement attendu) l’année suivante (N+1)** après déduction du prélèvement à la source déjà versé.
- **Vous guider dans la déclaration 2042** (cases pré-calculées copiables en 1 clic, checklist personnalisée, calendrier fiscal, impression PDF / export JSON).
- **Rester à jour des dernières nouveautés du Gouvernement français** grâce à une synchronisation directe avec les flux officiels (`service-public.gouv.fr`, `economie.gouv.fr`) et un éditeur de barème pour intégrer les futures Lois de Finances.

## Lancer l'application

```bash
npm install
npm run dev
```

L'interface est accessible sur **http://localhost:5173** (API locale sur `http://localhost:3001`).

## Build de production & tests

```bash
npm test
npm run build
npm start
```
