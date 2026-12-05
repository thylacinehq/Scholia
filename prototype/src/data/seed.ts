/**
 * Demo seed. Every college, person and message here is fictional.
 * Subject and module names follow the shape of a KTU B.Tech CSE syllabus but are
 * not copied from it. Times are relative to "now" so "this week" always has content.
 */
import type {
  Channel,
  Deadline,
  Institution,
  KNode,
  KnowledgeEntry,
  Message,
  Person,
  Question,
  Resource,
  Workspace,
} from './types';

/** ISO time `days` from today (negative = past) at hh:mm local. */
function at(days: number, hh: number, mm = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}

export const ME = 'u-me';

// ---------- Node tree ----------
const rawNodes: KNode[] = [
  { id: 'ktu', kind: 'board', name: 'APJ Abdul Kalam Technological University', code: 'KTU', parentId: null },
  { id: 'ktu-cse', kind: 'program', name: 'B.Tech Computer Science', code: 'CSE', parentId: 'ktu' },
  { id: 's5', kind: 'semester', name: 'Semester 5', code: 'S5', parentId: 'ktu-cse' },

  { id: 'cn', kind: 'subject', name: 'Computer Networks', code: 'CN', parentId: 's5' },
  { id: 'cn-m1', kind: 'module', name: 'Introduction and physical layer', code: 'M1', parentId: 'cn' },
  { id: 'cn-m2', kind: 'module', name: 'Data link layer', code: 'M2', parentId: 'cn' },
  { id: 'cn-m3', kind: 'module', name: 'Network layer and routing', code: 'M3', parentId: 'cn' },
  { id: 'cn-m4', kind: 'module', name: 'Transport layer', code: 'M4', parentId: 'cn' },
  { id: 'cn-m5', kind: 'module', name: 'Application layer', code: 'M5', parentId: 'cn' },

  { id: 'daa', kind: 'subject', name: 'Design and Analysis of Algorithms', code: 'DAA', parentId: 's5' },
  { id: 'daa-m1', kind: 'module', name: 'Asymptotic analysis', code: 'M1', parentId: 'daa' },
  { id: 'daa-m2', kind: 'module', name: 'Divide and conquer', code: 'M2', parentId: 'daa' },
  { id: 'daa-m3', kind: 'module', name: 'Greedy method and shortest paths', code: 'M3', parentId: 'daa' },
  { id: 'daa-m4', kind: 'module', name: 'Dynamic programming', code: 'M4', parentId: 'daa' },

  { id: 'flat', kind: 'subject', name: 'Formal Languages and Automata', code: 'FLAT', parentId: 's5' },
  { id: 'flat-m1', kind: 'module', name: 'Finite automata', code: 'M1', parentId: 'flat' },
  { id: 'flat-m2', kind: 'module', name: 'Regular languages and the pumping lemma', code: 'M2', parentId: 'flat' },
  { id: 'flat-m3', kind: 'module', name: 'Context-free grammars', code: 'M3', parentId: 'flat' },

  { id: 'ss', kind: 'subject', name: 'System Software', code: 'SS', parentId: 's5' },
  { id: 'ss-m1', kind: 'module', name: 'Assemblers', code: 'M1', parentId: 'ss' },
  { id: 'ss-m2', kind: 'module', name: 'Loaders and linkers', code: 'M2', parentId: 'ss' },
];

/** Syllabus topics per module (shape of a KTU scheme, written for the demo). */
const TOPICS: Record<string, string[]> = {
  'cn-m1': ['Network models (OSI, TCP/IP)', 'Transmission media', 'Switching'],
  'cn-m2': ['Framing and error detection', 'Stop-and-wait', 'Go-back-N', 'Selective repeat', 'Ethernet'],
  'cn-m3': ['IPv4 addressing and CIDR', 'Subnetting', 'Distance vector routing', 'Link state routing'],
  'cn-m4': ['UDP', 'TCP connection management', 'Flow control', 'Congestion control'],
  'cn-m5': ['DNS', 'HTTP', 'Email protocols'],
  'daa-m1': ['Asymptotic notation', 'Recurrences', 'Master theorem'],
  'daa-m2': ['Merge sort', 'Quick sort', 'Strassen multiplication'],
  'daa-m3': ['Dijkstra', 'Prim', 'Kruskal', 'Job sequencing', 'Fractional knapsack'],
  'daa-m4': ['0/1 knapsack', 'Matrix chain multiplication', 'Floyd-Warshall', 'Longest common subsequence'],
  'flat-m1': ['DFA', 'NFA', 'Subset construction', 'Minimisation'],
  'flat-m2': ['Regular expressions', 'Closure properties', 'Pumping lemma'],
  'flat-m3': ['Context-free grammars', 'Derivations and parse trees', 'Ambiguity', 'Normal forms'],
  'ss-m1': ['Two-pass assembler', 'Symbol table', 'Literals'],
  'ss-m2': ['Absolute and relocating loaders', 'Linkage editors', 'Dynamic linking'],
};

