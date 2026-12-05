/**
 * The demo student's own trace: exams, marks, progress, what the guide has noted,
 * and practice cards. In the real product this belongs to the student alone (no parent or
 * college access). Everything here is fictional and seeded; no AI is involved yet.
 */
import type { Exam, GuideNote, Mark, PracticeCard, Progress } from './types';

function at(days: number, hh: number, mm = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}

export const SUBJECTS = ['daa', 'cn', 'flat', 'ss'] as const;

export const exams: Exam[] = [
  { id: 'series2', name: 'Series 2', starts: at(6, 9, 30), subjectIds: ['cn', 'daa', 'flat', 'ss'] },
];

/** Series 2 covers Modules 1 to 3 of each subject (from the exam cell's timetable notice). */
export const examPortion: Record<string, string[]> = {
  series2: ['cn-m1', 'cn-m2', 'cn-m3', 'daa-m1', 'daa-m2', 'daa-m3', 'flat-m1', 'flat-m2', 'flat-m3', 'ss-m1', 'ss-m2'],
};

export const progress: Progress[] = [
  { nodeId: 'daa-m1', state: 'solid', right: 9, wrong: 1, lastPractised: at(-12, 21) },
  { nodeId: 'daa-m2', state: 'solid', right: 7, wrong: 2, lastPractised: at(-8, 22) },
  { nodeId: 'daa-m3', state: 'shaky', right: 3, wrong: 4, lastPractised: at(-2, 21, 30) },
  { nodeId: 'daa-m4', state: 'untouched', right: 0, wrong: 0 },
  { nodeId: 'cn-m1', state: 'solid', right: 6, wrong: 0, lastPractised: at(-15, 20) },
  { nodeId: 'cn-m2', state: 'due', right: 5, wrong: 1, lastPractised: at(-11, 21) },
  { nodeId: 'cn-m3', state: 'shaky', right: 2, wrong: 3, lastPractised: at(-1, 22) },
  { nodeId: 'cn-m4', state: 'untouched', right: 0, wrong: 0 },
  { nodeId: 'cn-m5', state: 'untouched', right: 0, wrong: 0 },
  { nodeId: 'flat-m1', state: 'solid', right: 8, wrong: 1, lastPractised: at(-6, 20) },
  { nodeId: 'flat-m2', state: 'shaky', right: 2, wrong: 2, lastPractised: at(-3, 22) },
  { nodeId: 'flat-m3', state: 'untouched', right: 0, wrong: 0 },
  { nodeId: 'ss-m1', state: 'solid', right: 5, wrong: 0, lastPractised: at(-9, 19) },
  { nodeId: 'ss-m2', state: 'untouched', right: 0, wrong: 0 },
];

export const marks: Mark[] = [
  { examName: 'Series 1', subjectId: 'daa', got: 26, max: 50 },
  { examName: 'Series 1', subjectId: 'cn', got: 31, max: 50 },
  { examName: 'Series 1', subjectId: 'flat', got: 38, max: 50 },
  { examName: 'Series 1', subjectId: 'ss', got: 41, max: 50 },
];

export const guideNotes: GuideNote[] = [
  { id: 'g1', kind: 'goal', byStudent: true, text: '8.5 SGPA this semester', because: 'You wrote this on day one.' },
  { id: 'g2', kind: 'style', text: 'You learn faster from worked examples than from definitions', because: 'In DAA Module 2 you got 4 of 5 right after a worked example, and 1 of 4 after reading the definition first.' },
  { id: 'g3', kind: 'weak', text: 'Proof questions in DAA', because: 'Series 1: you lost 9 of the 12 marks on the two proof questions.' },
  { id: 'g4', kind: 'habit', text: 'You study best between 9 and 11 pm', because: 'Most of your practice in the last three weeks started after 9 pm, and your accuracy is higher then.' },
  { id: 'g5', kind: 'habit', text: 'Short sessions work for you; long ones you skip', because: 'You finished 11 of 12 sessions under 20 minutes and 1 of 5 longer ones.' },
];

