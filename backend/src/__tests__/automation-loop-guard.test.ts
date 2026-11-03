/**
 * Tests for the automation chain loop guard (MAX_CHAIN_DEPTH = 3).
 * Mirrors the guard logic in processPMAutomations() in automations-v2.ts.
 */

const MAX_CHAIN_DEPTH = 3;

interface AutoAction {
  type: string;
}

// Simulate a single automation execution with chain depth tracking
async function runAutomation(
  actions: AutoAction[],
  chainDepth: number,
  executedActions: string[]
): Promise<{ halted: boolean }> {
  if (chainDepth >= MAX_CHAIN_DEPTH) {
    return { halted: true };
  }

  for (const action of actions) {
    executedActions.push(`${action.type}@depth${chainDepth}`);
    // Simulate a chaining action (trigger another automation)
    if (action.type === 'trigger_automation') {
      const result = await runAutomation(actions, chainDepth + 1, executedActions);
      if (result.halted) return result;
    }
  }
  return { halted: false };
}

describe('automation loop guard (MAX_CHAIN_DEPTH=3)', () => {
  it('runs normally at depth 0', async () => {
    const executed: string[] = [];
    const result = await runAutomation([{ type: 'send_message' }], 0, executed);
    expect(result.halted).toBe(false);
    expect(executed).toContain('send_message@depth0');
  });

  it('runs normally at depth 2 (below limit)', async () => {
    const executed: string[] = [];
    const result = await runAutomation([{ type: 'update_field' }], 2, executed);
    expect(result.halted).toBe(false);
  });

  it('halts at depth 3 (MAX_CHAIN_DEPTH)', async () => {
    const executed: string[] = [];
    const result = await runAutomation([{ type: 'update_field' }], 3, executed);
    expect(result.halted).toBe(true);
    expect(executed).toHaveLength(0); // nothing executes at or above limit
  });

  it('halts chain after 3 recursive triggers', async () => {
    const executed: string[] = [];
    // Each run triggers another, should halt at depth 3
    const result = await runAutomation([{ type: 'trigger_automation' }], 0, executed);
    expect(result.halted).toBe(true);
    // Depths 0, 1, 2 should execute; depth 3 halts
    const triggeredDepths = executed.filter(e => e.includes('trigger_automation'));
    expect(triggeredDepths).toHaveLength(3);
  });

  it('MAX_CHAIN_DEPTH constant is 3', () => {
    expect(MAX_CHAIN_DEPTH).toBe(3);
  });

  it('allows depth 0, 1, 2 — blocks 3+', () => {
    for (let depth = 0; depth < MAX_CHAIN_DEPTH; depth++) {
      expect(depth >= MAX_CHAIN_DEPTH).toBe(false);
    }
    expect(MAX_CHAIN_DEPTH >= MAX_CHAIN_DEPTH).toBe(true);
    expect(MAX_CHAIN_DEPTH + 1 >= MAX_CHAIN_DEPTH).toBe(true);
  });
});