export const nodes: KNode[] = rawNodes.map((n) => (TOPICS[n.id] ? { ...n, topics: TOPICS[n.id] } : n));

// ---------- Institutions (fictional) ----------
export const institutions: Institution[] = [
  { id: 'pce', name: 'Periyar College of Engineering', short: 'PCE', city: 'Kochi', boardId: 'ktu' },
  { id: 'mit', name: 'Malabar Institute of Technology', short: 'MIT-K', city: 'Kozhikode', boardId: 'ktu' },
  { id: 'wgec', name: 'Western Ghats Engineering College', short: 'WGEC', city: 'Thrissur', boardId: 'ktu' },
];

// ---------- People (fictional) ----------
export const people: Person[] = [
  { id: ME, name: 'Aditi Nair', role: 'student', institutionId: 'pce', cohort: 'S5 CSE B' },
  { id: 'u-rahul', name: 'Rahul Menon', role: 'rep', institutionId: 'pce', cohort: 'S5 CSE B' },
  { id: 'u-fathima', name: 'Fathima Rasheed', role: 'student', institutionId: 'pce', cohort: 'S5 CSE B' },
  { id: 'u-arjun', name: 'Arjun Das', role: 'student', institutionId: 'pce', cohort: 'S5 CSE B' },
  { id: 'u-sneha', name: 'Sneha Pillai', role: 'student', institutionId: 'pce', cohort: 'S5 CSE B' },
  { id: 'u-nikhil', name: 'Nikhil Varghese', role: 'student', institutionId: 'pce', cohort: 'S5 CSE B' },
  { id: 'u-meera', name: 'Prof. Meera Krishnan', role: 'faculty', institutionId: 'pce' },
  { id: 'u-joseph', name: 'Dr. Joseph Thomas', role: 'faculty', institutionId: 'pce' },
  { id: 'u-examcell', name: 'Exam Cell, PCE', role: 'faculty', institutionId: 'pce' },
  { id: 'u-ameen', name: 'Ameen K', role: 'student', institutionId: 'mit', cohort: 'S5 CSE A' },
  { id: 'u-lakshmi', name: 'Dr. Lakshmi R', role: 'faculty', institutionId: 'mit' },
  { id: 'u-devika', name: 'Devika S', role: 'rep', institutionId: 'wgec', cohort: 'S5 CSE' },
  { id: 'u-sanjay', name: 'Sanjay George', role: 'mentor', institutionId: 'wgec' },
];

// ---------- Workspaces and channels ----------
export const workspaces: Workspace[] = [
  { id: 'ws-pce', name: 'Periyar College of Engineering', short: 'PCE', kind: 'college', institutionId: 'pce' },
  { id: 'ws-commons', name: 'KTU CSE Commons', short: 'KC', kind: 'community', institutionId: null },
];

