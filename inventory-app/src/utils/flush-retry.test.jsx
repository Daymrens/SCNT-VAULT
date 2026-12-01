import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import React from 'react';

// ---- Shared mock state (hoisted so vi.mock can capture it) ----
const hoist = vi.hoisted(() => {
  const runTransactionMock = vi.fn();
  const user = { uid: 'test-user' };
  return { runTransactionMock, user };
});

// ---- Mock firebase/firestore with controllable addDoc/updateDoc ----
vi.mock('firebase/firestore', () => {
  class MockTimestamp {
    constructor(seconds, nanoseconds) {
      this.seconds = seconds || 0;
      this.nanoseconds = nanoseconds || 0;
    }
    toDate() { return new Date(this.seconds * 1000); }
    static now() { return new MockTimestamp(Math.floor(Date.now() / 1000), 0); }
    static fromDate(d) { return new MockTimestamp(Math.floor((d ? d.getTime() : Date.now()) / 1000), 0); }
  }
  return {
    doc: vi.fn((...args) => ({ id: args[args.length - 1] || 'sale-ref', path: args.join('/') })),
    collection: vi.fn((_, path) => ({ path })),
    query: vi.fn(),
    where: vi.fn(),
    onSnapshot: vi.fn(() => () => {}),
    getDoc: vi.fn(),
    Timestamp: MockTimestamp,
    runTransaction: hoist.runTransactionMock,
    addDoc: vi.fn(),
    updateDoc: vi.fn(),
    deleteDoc: vi.fn(),
    increment: (n) => ({ __increment: n }),
  };
});

// ---- Mock the firebase app module so importing DataContext does not init a real app ----
vi.mock('../firebase/firebase', () => ({
  db: {},
  auth: {},
  default: {},
}));

// ---- Mock AuthContext so we can render <DataProvider> without a real auth session ----
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: hoist.user }),
}));

// ---- Real source under test ----
import { enqueuePendingWrite, readPendingWrites } from './offlineQueue';
import { DataProvider } from '../contexts/DataContext';

function Probe() { return null; }

let consoleErrorSpy;
let consoleWarnSpy;

beforeEach(() => {
  localStorage.clear();
  hoist.runTransactionMock.mockReset();
  hoist.runTransactionMock.mockImplementation(async (_db, callback) => callback({
    get: vi.fn(async (ref) => ({
      exists: () => String(ref.path).includes('/products/'),
      data: () => ({ Stock: 10 }),
    })),
    set: vi.fn(),
    update: vi.fn(),
  }));
  vi.useFakeTimers();
  consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('offlineQueue — stock delta queue round-trip', () => {
  it('round-trips stockDeltas attached to a pending sale', () => {
    enqueuePendingWrite('sale', {
      _localId: 'SCNT-LOCAL-SALE-L1',
      InvoiceNumber: 'INV-1',
      stockDeltas: [{ productId: 'p1', delta: -2 }, { productId: 'p2', delta: -1 }],
    });
    const data = readPendingWrites()[0].data;
    expect(data._localId).toBe('SCNT-LOCAL-SALE-L1');
    expect(data.stockDeltas).toEqual([
      { productId: 'p1', delta: -2 },
      { productId: 'p2', delta: -1 },
    ]);
  });
});

describe('DataContext — flush retry behavior', () => {
  it('removes a write only after the sale AND its stock deltas succeed', async () => {
    hoist.runTransactionMock.mockRejectedValueOnce(new Error('network temporarily unavailable'));
    enqueuePendingWrite('sale', {
      _localId: 'SCNT-LOCAL-SALE-L2',
      InvoiceNumber: 'INV-2',
      stockDeltas: [{ productId: 'p1', delta: -2 }],
    });

    render(<DataProvider><Probe /></DataProvider>);
    await act(async () => { await Promise.resolve(); });

    expect(readPendingWrites()).toHaveLength(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });

    expect(hoist.runTransactionMock).toHaveBeenCalledTimes(2);
    expect(readPendingWrites()).toHaveLength(0);
  });

  it('retains a pending sale after repeated non-quota failures for a later retry', async () => {
    enqueuePendingWrite('sale', {
      _localId: 'SCNT-LOCAL-SALE-L3',
      InvoiceNumber: 'INV-3',
      stockDeltas: [{ productId: 'p1', delta: -2 }],
    });
    hoist.runTransactionMock.mockRejectedValue(new Error('network'));

    render(<DataProvider><Probe /></DataProvider>);
    await act(async () => { await Promise.resolve(); });

    expect(readPendingWrites()).toHaveLength(1);

    for (let i = 0; i < 4; i++) {
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    }

    expect(readPendingWrites()).toHaveLength(1);
    expect(hoist.runTransactionMock).toHaveBeenCalledTimes(5);
    expect(consoleWarnSpy).toHaveBeenCalled();
  });

  it('keeps retrying a quota-blocked write without consuming attempts, then flushes deltas when quota clears', async () => {
    hoist.runTransactionMock.mockRejectedValueOnce({ code: 'resource-exhausted', message: 'Quota exceeded' });
    enqueuePendingWrite('sale', {
      _localId: 'SCNT-LOCAL-SALE-L4',
      InvoiceNumber: 'INV-4',
      stockDeltas: [{ productId: 'p1', delta: -3 }],
    });

    render(<DataProvider><Probe /></DataProvider>);
    await act(async () => { await Promise.resolve(); });

    expect(readPendingWrites()).toHaveLength(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });

    expect(readPendingWrites()).toHaveLength(0);
    expect(hoist.runTransactionMock).toHaveBeenCalledTimes(2);
  });

  it('retains the write when the sale inserts but a stock delta fails', async () => {
    hoist.runTransactionMock.mockRejectedValueOnce(new Error('transaction failed before commit'));
    enqueuePendingWrite('sale', {
      _localId: 'SCNT-LOCAL-SALE-L5',
      InvoiceNumber: 'INV-5',
      stockDeltas: [{ productId: 'p1', delta: -1 }],
    });

    render(<DataProvider><Probe /></DataProvider>);
    await act(async () => { await Promise.resolve(); });

    expect(readPendingWrites()).toHaveLength(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });

    expect(readPendingWrites()).toHaveLength(0);
    expect(hoist.runTransactionMock).toHaveBeenCalledTimes(2);
  });
});
