import {encodeMp3Set} from './src/features/local/audio/mp3';
import {MP3_NAMES} from './src/features/local/audio/mp3Types';
import {connectTransfer} from './src/features/local/transfer/client';
import {digest,bundleAssets,MANIFEST,type Bundle} from './src/features/local/transfer/manifest';
import {openZip,openFolder} from './src/features/local/transfer/archive';
import {exportPlaylist,importPlaylist} from './src/features/local/transfer/transfer';
import {getCachedChordTimeline} from './src/features/stems/services/indexedDbClient';
import {CHORD_ANALYZER_VERSION} from './src/features/stems/player/chordAnalyzer';
import {ZipWriter,BlobWriter,BlobReader} from '@zip.js/zip.js';
const report=document.querySelector('#status')!,button=document.querySelector<HTMLButtonElement>('#run')!;
button.onclick=async()=>{
 button.disabled=true;try {
  // Simulate a confirmed lyric miss without making an external request.
  const client={...connectTransfer(),prepareLyrics:async()=>null},signal=new AbortController().signal;
  const rate=44100,frames=rate*8;
  const left=Float32Array.from({length:frames},(_,i)=>{
    const phase=2*Math.PI*i/rate;
    return .08*(Math.sin(220*phase)+Math.sin(261.63*phase)+Math.sin(329.63*phase));
  });
  const audio={left,right:left,sampleRate:rate};
  report.textContent='Encoding synthetic audio…';
  const encoded=await encodeMp3Set(audio,{drums:audio,bass:audio,other:audio,vocals:audio});
  const ids=['standaloneA','standaloneB'];const bundle:Bundle={format:'ktv420-playlist',version:2,collection:{path:'album/0000000000000000000007',title:'Standalone verification',artwork:'',trackIds:ids,complete:true},tracks:[]};
  for(const id of ids){const files={} as Bundle['tracks'][number]['files'];for(const name of MP3_NAMES)files[name]={path:`tracks/${id}/${name}.mp3`,bytes:encoded.files[name].size,sha256:await digest(encoded.files[name])};bundle.tracks.push({id,title:id==='standaloneA'?'Synthetic One':'Synthetic Two',artist:'Local test fixture',sampleRate:rate,frames,encoding:encoded.encoding,crop:'0-0',artworkUrl:'',files});}
  const out=new BlobWriter(),writer=new ZipWriter(out,{level:0});
  for(const track of bundle.tracks)for(const name of MP3_NAMES)await writer.add(track.files[name].path,new BlobReader(encoded.files[name]));
  await writer.add(MANIFEST,new BlobReader(new Blob([JSON.stringify(bundle)])));const zip=await writer.close();
  const source=await openZip(zip,signal);await importPlaylist(client,source,signal,p=>{report.textContent=p.label;});await source.close();
  const chunks:Uint8Array<ArrayBuffer>[]=[];await exportPlaylist(client,bundle.collection.path,new WritableStream({write:c=>{chunks.push(Uint8Array.from(c));}}),signal,()=>{});
  const exported=await openZip(new Blob(chunks),signal),files:File[]=[];
  for(const asset of bundleAssets(exported.bundle)){const blob=await exported.read(asset,signal);if(await digest(blob)!==asset.sha256)throw new Error('Bytes changed');const file=new File([blob],asset.path);Object.defineProperty(file,'webkitRelativePath',{value:`Playlist/${asset.path}`});files.push(file);}
  const manifest=new File([JSON.stringify(exported.bundle)],MANIFEST);Object.defineProperty(manifest,'webkitRelativePath',{value:`Playlist/${MANIFEST}`});files.push(manifest);
  const folder=await openFolder(files,signal);const result=await importPlaylist(client,folder,signal,()=>{});await exported.close();await folder.close();
  report.textContent='Checking automatic harmony without lyrics…';
  for (const id of ids) {
    const read=()=>getCachedChordTimeline('spotify-'+id);
    let cache=await read();
    for(let tries=0;tries<150 && cache?.analyzerVersion!==CHORD_ANALYZER_VERSION;tries++) {
      await new Promise(resolve=>setTimeout(resolve,100));
      cache=await read();
    }
    if(!cache?.timeline.length || cache.analyzerVersion!==CHORD_ANALYZER_VERSION)throw Error('Missing harmony for '+id);
  }
  report.textContent=`PASS · Automatic harmony cached for both songs without lyrics. ZIP import, export bytes and extracted folder verified (${result.skipped} already ready). Open Catalog to test playback.`;
 }catch(error){report.textContent=`FAIL: ${error instanceof Error?error.stack:error}`;}finally{button.disabled=false;}
};