export const channels: Channel[] = [
  { id: 'c-ann', workspaceId: 'ws-pce', name: 'announcements', kind: 'announcements', visibility: 'public', topic: 'Official notices from the college, exam cell and department.' },
  { id: 'c-s5b', workspaceId: 'ws-pce', name: 's5-cse-b', kind: 'class', visibility: 'public', topic: 'Class channel. Forwarded from the class WhatsApp group by the rep.', nodeId: 's5' },
  { id: 'c-cn', workspaceId: 'ws-pce', name: 'computer-networks', kind: 'subject', visibility: 'public', topic: 'CN with Prof. Meera Krishnan.', nodeId: 'cn' },
  { id: 'c-daa', workspaceId: 'ws-pce', name: 'algorithms', kind: 'subject', visibility: 'public', topic: 'Design and Analysis of Algorithms with Dr. Joseph Thomas.', nodeId: 'daa' },
  { id: 'c-flat', workspaceId: 'ws-pce', name: 'automata', kind: 'subject', visibility: 'public', topic: 'FLAT. Questions welcome.', nodeId: 'flat' },
  { id: 'c-ask', workspaceId: 'ws-pce', name: 'ask', kind: 'qa', visibility: 'public', topic: 'Ask anything about S5. Accepted answers are kept.', nodeId: 's5' },
  { id: 'c-cnlab', workspaceId: 'ws-pce', name: 'cn-lab', kind: 'lab', visibility: 'public', topic: 'Lab programs, records, viva.', nodeId: 'cn' },
  { id: 'c-study', workspaceId: 'ws-pce', name: 'study-group', kind: 'class', visibility: 'private', topic: 'Four of us. Exam prep.', nodeId: 's5' },
  { id: 'dm-rahul', workspaceId: 'ws-pce', name: 'Rahul Menon', kind: 'dm', visibility: 'private', peerId: 'u-rahul' },
  { id: 'dm-fathima', workspaceId: 'ws-pce', name: 'Fathima Rasheed', kind: 'dm', visibility: 'private', peerId: 'u-fathima' },

  { id: 'c-kc-cn', workspaceId: 'ws-commons', name: 'cn-help', kind: 'qa', visibility: 'public', topic: 'Computer Networks help across KTU colleges.', nodeId: 'cn' },
  { id: 'c-kc-daa', workspaceId: 'ws-commons', name: 'daa-help', kind: 'qa', visibility: 'public', topic: 'Algorithms help across KTU colleges.', nodeId: 'daa' },
  { id: 'c-kc-intro', workspaceId: 'ws-commons', name: 'introductions', kind: 'class', visibility: 'public', topic: 'Say which college and semester you are in.' },
];

