import { describe, expect, it, vi } from 'vitest';
import { rotateInvite } from './store';

const { getDb } = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock('./admin', () => ({ db: getDb }));

describe('invite rotation', () => {
  it.each([42, 'bad/path', undefined, 'ABC234', 'DEF567', 'XYZ789'])('replaces metadata with prior code %s safely', async (code) => {
    const old = { ref: { path: 'inviteCodes/ABC234' }, exists: true, data: () => ({ householdId: 'home', revoked: false }) };
    const revoked = { ref: { path: 'inviteCodes/DEF567' }, data: () => ({ householdId: 'home', revoked: true }) };
    const foreign = { ref: { path: 'inviteCodes/XYZ789' }, data: () => ({ householdId: 'other', revoked: false }) };
    const where = vi.fn(() => ({ path: 'householdCodes' }));
    function collection(path: string) {
      return {
        where,
        doc(id: string) {
          if (typeof id !== 'string' || id.includes('/')) throw new Error('Invalid document id');
          return {
            path: path + '/' + id,
            collection: (name: string) => collection(path + '/' + id + '/' + name),
            get: async () => ({ exists: false }),
          };
        },
      };
    }
    const tx = {
      get: async ({ path }: { path: string }) => {
        if (path === 'households/home') return { exists: true, data: () => ({ memberUids: ['me'], creatorUid: 'me' }) };
        if (path === 'households/home/meta/invite') return { exists: true, data: () => ({ code }) };
        if (path === 'householdCodes') return { docs: [revoked, old] };
        if (path === revoked.ref.path) return revoked;
        if (path === foreign.ref.path) return foreign;
        if (path === old.ref.path) return old;
        throw new Error('Unexpected read ' + path);
      },
      set: vi.fn(),
      update: vi.fn(),
    };
    getDb.mockReturnValue({ collection, runTransaction: (run: (transaction: typeof tx) => unknown) => run(tx) });

    const result = await rotateInvite('me', { householdId: 'home' });
    if (code === 'ABC234') expect(where).not.toHaveBeenCalled();
    else expect(where).toHaveBeenCalledWith('householdId', '==', 'home');
    expect(tx.update).toHaveBeenCalledWith(old.ref, { revoked: true });
    expect(tx.update).toHaveBeenCalledTimes(1);
    expect(tx.set).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'households/home/meta/invite' }),
      expect.objectContaining({ code: result.code, revoked: false, uses: 0 }),
    );
  });
});
