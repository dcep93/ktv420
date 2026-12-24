import { CatalogLyrics } from './CatalogLyrics';
import { listTracks, transaction } from '../features/local/library';
import { summarizeCollections } from '../features/local/savedCollections';
import { localPlaylistLink } from '../features/local/playlistPage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { listCollections, deleteCollectionAudio } from '../features/local/collections';
import { collectionLink, type SavedCollectionSummary } from '../features/local/savedCollections';
import OverlayIcon from './OverlayIcon';
import './saved.css';

// Read just the cover from local storage, never the five audio files.
function Cover({id, fallback}: {id:string;fallback:string}) {
  const box = useRef<HTMLSpanElement>(null);
  const [src,setSrc] = useState('');
  useEffect(()=>{
    let closed=false, url='';
    const observer=new IntersectionObserver(entries=>{
      if (!entries.some(entry=>entry.isIntersecting))return;
      observer.disconnect();
      void transaction<Blob|undefined>(['audio'],'readonly',(tx,done)=>{
        const request=tx.objectStore('audio').get(id+'/artwork');
        request.onsuccess=()=>done(request.result?.blob);
      }).catch(()=>undefined).then(blob=>{
        if (closed) return;
        if (blob)url=URL.createObjectURL(blob);
        setSrc(url||fallback);
      });
    },{rootMargin:'200px'});
    observer.observe(box.current!);
    return ()=>{closed=true;observer.disconnect();if(url)URL.revokeObjectURL(url);};
  },[id,fallback]);
  return <span ref={box}>{src?<img alt="" src={src} onError={()=>setSrc(src===fallback?'':fallback)}/>:<OverlayIcon name="music"/>}</span>;
}