// ---------- Messages ----------
export const messages: Message[] = [
  // announcements
  { id: 'm1', channelId: 'c-ann', authorId: 'u-examcell', at: at(-3, 10, 5), source: { kind: 'email', label: 'examcell@pce (demo)' },
    body: 'Second series examination for S5 starts next Wednesday. Timetable attached. Students with attendance below 75% must meet their tutor before Monday.', resourceIds: ['r-series-tt'] },
  { id: 'm2', channelId: 'c-ann', authorId: 'u-examcell', at: at(-1, 16, 40), source: { kind: 'lms', label: 'College portal' },
    body: 'Semester fee payment closes on Friday at 5 pm. Late payment carries a fine.' },
  { id: 'm3', channelId: 'c-ann', authorId: 'u-meera', at: at(0, 9, 12), source: { kind: 'classroom', label: 'CN, S5 CSE B' },
    body: 'Tomorrow\'s CN class moves to the seminar hall, 10 am.' },

  // class channel
  { id: 'm10', channelId: 'c-s5b', authorId: 'u-rahul', at: at(-2, 20, 14), source: { kind: 'whatsapp', label: 'S5 CSE B (official)', originalSender: 'Prof. Meera Krishnan' },
    body: 'CN Assignment 2 is up. Five questions from Module 3, handwritten, submit in class on Friday.' },
  { id: 'm11', channelId: 'c-s5b', authorId: 'u-arjun', at: at(-2, 20, 31), source: { kind: 'native' }, body: 'Individual or group?' },
  { id: 'm12', channelId: 'c-s5b', authorId: 'u-rahul', at: at(-2, 20, 36), source: { kind: 'native' }, body: 'Individual. Ma\'am said so in class.', parentId: 'm11' },
  { id: 'm13', channelId: 'c-s5b', authorId: 'u-rahul', at: at(-1, 18, 2), source: { kind: 'whatsapp', label: 'S5 CSE B (official)', originalSender: 'Lab in-charge' },
    body: 'CN lab record submission on Monday. Programs 1 to 6 must be signed.' },
  { id: 'm14', channelId: 'c-s5b', authorId: 'u-sneha', at: at(-1, 18, 20), source: { kind: 'native' }, body: 'Does program 6 need the output screenshots or just the code?' },
  { id: 'm15', channelId: 'c-s5b', authorId: 'u-nikhil', at: at(-1, 18, 26), source: { kind: 'native' }, body: 'Code and one sample output, last batch did the same.', parentId: 'm14' },
  { id: 'm16', channelId: 'c-s5b', authorId: 'u-rahul', at: at(0, 8, 50), source: { kind: 'telegram', label: 'KTU Updates (channel)' },
    body: 'KTU has published the revised S5 exam schedule. Our series exam dates do not change.' },

  // computer networks
  { id: 'm20', channelId: 'c-cn', authorId: 'u-meera', at: at(-4, 11, 0), source: { kind: 'classroom', label: 'CN, S5 CSE B' },
    body: 'Module 3 slides are uploaded: IPv4 addressing, subnetting, distance vector and link state routing.', resourceIds: ['r-cn-m3'] },
  { id: 'm21', channelId: 'c-cn', authorId: 'u-fathima', at: at(-3, 21, 10), source: { kind: 'native' }, questionId: 'q2',
    body: 'What is the actual difference between flow control and congestion control in TCP? Both slow the sender down.' },
  { id: 'm22', channelId: 'c-cn', authorId: 'u-nikhil', at: at(-3, 21, 34), source: { kind: 'native' }, parentId: 'm21',
    body: 'Flow control protects the receiver: the receiver advertises a window and the sender stays inside it. Congestion control protects the network: the sender guesses capacity from losses and delays and keeps its own congestion window.' },
  { id: 'm23', channelId: 'c-cn', authorId: 'u-fathima', at: at(-3, 21, 40), source: { kind: 'native' }, parentId: 'm21', body: 'So the sender uses the smaller of the two windows?' },
  { id: 'm24', channelId: 'c-cn', authorId: 'u-nikhil', at: at(-3, 21, 42), source: { kind: 'native' }, parentId: 'm21', body: 'Yes, min(rwnd, cwnd).' },
  { id: 'm25', channelId: 'c-cn', authorId: 'u-arjun', at: at(-1, 10, 15), source: { kind: 'native' }, body: 'Malabar\'s 2023 CN paper is in the library, Module 3 has a subnetting question almost every year.', resourceIds: ['r-cn-qp23'] },

  // algorithms
  { id: 'm30', channelId: 'c-daa', authorId: 'u-joseph', at: at(-5, 12, 0), source: { kind: 'classroom', label: 'DAA, S5 CSE B' },
    body: 'Greedy method notes for Module 3 are shared. Read the Dijkstra proof before Thursday.' },
  { id: 'm31', channelId: 'c-daa', authorId: 'u-arjun', at: at(-2, 22, 5), source: { kind: 'native' }, questionId: 'q1',
    body: 'Why does Dijkstra fail when there is a negative edge? The algorithm still finishes.' },
  { id: 'm32', channelId: 'c-daa', authorId: 'u-fathima', at: at(-2, 22, 30), source: { kind: 'native' }, parentId: 'm31',
    body: 'It finishes, but with wrong distances. Dijkstra finalises the closest unvisited vertex and never revisits it. That is only safe if no later path can be shorter, which holds when every edge is non-negative. A negative edge found later can make an already finalised vertex cheaper, and Dijkstra will not update it. Use Bellman-Ford for graphs with negative edges.', resourceIds: ['r-daa-greedy'] },
  { id: 'm33', channelId: 'c-daa', authorId: 'u-arjun', at: at(-2, 22, 41), source: { kind: 'native' }, parentId: 'm31', body: 'That makes sense. Accepting this.' },
  { id: 'm34', channelId: 'c-daa', authorId: 'u-sneha', at: at(-1, 9, 30), source: { kind: 'native' }, questionId: 'q6', body: 'Is the knapsack in the syllabus the 0/1 one or fractional? The notes have both.' },

  // automata
  { id: 'm40', channelId: 'c-flat', authorId: 'u-nikhil', at: at(-1, 23, 2), source: { kind: 'native' }, questionId: 'q4',
    body: 'Can someone explain how to choose the string when using the pumping lemma to show a language is not regular?' },

  // ask
  { id: 'm50', channelId: 'c-ask', authorId: ME, at: at(-1, 19, 5), source: { kind: 'native' }, questionId: 'q3',
    body: 'Is the series exam portion for CN Modules 1 to 3 or only 3?' },
  { id: 'm51', channelId: 'c-ask', authorId: 'u-rahul', at: at(-1, 19, 22), source: { kind: 'native' }, parentId: 'm50',
    body: 'Modules 1 to 3. Ma\'am confirmed in class, and it is in the timetable notice.', resourceIds: ['r-series-tt'] },

  // cn lab
  { id: 'm60', channelId: 'c-cnlab', authorId: 'u-rahul', at: at(-6, 15, 0), source: { kind: 'whatsapp', label: 'CN Lab S5 B', originalSender: 'Lab in-charge' },
    body: 'Lab manual for this semester attached. Program 5 is the TCP file server and client.', resourceIds: ['r-cn-lab'] },
  { id: 'm61', channelId: 'c-cnlab', authorId: 'u-sneha', at: at(-2, 14, 10), source: { kind: 'native' }, body: 'My file client hangs after the first file. Anyone else?' },
  { id: 'm62', channelId: 'c-cnlab', authorId: 'u-arjun', at: at(-2, 14, 25), source: { kind: 'native' }, parentId: 'm61', body: 'You are probably not closing the socket on the server side after sending, so the client keeps waiting for more data.' },

  // study group (private)
  { id: 'm70', channelId: 'c-study', authorId: 'u-fathima', at: at(-1, 21, 0), source: { kind: 'native' }, body: 'Library tomorrow at 4 for DAA? I will bring last year\'s papers.' },
  { id: 'm71', channelId: 'c-study', authorId: ME, at: at(-1, 21, 8), source: { kind: 'native' }, body: 'In. Can we also do subnetting problems?' },

  // DMs
  { id: 'm80', channelId: 'dm-rahul', authorId: 'u-rahul', at: at(-1, 17, 0), source: { kind: 'native' }, body: 'Can you collect the assignment sheets from the back benches on Friday?' },
  { id: 'm81', channelId: 'dm-rahul', authorId: ME, at: at(-1, 17, 3), source: { kind: 'native' }, body: 'Sure.' },
  { id: 'm82', channelId: 'dm-fathima', authorId: 'u-fathima', at: at(0, 7, 45), source: { kind: 'native' }, body: 'Sent you my greedy notes, the Dijkstra page is the useful one.' },

  // commons
  { id: 'm90', channelId: 'c-kc-cn', authorId: 'u-ameen', at: at(-4, 19, 30), source: { kind: 'native' }, questionId: 'q5',
    body: 'Is go-back-N in our syllabus or only selective repeat? Malabar slides cover both.' },
  { id: 'm91', channelId: 'c-kc-cn', authorId: 'u-sanjay', at: at(-4, 20, 2), source: { kind: 'native' }, parentId: 'm90',
    body: 'Both are in Module 2. Past papers ask you to compare them on window size and retransmission, so learn them together.' },
  { id: 'm92', channelId: 'c-kc-daa', authorId: 'u-devika', at: at(-3, 18, 0), source: { kind: 'native' },
    body: 'Uploaded the 2024 DAA question paper from WGEC with answer outlines for the DP questions.', resourceIds: ['r-daa-qp24'] },
  { id: 'm93', channelId: 'c-kc-intro', authorId: 'u-devika', at: at(-8, 10, 0), source: { kind: 'native' }, body: 'Devika, S5 CSE rep at WGEC Thrissur. Happy to share our notes.' },
  { id: 'm94', channelId: 'c-kc-intro', authorId: 'u-ameen', at: at(-7, 12, 0), source: { kind: 'native' }, body: 'Ameen, S5 CSE A at MIT-K Kozhikode.' },
];