/** DAA Module 3, greedy method. Answers checked by hand. Card p2 is deliberately not covered by any source. */
export const practiceCards: PracticeCard[] = [
  {
    id: 'p1', nodeId: 'daa-m3',
    prompt: 'Edges: S→A (2), S→B (5), B→A (−4). Starting from S, which vertex does Dijkstra finalise with a wrong distance?',
    options: ['A', 'B', 'S'], answer: 0,
    fix: 'Dijkstra finalises A at distance 2 because it is the closest. The true shortest path is S→B→A = 5 − 4 = 1, found only later through the negative edge, and A is never revisited.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }],
  },
  {
    id: 'p2', nodeId: 'daa-m3',
    prompt: 'What is the running time of Dijkstra with a binary heap, for V vertices and E edges?',
    options: ['O(V²)', 'O((V + E) log V)', 'O(VE)'], answer: 1,
    fix: '',
    citations: [],
  },
  {
    id: 'p3', nodeId: 'daa-m3',
    prompt: 'Kruskal looks at the next cheapest edge and skips it. Why?',
    options: ['It is heavier than the last edge added', 'It would make a cycle', 'Its endpoint is already in the tree'], answer: 1,
    fix: 'Kruskal adds the cheapest edge that does not make a cycle. Weight order is already handled by sorting, and an endpoint being in the tree is fine as long as the other end is in a different component.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }],
  },
  {
    id: 'p4', nodeId: 'daa-m3',
    prompt: 'The exam question gives the graph as an adjacency matrix. Which minimum spanning tree algorithm is easier to trace by hand?',
    options: ['Prim', 'Kruskal', 'Either is equally easy'], answer: 0,
    fix: 'Prim grows one tree and only needs the row of the vertex you just added, which a matrix gives you directly. Kruskal needs every edge sorted first, which is easier from an edge list.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }],
  },
  {
    id: 'p5', nodeId: 'daa-m3',
    prompt: 'Capacity 10 kg. Items (weight, value): A (5, 30), B (4, 20), C (6, 24). Best value with fractional knapsack?',
    options: ['50', '54', '58'], answer: 1,
    fix: 'Value per kg: A 6, B 5, C 4. Take all of A (5 kg, 30) and all of B (4 kg, 20). One kg is left, so take 1/6 of C for 4. Total 54.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }],
  },
  {
    id: 'p6', nodeId: 'daa-m3',
    prompt: 'Why does taking items by value per kg fail for 0/1 knapsack?',
    options: ['It is too slow', 'A high-ratio item can block a better combination', 'It only works on sorted input'], answer: 1,
    fix: 'With whole items only, the best-ratio item can use up space that two other items would have filled for more value. That is why 0/1 knapsack needs dynamic programming.',
    citations: [{ kind: 'resource', id: 'r-daa-qp24' }],
  },
  {
    id: 'p7', nodeId: 'daa-m3',
    prompt: 'Jobs (deadline, profit): J1 (2, 100), J2 (1, 19), J3 (2, 27), J4 (1, 25), J5 (3, 15). Maximum profit with greedy job sequencing?',
    options: ['142', '127', '152'], answer: 0,
    fix: 'Sort by profit: J1, J3, J4, J2, J5. J1 takes slot 2, J3 takes slot 1, J4 and J2 find no free slot by deadline 1, and J5 takes slot 3. Profit 100 + 27 + 15 = 142.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }],
  },
  {
    id: 'p8', nodeId: 'daa-m3',
    prompt: 'Edges: S→A (1), S→B (4), A→B (2), B→C (1), A→C (5). Shortest distance from S to C?',
    options: ['4', '5', '6'], answer: 0,
    fix: 'S→A costs 1, then A→B makes B 3 (better than 4), then B→C makes C 4. The direct A→C route would be 6.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }],
  },
  {
    id: 'p9', nodeId: 'daa-m3',
    prompt: 'You run Prim from two different start vertices on the same connected graph. The total weight of the two trees is…',
    options: ['The same', 'Different', 'Equal only from the cheapest vertex'], answer: 0,
    fix: 'Every minimum spanning tree has the same total weight, so Prim reaches it from any start vertex. The tree itself can differ only if edge weights tie.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }],
  },
  {
    id: 'p10', nodeId: 'daa-m3',
    prompt: 'The greedy-choice property means…',
    options: ['A locally best choice can be extended to an optimal solution', 'Every subproblem is solved and stored', 'Earlier choices are revised later'], answer: 0,
    fix: 'Greedy algorithms never revisit a choice, so they are only correct when the best-looking step now can always be part of an optimal answer. Storing subproblems is dynamic programming.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }],
  },
];

// ---------- Circle: the people you study with, and what they are on right now ----------
// Not "friends": a circle forms around modules. Classmates are in by default; people from
// other colleges join it when their kept answers helped you.

export type Presence =
  | { state: 'studying'; nodeId: string; minutes: number }
  | { state: 'online'; note: string }
  | { state: 'away'; note: string }
  | { state: 'offline'; seen: string };

export const circle: { id: string; ring: 'class' | 'beyond' | 'teacher'; why?: string }[] = [
  { id: 'u-fathima', ring: 'class' },
  { id: 'u-arjun', ring: 'class' },
  { id: 'u-sneha', ring: 'class' },
  { id: 'u-rahul', ring: 'class' },
  { id: 'u-nikhil', ring: 'class' },
  { id: 'u-ameen', ring: 'beyond', why: 'his Prim or Kruskal answer helped you' },
  { id: 'u-devika', ring: 'beyond', why: 'her knapsack answer helped you' },
  { id: 'u-sanjay', ring: 'beyond', why: 'mentor for S5 CSE across KTU' },
  { id: 'u-joseph', ring: 'teacher' },
  { id: 'u-meera', ring: 'teacher' },
];

export const presence: Record<string, Presence> = {
  'u-fathima': { state: 'studying', nodeId: 'daa-m3', minutes: 40 },
  'u-arjun': { state: 'studying', nodeId: 'daa-m3', minutes: 25 },
  'u-sneha': { state: 'studying', nodeId: 'cn-m2', minutes: 12 },
  'u-ameen': { state: 'studying', nodeId: 'daa-m3', minutes: 55 },
  'u-rahul': { state: 'online', note: 'Sorting the CN lab record list' },
  'u-devika': { state: 'online', note: 'Answering FLAT doubts till 10 pm' },
  'u-joseph': { state: 'online', note: 'Office hour, room 204, till 5 pm' },
  'u-sanjay': { state: 'away', note: 'Back after 9 pm' },
  'u-nikhil': { state: 'offline', seen: at(0, 14, 10) },
  'u-meera': { state: 'offline', seen: at(-1, 17, 40) },
};

/** Doubts routed to you because you are solid on the module they are about. */
export const askedYou: { id: string; fromId: string; nodeId: string; text: string; at: string }[] = [
  { id: 'ay1', fromId: 'u-arjun', nodeId: 'daa-m2', at: at(0, 18, 5),
    text: 'In Strassen, why does dropping from 8 multiplications to 7 change the big O? It is only one less.' },
  { id: 'ay2', fromId: 'u-nikhil', nodeId: 'cn-m1', at: at(0, 13, 40),
    text: 'Is the OSI session layer used by anything real, or does it only exist for the exam?' },
];