export default function SavedPage() {
  const transferLink = (path?: string) => { const params = new URLSearchParams(); const extension = new URLSearchParams(location.search).get('extension'); if (extension) params.set('extension', extension); if (path) params.set('export', path.replace('/', '.')); return `/transfer${params.size ? `?${params}` : ''}`; };
  const [query,setQuery]=useState('');
  const [songs,setSongs]=useState<{path:string;id:string;row:number;title:string;artist:string;artwork:string}[]>([]);
  const [collections, setCollections] = useState<SavedCollectionSummary[] | null>(null);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState('');
  const [deleting, setDeleting] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const refreshRevision = useRef(0);
  const refresh = useCallback(async () => {
    const revision = ++refreshRevision.current;
    try {
      const [lists,tracks]=await Promise.all([listCollections(),listTracks()]);
      if(revision!==refreshRevision.current)return;
      const byID = new Map(tracks.map(t=>[t.id,t]));
      const seen = new Set<string>();
      setSongs(lists.flatMap(list=>list.trackIds.flatMap((id,row)=>{
        const track=byID.get('spotify-'+id);
        if (track?.status!=='ready'||seen.has(track.id)) return [];
        seen.add(track.id);
        return [{path:list.path,id:track.id,row,title:track.title,artist:track.artist,artwork:String(track.metadata?.trackArtworkSrc||list.tracks?.[row]?.trackArtworkSrc||list.artwork||'')}];
      })));
      const response = {collections:summarizeCollections(lists,tracks)};
      if (revision === refreshRevision.current) { setCollections(response.collections); setError(''); }
    } catch (reason) { if (revision === refreshRevision.current) setError(reason instanceof Error ? reason.message : String(reason)); }
  }, []);
  const removeAudio = async (path: string) => {
    if (deleting) return;
    setDeleting(path); setDeleteError('');
    try {
      await deleteCollectionAudio(path);
      setConfirmDelete('');
      await refresh();
    } catch (reason) { setDeleteError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setDeleting(''); }
  };
  useEffect(() => {
    document.title = 'Catalog · ktv420';
    const poll = setInterval(() => { if (!document.hidden) void refresh(); }, 2500);
    const timer = setTimeout(() => { void refresh(); }, 0);
    const visible = () => { if (!document.hidden) void refresh(); };
    window.addEventListener('focus', visible);
    return () => { clearTimeout(timer); clearInterval(poll); window.removeEventListener('focus', visible); };
  }, [refresh]);
  const needle=query.trim().toLowerCase();
  const matches=needle ? songs.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(needle)) : [];
  return <main className="iframe-page saved-page"><section className="saved-content">
    <header><a className="app-title" href="/">ktv420</a><h1>Catalog</h1><a className="transfer-import" href={transferLink()}>Import playlist</a></header>
    {!!collections?.length && <CatalogLyrics />}
    {!!collections?.length&&<input className="catalog-search" type="search" aria-label="Search catalog" placeholder="Playlist, song or artist" value={query} onChange={e=>setQuery(e.target.value)}/>}
    {needle && !matches.length && !collections?.some(c=>c.title.toLowerCase().includes(needle)) && <p role="status">No matches</p>}
    {!!matches.length&&<ul className="catalog-hits" aria-label="Matching tracks">{matches.map(track=>
      <li key={track.path+'/'+track.row+'/'+track.id}>
        <a href={localPlaylistLink(track.path,new URLSearchParams(location.search).get('extension'))+'&ktv420='+(track.row+1)}>
          <Cover id={track.id} fallback={track.artwork}/><span>{track.title}</span><small>{track.artist}</small>
        </a>
      </li>)}</ul>}
    {error ? <div className="saved-empty"><p role="status">{error}</p><nav><button onClick={() => void refresh()}>Refresh</button></nav></div>
      : collections === null ? <p role="status">Loading…</p> : collections.length === 0 ? <div className="saved-empty"><p>Capture or import a playlist or album to add it here.</p><a href="https://open.spotify.com/">Open Spotify</a></div>
      : <ol className="saved-collections">{collections.filter(c=>c.title.toLowerCase().includes(needle)).map(collection => <li key={collection.path}><div className="saved-row"><a href={localPlaylistLink(collection.path, new URLSearchParams(location.search).get('extension'))}>
        {collection.artwork ? <img src={collection.artwork} alt="" /> : <span className="saved-artwork"><OverlayIcon name="music" /></span>}
        <span className="saved-copy"><strong>{collection.title || (collection.path.startsWith('album/') ? 'Saved album' : 'Saved playlist')}</strong>
          <span>{collection.captured} of {collection.total} captured · {collection.ready} ready</span></span>
        <span className="saved-arrow" aria-hidden="true">↗</span>
      </a><a className="saved-local-link" href={collectionLink(collection.path)} aria-label={`Open ${collection.title || 'collection'} in Spotify`}>{collection.captured < collection.total ? 'Finish capturing in Spotify' : 'Spotify'}</a><a className="saved-local-link" href={transferLink(collection.path)} aria-label={`Export ${collection.title || 'collection'}`}>Export</a><details className="catalog-more"><summary aria-label={`More for ${collection.title}`}>•••</summary><button className="saved-delete" aria-label={`Delete local audio for ${collection.title || 'this collection'}`} title="Delete local audio"
        disabled={!collection.captured || !!deleting} onClick={() => { setConfirmDelete(collection.path); setDeleteError(''); }}><OverlayIcon name="trash" /> Delete audio</button></details></div>
      {confirmDelete === collection.path && <div className="saved-confirm">
        <p>Delete this collection’s local originals and stems? Songs shared with other playlists will be kept.</p>
        {deleteError && <p role="alert">{deleteError}</p>}
        <div><button className="saved-delete-confirm" disabled={!!deleting} onClick={() => void removeAudio(collection.path)}>{deleting === collection.path ? 'Deleting…' : 'Delete local audio'}</button>
          <button disabled={!!deleting} onClick={() => { setConfirmDelete(''); setDeleteError(''); }}>Cancel</button></div>
      </div>}
      </li>)}</ol>}
  </section></main>;
}
