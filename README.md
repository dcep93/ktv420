# ktv420

[Open ktv420](https://ktv420.web.app) to import a playlist, listen, remix and visualize music locally. The website owns your audio library. **No extension is needed for imported music.**

The optional [Chrome extension](https://chromewebstore.google.com/detail/ktv420/kmkbecinmhkfihahalgclomhcicmoiia) captures Spotify. Click **k** to open the full hosted capture playlist as an iframe overlay over Spotify. Song links open the mixer on ktv420.web.app. A persistent background worker separates recordings while capture continues and writes directly into the same website library used by the overlay and standalone app.

## Getting started

- [Play Out Of The Woods](https://ktv420.web.app/demo) in the mixer. Opening the demo downloads four prepared MP3s (36 MiB total) from Firebase Hosting. No account, extension or model is required.

- **Import:** Catalog → Import playlist → ZIP or extracted folder. Open the imported playlist, then a prepared song. Entering a track starts paused; track endings advance normally.
- **Capture:** install extension 7.8.0, reload Spotify, open a playlist/album, click **k** to open the overlay, then click the **k** inside the overlay. The overlay chooses missing songs; Spotify records one at a time. Separation continues after closing either view and Settings pauses/resumes the same queue. Finished tracks appear directly in the website library, with no import step or second prepared-audio copy. Monitor volume does not change captured samples. Raw audio is staged during playback; only the verified tail and commit remain at handoff. The scheduler receives completion immediately. Settings → Download capture diagnostics exports the last 20 capture traces locally, including startup retries and media-boundary handoff timings. Reconnecting only the view preserves an active recording and resumes its playlist queue.
- **Discover Weekly:** In Spotify’s web player, click the underlined **Discover Weekly** title or focus it and press Enter or Space. Each click saves a new private Spotify playlist named `Discover Weekly · YYYY-MM-DD` using your local date. The extension creates or reuses the **Discover Weekly** folder in Your Library, puts the newest copy first, and opens its ktv420 overlay. Click **k** inside the overlay to start capture. The original weekly playlist stays unchanged.
- **Share:** Catalog → Export → Save ZIP. Upload to Dropbox yourself. Your friend downloads and imports the ZIP or extracted folder. No Dropbox integration, extension, model download or separation is needed for imported prepared audio.
- **Replay:** `/replay` accepts a recorded mix JSON. Import the required playlist audio, then open the recording in the website mixer. Export MP3 renders the performance locally.

`/` shows setup and the architecture diagram. `/catalog` shows the library. `/playlist?id=album.ID` and `/playlist?id=playlist.ID` open a saved collection. Append `&ktv420=1` for its first track (one-based). Close returns to the catalog on the website; in Spotify, it closes the overlay and pauses playback/capture. Spotify links support `?ktv420` and one-based `?ktv420=1`. No Spotify tab IDs are used in URLs.

## Clean break in version 7

The background worker saves finished audio into the website library. Spotify overlays must read library status through the extension relay: their IndexedDB can be isolated from the top-level website, even with the same website origin. Version 7.6 recovers existing 7.x extension captures and prepared stems automatically. There is no migration from pre-v7 databases or old isolated overlay libraries, and no support for old extension protocols or version-1 playlist packages. Exported version-2 packages round-trip originals, four stems, metadata, timing, shared gain, artwork and ordered membership, including repeated songs. Audio bytes are copied without recompression.

Old extension databases are neither opened nor automatically deleted. Removing the extension does not affect website audio, but removes temporary recordings not yet committed to the website library. Clearing website data does. Requesting persistent storage may be denied; the app reports this and retains export/deletion controls. Both origins use normal browser quotas, with no `storage` or `unlimitedStorage` permission.

## Responsibilities

The website owns catalog, audio, capture scheduling, separation, encoding, playback, effects, visualizers, recording and import/export. Audio stays on the computer; there is no audio-processing backend, Cloud Run service or GCS audio store. Firebase Hosting serves static app files. Pinned model weights download as data.

The extension owns Spotify discovery, DOM transport, precise Float32 capture, a temporary durable raw buffer, background-document lifetime, and a metadata-only status cache. The hosted background worker reads verified raw chunks, commits an original to the website library, and atomically replaces it with validated MP3s. Only then is the temporary extension recording acknowledged and removed. A crash after commit retries acknowledgment without rerunning inference. Legacy prepared copies are imported once for upgrade recovery. Closing the overlay stops capture; separation continues independently.

Chrome’s host-permission exemption lets the nested website iframe access the same IndexedDB as a standalone website tab. No storage-access prompt is needed. Separation recovers interrupted work from stored raw inputs. Browser Web Locks coordinate separation, import and deletion. The existing Demucs model, WebGPU worker and MP3 worker remain. Supported GPU devices use explicitly requested WebGPU; initialization failure is visible rather than silently switching the entire job to CPU. The settings page provides a CPU/WASM option.

## Audio

Capture verifies the actual Spotify media is paused at zero, arms capture, then starts playback at 1×. Existing sample-clock, source-identity, natural-end and missing-block checks remain. Failures include the current phase and recent media observations in Spotify’s console and `ktv420:last-capture-failure` Session Storage. Logs contain no audio and are never uploaded.

Raw capture is limited to 1 GiB per song. Processing preserves Float32 precision until a local worker encodes the original and four stems as 320 kbps stereo MP3. All files share timing, gapless metadata and a common headroom gain, restored on playback. Four minutes across five MP3s takes about 48 MB. MP3 storage is lossy; ZIP export adds no new compression loss. Large playlist exports stream to disk, and imports commit one song at a time.

On a Mac, start a song in the mixer once to give ktv420 the media keys. Use **Previous** (⏮), **Play/Pause** (⏯) and **Next** (⏭) even with the tab in the background. Track changes follow the mixer's ready-song order and are disabled during mix recording. If another app takes over the keys, press Play in ktv420 again.

The mixer retains independent tempo/pitch, effects, linked faders, mute, spotlight, visualizers, fullscreen scenes, JSON performance recording and MP3 performance export. A shared master compressor and soft safety ceiling let the existing faders boost the combined mix while keeping rendered sample peaks below −1 dBFS. All stems receive the same approximately 6 ms master delay; visual timing accounts for it and MP3 performance export removes it without shortening the recording. Individual effects retain their intentional timing behavior. Strong boosts can audibly compress or saturate; the sample ceiling is not a true-peak guarantee after MP3 encoding. Settings carry between tracks. Playback and replay do not depend on Spotify transport, browser-extension IDs or an extension connection.

Each effect has a single percentage slider. Zero bypasses the effect. Double-click a slider to reset it. Separation estimates tempo from up to 36 seconds of drums. Harmonizer adds a sixth below on the left or a third above on the right. At ±50% the original and harmony have equal weight. At ±100% only the harmony plays. It works best on a single melody and follows sustained key changes detected in the bass and accompaniment. The harmony voice uses the same Signalsmith Stretch engine as the pitch slider, with vocal formant compensation. Its live processing adds about 60 ms to the harmony voice at 44.1 or 48 kHz. Older tracks use a local analysis cache. The demo includes the measured values.

For layered vocals, select **Vocals → Effect → Lead Harmonizer**. Try +50% for the original stem with a third above, or +100% to hear the harmony alone. Switch back to **Harmonizer** at the same slider position to compare. The original mode shifts the entire stem. Lead Harmonizer tracks the dominant melody and reinforces its harmonics only in the added voice. Voices close in pitch or sharing overtones can still bleed through, and a louder backing singer can take the lead.

On first selection the stem plays unchanged while a background worker finds the melody. The browser caches a pitch map locally (about 24 KB per minute) and removes it with the song. Lead isolation uses 17 ms of the existing harmony lookahead, keeping the same total delay. Replay and MP3 export prepare the map before rendering the song.

Visualizer intensity follows each source stem before the volume slider and effects. Moving the slider to zero leaves the visuals active. Use Mute to hide a stem’s contribution to a scene.

Choose a scene and click **Watch** for a full window. The arrows change scenes, Space toggles playback and Escape returns to the mixer. Beach, Aquarium, Highway, GTA 6, GTA 6 Zoom, Night City and Stem Weather use WebGL2 where available, with Canvas fallback. For a local timing and context-recovery check, open `/cinema-preview.html` on the Vite development server.

## Choreo

Open [Out Of The Woods](https://ktv420.web.app/demo), choose **Choreo** under Scenes, pick a venue and enter **Watch**. *Afterglow* starts in darkness. One blue downlight gives way to three. They snap to shades of violet on the first vocal downbeat. The first two bell phrases light the neighboring trusses, first left, then right. Each chorus brings more of the stage into play until the entire rig opens in the final chorus.

The demo’s **Resonance Plate** uses the [original 2014 *1989* cover](https://music.apple.com/us/album/1989/1440935467). Library tracks use their own artwork.

Choose Garden for the full concert rig, Fox Theatre for a view through the proscenium or Lagoon for reflections on water. Nova, Vesper and Midnight take the show outdoors. In **Watch**, click the venue name between the arrows to switch without restarting. The mixer remembers your choice on this device.

Choreo appears only for registered songs, including library tracks titled Out Of The Woods by Taylor Swift. One [song JSON](frontend/app/src/features/stems/player/visuals/choreo/out-of-the-woods.json) controls the moving lights over six fixed backdrops. See [Editing Choreo](docs/choreo.md) to preview cues, adjust the lighting or register a song.

## Lyrics and chord sheets

Open **Catalog** to prepare lyrics and harmony for existing songs. The two counts advance independently. You can pause and resume, or use **Retry missing** after a failed lookup. New Spotify captures look up lyrics during separation. Playlist import uses included lyrics first. When lyrics are missing, preparation sends the title, artist and duration to [LRCLIB](https://lrclib.net/docs). Audio stays on your computer.

Captures and imports queue local harmony analysis once the stems are saved. The player loads a cached scan or automatically starts one when the audio is ready. Playback can start immediately, and a failed lyric lookup never blocks harmony.

Check **Lyrics** beside the song title in the mixer or beside **Mixer** in **Watch**. The selected visual keeps running. Lyrics and the vocal Pitch Ribbon appear together over a scene or above the individual signal displays. The current line turns pink, and a countdown previews entrances after timed breaks. Click a line or the ribbon to seek, even with vocals muted.

- With synced words, check **Chords** at the top of the lyrics overlay to place chord changes above the words. Harmony scan controls appear beside the checkbox. Enhanced LRC word timestamps guide placement. With line timestamps alone, the player estimates word positions within each line.
- On instrumentals and songs without synced lyrics, **Lyrics** opens a chord timeline automatically. Click a chord to jump to its start. The strip shows five seconds behind the playhead and fifteen seconds ahead. Gaps indicate that the analyzer couldn't identify a chord.

Both displays follow the pitch slider. If the entire scan is unclear, the player shows elapsed time and song progress.

Uncheck **Chords** to adjust lyric timing or replace the LRC file. Use **−** or **+** for 0.1-second corrections and click the offset to reset. Use **Add LRC** or **Replace LRC** to choose a local timestamped file. Lyrics and timing adjustments are saved with each track and included in version-2 playlist exports. Older packages still work. Playback reads saved lyrics locally, with no lyrics service request. Loading the website itself still needs a connection.

## Development

Node 22+ and desktop Chrome 121+ (current Chrome recommended):

```sh
cd frontend/app
npm ci
npm test
npm run lint
npm run build
cd ../..
node scripts/build-extension.mjs
```

This stages `dist/extension-candidate`, `dist/ktv420-extension.zip` and `site/player`. The root homepage is generated from the same app build. Publish the website before installing the extension candidate. Then run `node scripts/build-extension.mjs --install`, reload the unpacked extension at the existing `extension` folder, and refresh Spotify. GitHub Actions publishes the website and retains the Store ZIP as an artifact.

`npm run dev` serves the website on port 5174. Localhost storage is independent of production. Top-level website pages can receive pending captures from the extension. Spotify controls are available only through the packaged overlay frame, bound to its enclosing Spotify tab. The hosted origin must be exactly `https://ktv420.web.app`; the production relay is intentionally unavailable on localhost. Development harnesses are excluded from the published build:

- `/choreo-preview.html` shows the 100 cues of Afterglow in ten chapters with simulated stem levels. Switch venues on a paused frame or press **F** to watch the silent performance.
- `/standalone-preview.html` checks ZIP and folder transfers and automatic harmony caching on two synthetic tracks without lyrics.
- `/benchmark.html`: explicit WebGPU/WASM model verification with cold and warm timings.
- `/capture-precision-preview.html`: real audio block/boundary checks with synthetic signals; it does not impersonate Spotify.
- `/ribbon-seek-preview.html` runs silent checks for all three ribbon timelines, the lyrics overlay, chord analysis, Ink Tank, Watch and the seek slider. It tests repeated seeks against the visible frame, slider release and cancellation, lost capture, focus loss, keyboard input and track boundaries. Open `?live` for lyrics or `?live&instrumental` for the chord timeline. The development-only `window.sliderProbe` exposes the transport and recorded seeks for native browser drag checks.
- Existing effect/visualizer preview pages exercise the unchanged mixer.

See [architecture](docs/architecture.md) for databases, protocol and failure handling. Browser verification and outstanding hardware checks are recorded in [verification notes](docs/standalone-library-verification.md). Historical measurements under `docs/` describe their original revisions, not a new performance guarantee.
