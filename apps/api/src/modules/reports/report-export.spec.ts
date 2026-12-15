import { toCsv, toPdf } from './report-export';

describe('Report Export (CSV & PDF)', () => {
  it('generates UTF-8 BOM CSV with escaping and formula-injection protection', () => {
    const buf = toCsv([
      {
        heading: 'Summary',
        headers: ['Name', 'Formula', 'Note'],
        rows: [['Sardines, 155g', '=CMD()', 'He said "ok"']],
      },
    ]);
    const text = buf.toString('utf8');
    expect(text.startsWith('\uFEFFSummary')).toBe(true);
    expect(text).toContain('"Sardines, 155g",\'=CMD(),"He said ""ok"""');
  });

  it('generates a valid multi-section PDF 1.4 buffer with xref and EOF', () => {
    const buf = toPdf({
      title: 'Daily Sales Report',
      subtitle: 'Date: 2026-12-15',
      summary: [['Net Sales', '₱1,250.00']],
      sections: [
        {
          heading: 'By Method',
          headers: ['Method', 'Total'],
          rows: [['CASH', 'PHP 1,250.00']],
        },
      ],
    });
    const text = buf.toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('Daily Sales Report');
    expect(text).toContain('PHP 1,250.00');
    expect(text).toContain('xref');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});