// ---------- Resources ----------
export const resources: Resource[] = [
  { id: 'r-series-tt', title: 'Series exam 2 timetable, S5', kind: 'notice', nodeId: 's5', institutionId: 'pce', uploaderId: 'u-examcell', at: at(-3, 10, 5), scope: 'college', pages: 1,
    source: { kind: 'email', label: 'examcell@pce (demo)' }, excerpt: 'Series exam 2 for S5 from Wednesday. CN covers Modules 1 to 3. DAA covers Modules 1 to 3. One paper per day, 9:30 am.' },
  { id: 'r-cn-m3', title: 'CN Module 3 slides: addressing and routing', kind: 'slides', nodeId: 'cn-m3', institutionId: 'pce', uploaderId: 'u-meera', at: at(-4, 11, 0), scope: 'college', pages: 48,
    source: { kind: 'classroom', label: 'CN, S5 CSE B' }, excerpt: 'IPv4 classes, CIDR, subnetting with worked examples, distance vector routing (Bellman-Ford), count-to-infinity, link state routing with Dijkstra.' },
  { id: 'r-cn-qp23', title: 'Computer Networks, series paper 2023', kind: 'question-paper', nodeId: 'cn', institutionId: 'mit', uploaderId: 'u-lakshmi', at: at(-20, 9, 0), scope: 'global', pages: 3,
    source: { kind: 'lms', label: 'MIT-K portal' }, excerpt: 'Q4: Divide 192.168.10.0/24 into 6 subnets. Q7: Compare distance vector and link state routing. Q9: Explain TCP congestion control with slow start.' },
  { id: 'r-cn-lab', title: 'CN lab manual, S5', kind: 'lab-manual', nodeId: 'cn', institutionId: 'pce', uploaderId: 'u-rahul', at: at(-6, 15, 0), scope: 'college', pages: 36,
    source: { kind: 'whatsapp', label: 'CN Lab S5 B' }, excerpt: 'Program 5: TCP file server and client. Close the connection after the transfer so the client sees end of file.' },
  { id: 'r-daa-greedy', title: 'Greedy method notes (Dijkstra, Prim, Kruskal, job sequencing)', kind: 'notes', nodeId: 'daa-m3', institutionId: 'pce', uploaderId: 'u-fathima', at: at(-5, 12, 0), scope: 'college', pages: 14,
    source: { kind: 'classroom', label: 'DAA, S5 CSE B' }, excerpt: 'Dijkstra assumes non-negative edge weights: once a vertex is extracted its distance is final. Counter-example with a negative edge on page 6. Bellman-Ford handles negative edges in O(VE). Prim grows one tree from any start vertex; Kruskal adds the cheapest edge that makes no cycle. Job sequencing: sort jobs by profit and put each in the latest free slot on or before its deadline. Greedy-choice property: a locally best choice can be extended to an optimal solution.' },
  { id: 'r-daa-qp24', title: 'DAA, university paper 2024 with DP outlines', kind: 'question-paper', nodeId: 'daa', institutionId: 'wgec', uploaderId: 'u-devika', at: at(-3, 18, 0), scope: 'global', pages: 5,
    source: { kind: 'native' }, excerpt: 'Q11: 0/1 knapsack with dynamic programming, table method. Q12: Matrix chain multiplication. Q14: Prove Dijkstra correct for non-negative weights.' },
  { id: 'r-flat-pump', title: 'Pumping lemma worked examples', kind: 'notes', nodeId: 'flat-m2', institutionId: 'wgec', uploaderId: 'u-sanjay', at: at(-12, 18, 0), scope: 'global', pages: 6,
    source: { kind: 'telegram', label: 'WGEC CSE notes' }, excerpt: 'Pick a string that depends on p, like a^p b^p. Split xyz with |xy| <= p, so y is all a. Pump y and the count of a no longer matches b.' },
];

