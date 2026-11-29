import { TestBed } from '@angular/core/testing';

import { Proposal } from '../../domain/entities/orders';
import { ShadowReport } from '../../domain/entities/shadow';
import { ProposalViewComponent } from './proposal-view';

const PROPOSAL: Proposal = {
  id: 'pr-1',
  orderId: 'o-1',
  status: 'PENDIENTE',
  summary: 'Se evaluó 1 resultado.',
  notice: 'Preliminar',
  engineVersion: 'e5',
  decision: null,
  medicalConclusion: null,
  findings: [],
};

function render(diagnostics: ShadowReport | null, notice: string | null = null): HTMLElement {
  const fixture = TestBed.createComponent(ProposalViewComponent);
  fixture.componentRef.setInput('proposal', PROPOSAL);
  fixture.componentRef.setInput('diagnostics', diagnostics);
  fixture.componentRef.setInput('diagnosticsNotice', notice);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('ProposalViewComponent diagnoses', () => {
  it('names a diagnosis the readings support, with its cutoff', () => {
    const el = render({
      findings: [
        {
          key: 'ANEMIA',
          category: 'ANEMIA_LEVE',
          cutoff: { value: 120, unit: 'g/L' },
          reason: null,
          source: 'OMS 2024',
          notice: null,
        },
      ],
    });

    expect(el.textContent).toContain('Anemia leve');
    expect(el.textContent).toContain('120 g/L');
    expect(el.textContent).not.toContain('Sin hallazgos con los resultados disponibles');
  });

  it('says there are no findings, and gives the reason of each diagnosis it could not evaluate', () => {
    const el = render({
      findings: [
        {
          key: 'ANEMIA',
          category: 'NO_EVALUABLE',
          cutoff: null,
          reason: 'falta el sexo del paciente',
          source: null,
          notice: null,
        },
        { key: 'DIABETES', category: 'SIN_EVIDENCIA_DIABETES', cutoff: null, reason: null, source: null, notice: null },
      ],
    });

    expect(el.textContent).toContain('Sin hallazgos con los resultados disponibles');
    expect(el.textContent).toContain('falta el sexo del paciente');
  });

  it('shows the notice, and no reading, when the diagnoses cannot be calculated', () => {
    const el = render(null, 'No pudimos calcular los diagnósticos de esta orden.');

    expect(el.textContent).toContain('No pudimos calcular los diagnósticos de esta orden.');
    expect(el.textContent).not.toContain('Sin hallazgos con los resultados disponibles');
  });
});
