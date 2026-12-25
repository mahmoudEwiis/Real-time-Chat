import { PartnerReceiptStore } from './partner-receipt.store';

describe('PartnerReceiptStore', () => {
  it('knows what happened to a message', () => {
    const store = new PartnerReceiptStore();
    expect(store.statusOf('chat', 1)).toBe('sent');

    store.advance('chat', { deliveredNumber: 2, readNumber: 1 });

    expect([1, 2, 3].map((number) => store.statusOf('chat', number))).toEqual([
      'read',
      'delivered',
      'sent',
    ]);
    expect(store.statusOf('other', 1)).toBe('sent');
  });

  it('never moves back', () => {
    const store = new PartnerReceiptStore();

    store.advance('chat', { deliveredNumber: 3, readNumber: 1 });
    store.advance('chat', { deliveredNumber: 2, readNumber: 2 });

    expect([2, 3].map((number) => store.statusOf('chat', number))).toEqual(['read', 'delivered']);
  });
});
