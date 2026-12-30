// Runs in Spotify's MAIN world. Keep library writes behind a trusted title
// activation, outside the capture bridge's window message handlers.
(() => {
  const folderName = 'Discover Weekly';
  const action = 'Save a private copy of Discover Weekly in Spotify and open ktv420';
  const overlayOpen = () => new URLSearchParams(location.search).has('ktv420');
  let bound, busy = false, notice;

  function weeklyPage() {
    const id = location.pathname.match(/^\/playlist\/([A-Za-z0-9]{22})\/?$/)?.[1];
    if (!id) return;
    const title = document.querySelector('[data-testid="entity-header"] h1');
    if (!title) return;

    // Spotify provides both the rendered playlist and its service registry
    // above the header. Match the route too, as SPA navigation can reuse it.
    const uri = 'spotify:playlist:' + id;
    const key = Object.keys(title).find(name => name.startsWith('__reactFiber$'));
    let weekly = false;
    for (let node = title[key]; node; node = node.return) {
      const props = node.memoizedProps;
      // React can keep the latest props on the alternate tree.
      for (const current of [props, node.alternate?.memoizedProps]) {
        const metadata = current?.metadata ?? current?.playlist?.metadata;
        if (metadata?.uri === uri && metadata.formatListData?.type === 'discover-weekly') weekly = true;
      }
      if (weekly && props?.platform?.getRegistry) return { title, uri, registry: props.platform.getRegistry() };
    }
  }

  function showNotice(message, link, persistent = false) {
    notice?.remove();
    const element = notice = document.createElement('div');
    element.className = 'ktv420-weekly-notice';
    element.setAttribute('role', 'status');
    element.textContent = message;
    if (link) {
      const anchor = document.createElement('a');
      anchor.href = link;
      anchor.textContent = 'Open copy in ktv420';
      element.append(' ', anchor);
    }
    document.body.append(element);
    if (!persistent) setTimeout(() => element.remove(), 12000);
    return element;
  }

  function findFolder(root, matches) {
    return root.items.find(item => item.type === 'folder' && matches(item));
  }

  async function save({ uri, registry }) {
    busy = true;
    const progress = showNotice('Saving Discover Weekly to Spotify…', null, true);
    let link;
    let failure = 'Spotify could not load Discover Weekly. Reload Spotify and try again.';
    try {
      const playlists = registry.resolve(Symbol.for('PlaylistAPI'));
      const library = registry.resolve(Symbol.for('RootlistAPI'));
      // Spotify validates completeness and revision, including virtualized rows.
      const source = await playlists.getCopySource(uri, {});
      const root = await library.getContents();
      if (weeklyPage()?.uri !== uri || overlayOpen()) return;
      failure = 'Could not open the Discover Weekly folder in Spotify.';
      const folder = findFolder(root, item => item.name === folderName)
        ?? await library.createFolder(folderName, { before: 'start' });
      if (!folder?.uri) throw new Error(failure);

      const now = new Date();
      const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
      failure = 'Spotify could not confirm the copy. Check Your Library before trying again.';
      const copy = await playlists.copy(uri, folderName + ' · ' + date, {}, undefined, source, { isPrivate: true });
      const id = copy?.match(/^spotify:playlist:([A-Za-z0-9]{22})$/)?.[1];
      if (!id || copy === uri) throw new Error(failure);
      link = '/playlist/' + id + '?ktv420';

      // Duplicate saves to the library root. Moving after the folder's opening
      // marker puts the newest copy first. A failed move can resolve normally.
      failure = 'Copy saved, but Spotify could not confirm the move into Discover Weekly.';
      await library.move([{ uri: copy }], { after: { uri: folder.uri } });
      const saved = findFolder(await library.getContents(), item => item.uri === folder.uri);
      if (!saved?.items.some(item => item.uri === copy)) throw new Error(failure);
    } catch (error) {
      console.warn('[ktv420] Discover Weekly', error);
      showNotice(failure, link);
      return;
    } finally {
      busy = false;
      progress.remove();
    }
    if (weeklyPage()?.uri === uri && !overlayOpen()) location.assign(link);
    else showNotice('Discover Weekly saved.', link);
  }

  function activate(event) {
    if (!event.isTrusted || (event.type === 'keydown' && !['Enter', ' '].includes(event.key))) return;
    const page = weeklyPage();
    if (page?.title !== event.currentTarget) return;
    event.preventDefault();
    event.stopPropagation();
    if (busy || event.repeat || event.detail > 1 || overlayOpen()) return;
    return save(page);
  }

  function sync() {
    const title = weeklyPage()?.title;
    if (bound?.title === title) return;
    if (bound) {
      for (const type of ['click', 'keydown']) bound.title.removeEventListener(type, activate, true);
      for (const [name, value] of bound.previous) {
        if (value === null) bound.title.removeAttribute(name);
        else bound.title.setAttribute(name, value);
      }
      bound = undefined;
    }
    if (!title) return;
    const attributes = { 'data-ktv420-weekly': '', role: 'button', tabindex: '0', title: action, 'aria-label': action };
    bound = { title, previous: Object.keys(attributes).map(name => [name, title.getAttribute(name)]) };
    for (const [name, value] of Object.entries(attributes)) title.setAttribute(name, value);
    for (const type of ['click', 'keydown']) title.addEventListener(type, activate, true);
  }
  sync();
  setInterval(sync, 750);
})();
