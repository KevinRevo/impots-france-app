import { describe, it, expect } from 'vitest';
import { parseFrenchPayslipText, parseFrenchNumber } from '../server/payslipParser.js';

describe('Parseur de fiches de paie françaises', () => {
  it('parse correctement les nombres au format français', () => {
    expect(parseFrenchNumber('3 245,67')).toBe(3245.67);
    expect(parseFrenchNumber('12.450,00 €')).toBe(12450);
    expect(parseFrenchNumber('-189,50')).toBe(-189.5);
  });

  it('extrait les champs clés d’un bulletin de paie clarifié (type Silae / PayFit)', () => {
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
});
