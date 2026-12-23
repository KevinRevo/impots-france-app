import { describe, it, expect } from 'vitest';
import { parseFrenchPayslipText, parseFrenchNumber } from '../shared/payslipParser.js';
import { parseFrenchTaxNoticeText } from '../shared/taxNoticeParser.js';

describe('Parseur de fiches de paie françaises (multi-logiciels)', () => {
  it('parse correctement les nombres au format français', () => {
    expect(parseFrenchNumber('3 245,67')).toBe(3245.67);
    expect(parseFrenchNumber('12.450,00 €')).toBe(12450);
    expect(parseFrenchNumber('-189,50')).toBe(-189.5);
  });

  it('extrait les champs clés d’un bulletin Silae / PayFit', () => {
    const sampleText = `
      BULLETIN DE PAIE
      Période : 01/11/2026 au 30/11/2026
      Salarié : DUPONT Jean
      Total Brut                              3 850,00
      Net à payer avant impôt sur le revenu   3 012,40
      Net imposable                           3 120,50     34 325,50
      Impôt sur le revenu prélevé à la source 3 120,50   8,50 %    265,24   2 917,64
      Heures supplémentaires exonérées          145,00
      Net payé en euros                       2 747,16
    `;

    const parsed = parseFrenchPayslipText(sampleText, {
      declarant: 1,
      fileName: 'bulletin_2026_11.pdf',
    });

    expect(parsed.confidence).toBe('high');
    expect(parsed.entry.month).toBe(11);
    expect(parsed.entry.year).toBe(2026);
    expect(parsed.entry.grossSalary).toBe(3850);
    expect(parsed.entry.netImposable).toBe(3120.5);
    expect(parsed.entry.cumulNetImposable).toBe(34325.5);
    expect(parsed.entry.pasRate).toBe(8.5);
    expect(parsed.entry.pasWithheld).toBe(265.24);
    expect(parsed.entry.cumulPasWithheld).toBe(2917.64);
    expect(parsed.entry.exemptOvertime).toBe(145);
    expect(parsed.entry.netPaid).toBe(2747.16);
  });

  it('extrait les champs clés d’un bulletin Fonction publique (ENSAP)', () => {
    const ensapText = `
      BULLETIN DE PAYE — Décembre 2025
      Rémunération brute                      2 890,00
      Montant net imposable                   2 410,20
      Cumul net imposable                    28 922,40
      Prélèvement à la source — Taux personnalisé 4,80 %   115,69
      Cumul prélèvement à la source           1 388,28
      Net à payer au salarié                  2 294,51
    `;

    const parsed = parseFrenchPayslipText(ensapText, {
      declarant: 1,
      fileName: 'ensap_2025_12.pdf',
    });

    expect(parsed.confidence).toBe('high');
    expect(parsed.entry.month).toBe(12);
    expect(parsed.entry.year).toBe(2025);
    expect(parsed.entry.netImposable).toBe(2410.2);
    expect(parsed.entry.cumulNetImposable).toBe(28922.4);
    expect(parsed.entry.pasRate).toBe(4.8);
    expect(parsed.entry.pasWithheld).toBe(115.69);
    expect(parsed.entry.cumulPasWithheld).toBe(1388.28);
  });

  it('extrait les champs d’un bulletin ADP / Sage avec taux PAS sur une ligne dédiée', () => {
    const adpText = `
      BULLETIN DE SALAIRE — Mars 2026
      Salaire brut                            4 200,00
      Revenu net imposable                    3 380,00
      Taux non personnalisé : 9,00 %
      Net payé en euros                       3 075,80
    `;

    const parsed = parseFrenchPayslipText(adpText, { declarant: 2, fileName: 'adp_03_2026.pdf' });

    expect(parsed.entry.declarant).toBe(2);
    expect(parsed.entry.month).toBe(3);
    expect(parsed.entry.year).toBe(2026);
    expect(parsed.entry.netImposable).toBe(3380);
    expect(parsed.entry.pasRate).toBe(9);
    expect(parsed.entry.pasWithheld).toBe(304.2); // Estimé automatiquement via taux × net imposable
  });

  it('extrait le NET FISCAL et le PAS sur un bulletin ADP à colonnes séparées sans virgule (sans confondre avec le Montant Net Social)', () => {
    const adpSplitText = `
      BULLETIN DE PAIE
      DATE DE PAIEMENT : 30 AVRIL 2026
      PERIODE D'EMPLOI DU : 01 AVRIL 2026
      AU : 30 AVRIL 2026
      DU 01-03-2026 AU 31-03-2026
      MONTANT NET SOCIAL 3180 97
      NET A PAYER AVANT IMPOT SUR LE REVENU 3072 07
      PRELEVEMENT A LA SOURCE 341 21 5236 31
      TOTAL VERSE EMPLOYEUR 6948 56 99816 91
      NET FISCAL 3312 72 50838 04
      IMPOT SUR LE REVENU PRELEVE 331272 10300 34121-
    `;

    const parsed = parseFrenchPayslipText(adpSplitText, {
      declarant: 1,
      fileName: 'Payslip_2026-04-29.pdf',
    });

    expect(parsed.confidence).toBe('high');
    expect(parsed.entry.month).toBe(4);
    expect(parsed.entry.year).toBe(2026);
    expect(parsed.entry.netImposable).toBe(3312.72);
    expect(parsed.entry.cumulNetImposable).toBe(50838.04);
    expect(parsed.entry.pasRate).toBe(10.3);
    expect(parsed.entry.pasWithheld).toBe(341.21);
    expect(parsed.entry.cumulPasWithheld).toBe(5236.31);
    expect(parsed.rawTextPreview).toContain('NET FISCAL');
  });
});

describe('Parseur d’avis d’impôt sur le revenu (PDF DGFiP)', () => {
  it('extrait le RFR, le nombre de parts, le taux PAS et le plafond PER', () => {
    const noticeText = `
      DIRECTION GÉNÉRALE DES FINANCES PUBLIQUES
      AVIS D'IMPÔT 2026 sur les revenus de l'année 2025
      Nombre de parts : 2,50
      Revenu imposable : 54 120
      Revenu fiscal de référence : 58 420
      Total de l'impôt sur le revenu net : 4 185
      Retenue à la source déjà prélevée : 3 910
      Somme qu'il vous reste à payer : 275
      Taux de prélèvement à la source du foyer : 6,4 %
      PLAFOND ÉPARGNE RETRAITE
      Plafond total pour les cotisations versées en 2026 : 14 250   9 810
    `;

    const parsed = parseFrenchTaxNoticeText(noticeText);
    expect(parsed.incomeYear).toBe(2025);
    expect(parsed.parts).toBe(2.5);
    expect(parsed.revenuImposable).toBe(54120);
    expect(parsed.rfr).toBe(58420);
    expect(parsed.impotNetReel).toBe(4185);
    expect(parsed.pasPreleveReel).toBe(3910);
    expect(parsed.soldeReel).toBe(275);
    expect(parsed.pasRate).toBe(6.4);
    expect(parsed.perCeilingD1).toBe(14250);
    expect(parsed.perCeilingD2).toBe(9810);
  });
});
