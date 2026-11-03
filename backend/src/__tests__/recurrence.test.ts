/**
 * Tests for the recurrence date calculation logic used in pm-scheduler.
 * The logic is: given a current due date and a recurrence config,
 * compute nextDue by adding interval units.
 */

interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly';
  interval?: number;
  endDate?: string;
}

function calcNextDue(currentDue: Date, rec: Recurrence): Date | null {
  const interval = rec.interval || 1;
  const nextDue = new Date(currentDue);

  if (rec.freq === 'daily') nextDue.setDate(nextDue.getDate() + interval);
  else if (rec.freq === 'weekly') nextDue.setDate(nextDue.getDate() + 7 * interval);
  else if (rec.freq === 'monthly') nextDue.setMonth(nextDue.getMonth() + interval);

  if (rec.endDate && nextDue > new Date(rec.endDate)) return null;
  return nextDue;
}

describe('recurrence: calcNextDue', () => {
  const base = new Date('2024-01-10');

  it('adds 1 day for daily', () => {
    const next = calcNextDue(base, { freq: 'daily' });
    expect(next?.toISOString().slice(0, 10)).toBe('2024-01-11');
  });

  it('adds 3 days for daily with interval=3', () => {
    const next = calcNextDue(base, { freq: 'daily', interval: 3 });
    expect(next?.toISOString().slice(0, 10)).toBe('2024-01-13');
  });

  it('adds 7 days for weekly', () => {
    const next = calcNextDue(base, { freq: 'weekly' });
    expect(next?.toISOString().slice(0, 10)).toBe('2024-01-17');
  });

  it('adds 14 days for weekly with interval=2', () => {
    const next = calcNextDue(base, { freq: 'weekly', interval: 2 });
    expect(next?.toISOString().slice(0, 10)).toBe('2024-01-24');
  });

  it('adds 1 month for monthly', () => {
    const next = calcNextDue(base, { freq: 'monthly' });
    expect(next?.toISOString().slice(0, 10)).toBe('2024-02-10');
  });

  it('adds 3 months for monthly with interval=3', () => {
    const next = calcNextDue(base, { freq: 'monthly', interval: 3 });
    expect(next?.toISOString().slice(0, 10)).toBe('2024-04-10');
  });

  it('returns null when next exceeds endDate', () => {
    const next = calcNextDue(base, { freq: 'daily', endDate: '2024-01-10' });
    expect(next).toBeNull();
  });

  it('returns next when exactly on endDate', () => {
    const next = calcNextDue(base, { freq: 'daily', endDate: '2024-01-11' });
    expect(next?.toISOString().slice(0, 10)).toBe('2024-01-11');
  });

  it('handles month boundary (Jan 31 + 1 month)', () => {
    const jan31 = new Date('2024-01-31');
    const next = calcNextDue(jan31, { freq: 'monthly' });
    // JS Date rolls Feb 31 to Mar 2 in a leap year
    expect(next).not.toBeNull();
    expect(next!.getFullYear()).toBe(2024);
  });
});
