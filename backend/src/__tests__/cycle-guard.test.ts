/**
 * Tests for the dependency cycle detection algorithm.
 * Mirrors the hasCycle() function in tasks-v2.routes.ts using a mock DB.
 */

type DepGraph = Record<string, string[]>;

// Mirror of hasCycle() but takes a static graph instead of querying DB
async function hasCycle(graph: DepGraph, fromId: string, toId: string): Promise<boolean> {
  const visited = new Set<string>();
  const queue = [fromId];
  while (queue.length) {
    const current = queue.shift()!;
    if (current === toId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const neighbors = graph[current] || [];
    for (const n of neighbors) queue.push(n);
    if (visited.size > 200) break;
  }
  return false;
}

describe('hasCycle dependency guard', () => {
  it('detects direct cycle A -> B, add B -> A', async () => {
    // A already blocks B. Now we want to add B -> A (B blocks A).
    // hasCycle checks: starting from A (fromId=B successor), can we reach A (toId=A predecessor)?
    // i.e. hasCycle(graph, succId=A, predId=B) — if A can reach B in existing graph, cycle
    const graph: DepGraph = { A: ['B'] };
    expect(await hasCycle(graph, 'A', 'B')).toBe(true);
  });

  it('detects indirect cycle A->B->C, add C->A', async () => {
    const graph: DepGraph = { A: ['B'], B: ['C'] };
    expect(await hasCycle(graph, 'A', 'C')).toBe(true);
  });

  it('returns false for no cycle', async () => {
    const graph: DepGraph = { A: ['B'], B: ['C'] };
    // Adding D -> A does not create a cycle since A cannot reach D
    expect(await hasCycle(graph, 'D', 'A')).toBe(false);
  });

  it('returns false for empty graph', async () => {
    expect(await hasCycle({}, 'A', 'B')).toBe(false);
  });

  it('returns false for unrelated chains', async () => {
    const graph: DepGraph = { A: ['B'], C: ['D'] };
    expect(await hasCycle(graph, 'A', 'D')).toBe(false);
  });

  it('detects longer chain cycle', async () => {
    const graph: DepGraph = { A: ['B'], B: ['C'], C: ['D'] };
    // Adding D -> A: hasCycle(graph, D_successor=A, A_predecessor=D)?
    // Actually: check if from A we can reach D
    expect(await hasCycle(graph, 'A', 'D')).toBe(true);
  });

  it('handles diamond shape without false positive', async () => {
    // A -> B, A -> C, B -> D, C -> D (valid diamond)
    const graph: DepGraph = { A: ['B', 'C'], B: ['D'], C: ['D'] };
    // Adding E -> A should not be a cycle
    expect(await hasCycle(graph, 'E', 'A')).toBe(false);
  });

  it('stops at self-loop without infinite loop', async () => {
    const graph: DepGraph = { A: ['A'] };
    // A -> A: hasCycle(A, A) should be true
    expect(await hasCycle(graph, 'A', 'A')).toBe(true);
  });
});
