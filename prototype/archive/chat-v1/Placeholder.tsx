import { MenuButton } from '../shell/Shell';

/** Stand-in for pages built in later layers. Says plainly what will land here. */
export function Placeholder({ title, layer, lines }: { title: string; layer: string; lines: string[] }) {
  return (
    <div className="flex h-full flex-col bg-sheet">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-rule px-3 sm:px-5">
        <MenuButton />
        <h1 className="text-[15.5px] font-semibold">{title}</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-10 sm:px-10">
        <div className="anim-appear max-w-read">
          <p className="label-caps text-ink-3">{layer}, not built yet</p>
          <h2 className="title-read mt-2">{title}</h2>
          <ul className="mt-5 space-y-3">
            {lines.map((l) => (
              <li key={l} className="kept ml-3.5">
                {l}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export const HomePage = () => (
  <Placeholder
    title="Home"
    layer="Layer 3"
    lines={[
      'One feed from WhatsApp, Classroom, email, the college portal and Telegram, each item tagged with its source.',
      'A strip of upcoming deadlines pulled out of those messages.',
    ]}
  />
);
export const LibraryPage = () => (
  <Placeholder
    title="Library"
    layer="Layer 4"
    lines={[
      'Notes, slides and question papers, browsed by KTU > CSE > S5 > subject > module.',
      'Search across messages, resources and kept answers.',
    ]}
  />
);
export const AskPage = () => (
  <Placeholder
    title="Ask"
    layer="Layer 5"
    lines={[
      'Ask a question and get an answer written only from your sources, with numbered citations.',
      'When nothing in your sources covers it, it says so instead of guessing.',
    ]}
  />
);
export const ExplorePage = () => (
  <Placeholder
    title="Explore"
    layer="Layer 7"
    lines={[
      'The syllabus tree with everything hanging off it, scoped to My class, My college or Global.',
      'Private channels never appear outside their members.',
    ]}
  />
);
