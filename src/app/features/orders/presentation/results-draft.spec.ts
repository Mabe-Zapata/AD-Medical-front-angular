import { clearResultsDraft, readResultsDraft, writeResultsDraft } from './results-draft';

const ORDER = 'orden-1';

describe('results draft', () => {
  beforeEach(() => sessionStorage.clear());

  it('keeps every test of the draft, of one order, and gives it back as it was written', () => {
    const draft = {
      orderId: ORDER,
      sections: [
        { detailId: 'd1', rows: [{ analyteId: 'a1', value: '13,5', unit: 'g/dL' }] },
        { detailId: 'd2', rows: [{ analyteId: 'a2', value: '98', unit: 'mg/dL' }] },
      ],
    };

    expect(writeResultsDraft(draft)).toBe(true);
    expect(readResultsDraft(ORDER)).toEqual(draft);
    expect(readResultsDraft('otra-orden')).toBeNull();
  });

  it('clearing the draft leaves nothing to restore', () => {
    writeResultsDraft({ orderId: ORDER, sections: [] });

    clearResultsDraft(ORDER);

    expect(readResultsDraft(ORDER)).toBeNull();
  });

  it('a draft that cannot be written is reported, not hidden', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });

    expect(writeResultsDraft({ orderId: ORDER, sections: [] })).toBe(false);
    expect(readResultsDraft(ORDER)).toBeNull();
    vi.restoreAllMocks();
  });
});
