import { matchesStatus } from '../features/local/playlistFilter';
import { recentTracks } from '../features/local/recents';
type Row = { id: string; status: string; frames: number; sampleRate: number; title: string };
export function PlaylistTools({
  path,
  title,
  artwork,
  rows,
  query,
  filter,
  search,
  choose,
  resume,
}: {
  path: string;
  title: string;
  artwork: string;
  rows: Row[];
  query: string;
  filter: string;
  search: (value: string) => void;
  choose: (value: string) => void;
  resume: (index: number, seconds: number) => void;
}) {
  const last = recentTracks().find(
    (r) => r.path === path && rows[r.row]?.id === r.id && rows[r.row]?.status === 'ready',
  );
  const ready = rows.filter((r) => r.status === 'ready');
  const minutes = Math.round(ready.reduce((total, r) => total + r.frames / r.sampleRate, 0) / 60);
  return (
    <section className="playlist-tools">
      <div className="playlist-summary">
        {artwork && <img width="54" height="54" alt="" src={artwork} />}
        <div>
          <h1>{title}</h1>
          <small>
            {ready.length} / {rows.length} ready{ready.length > 0 && <> · {minutes || '<1'} min</>}
          </small>
        </div>
        {last && <button onClick={() => resume(last.row, last.seconds)}>Resume · {rows[last.row].title}</button>}
      </div>
      <div className="playlist-filters">
        <input
          type="search"
          aria-label="Search playlist"
          placeholder="Song or artist"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {['All', 'Ready', 'Processing', 'Missing', 'Failed'].map(
          (label) =>
            (label === filter || label === 'All' || rows.some((r) => matchesStatus(r.status, label))) && (
              <button key={label} aria-pressed={filter === label} onClick={() => choose(label)}>
                {label}
              </button>
            ),
        )}
      </div>
    </section>
  );
}