// ---------- Questions ----------
export const questions: Question[] = [
  { id: 'q1', messageId: 'm31', status: 'resolved', acceptedMessageId: 'm32', nodeId: 'daa-m3' },
  { id: 'q2', messageId: 'm21', status: 'answered', nodeId: 'cn-m4' },
  { id: 'q3', messageId: 'm50', status: 'answered', nodeId: 'cn' },
  { id: 'q4', messageId: 'm40', status: 'open', nodeId: 'flat-m2' },
  { id: 'q5', messageId: 'm90', status: 'answered', nodeId: 'cn-m2' },
  { id: 'q6', messageId: 'm34', status: 'open', nodeId: 'daa-m3' },
];

// ---------- Knowledge entries (kept answers) ----------
export const knowledge: KnowledgeEntry[] = [
  { id: 'k1', title: 'Why Dijkstra gives wrong answers with negative edges', nodeId: 'daa-m3', institutionId: 'pce', authorId: 'u-fathima', fromQuestionId: 'q1', scope: 'college', at: at(-2, 22, 41),
    usedBy: 212, checkedBy: 'u-joseph', licence: 'CC BY 4.0',
    body: 'Dijkstra finalises the closest unvisited vertex and never revisits it. That is safe only when no later path can be shorter, which holds when all edges are non-negative. A negative edge discovered later can lower the cost of a vertex that is already final, and Dijkstra will not update it. Use Bellman-Ford when negative edges are possible.',
    citations: [{ kind: 'message', id: 'm32' }, { kind: 'resource', id: 'r-daa-greedy' }] },
  { id: 'k4', title: 'Prim or Kruskal: which one to write in the exam', nodeId: 'daa-m3', institutionId: 'mit', authorId: 'u-ameen', scope: 'global', at: at(-9, 21, 0),
    usedBy: 88, licence: 'CC BY 4.0',
    body: 'Both give a minimum spanning tree. Kruskal sorts all edges and adds the cheapest one that does not make a cycle, so it suits sparse graphs and is easy to trace by hand. Prim grows one tree from a start vertex, so it suits dense graphs. If the question gives an edge list, trace Kruskal; if it gives an adjacency matrix, trace Prim.',
    citations: [{ kind: 'resource', id: 'r-daa-greedy' }] },
  { id: 'k5', title: 'Fractional knapsack is greedy, 0/1 knapsack is not', nodeId: 'daa-m3', institutionId: 'wgec', authorId: 'u-devika', scope: 'global', at: at(-6, 19, 0),
    usedBy: 141, licence: 'CC BY-SA 4.0',
    body: 'Taking items in order of value per kilogram is optimal only when you may take a fraction of an item. With whole items only, a high-ratio item can block a better combination, so 0/1 knapsack needs dynamic programming (Module 4).',
    citations: [{ kind: 'resource', id: 'r-daa-qp24' }] },
  { id: 'k6', title: 'Subnetting into 6 subnets: why /27, not /26', nodeId: 'cn-m3', institutionId: 'pce', authorId: 'u-nikhil', scope: 'college', at: at(-1, 22, 0),
    usedBy: 34, licence: 'CC BY 4.0',
    body: 'Six subnets need 3 borrowed bits, because 2 bits give only 4 subnets. A /24 plus 3 bits is /27: 8 subnets of 32 addresses, 30 usable hosts each. /26 is only 4 subnets.',
    citations: [{ kind: 'resource', id: 'r-cn-m3' }, { kind: 'resource', id: 'r-cn-qp23' }] },
  { id: 'k2', title: 'Go-back-N and selective repeat are both in Module 2', nodeId: 'cn-m2', institutionId: 'wgec', authorId: 'u-sanjay', fromQuestionId: 'q5', scope: 'global', at: at(-4, 20, 2),
    usedBy: 57, licence: 'CC BY 4.0',
    body: 'Both protocols are in the data link layer module. Past papers usually ask for a comparison on window size and retransmission, so study them together.',
    citations: [{ kind: 'message', id: 'm91' }] },
  { id: 'k3', title: 'Choosing the string for the pumping lemma', nodeId: 'flat-m2', institutionId: 'wgec', authorId: 'u-sanjay', scope: 'global', at: at(-12, 18, 0),
    usedBy: 309, licence: 'CC BY 4.0',
    body: 'Pick a string whose length depends on p, such as a^p b^p. Because |xy| is at most p, y contains only a. Pumping y changes the number of a without changing b, so the pumped string leaves the language.',
    citations: [{ kind: 'resource', id: 'r-flat-pump' }] },
];

// ---------- Deadlines ----------
export const deadlines: Deadline[] = [
  { id: 'd1', title: 'CN Assignment 2 (Module 3, handwritten)', due: at(2, 9, 0), nodeId: 'cn-m3', institutionId: 'pce', sourceMessageId: 'm10' },
  { id: 'd2', title: 'Semester fee payment', due: at(2, 17, 0), nodeId: 's5', institutionId: 'pce', sourceMessageId: 'm2' },
  { id: 'd3', title: 'CN lab record, programs 1 to 6 signed', due: at(4, 9, 0), nodeId: 'cn', institutionId: 'pce', sourceMessageId: 'm13' },
  { id: 'd4', title: 'Series exam 2 begins', due: at(6, 9, 30), nodeId: 's5', institutionId: 'pce', sourceMessageId: 'm1' },
];
