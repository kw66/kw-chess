importScripts('./engine.js?v=tactic2');
const mode = createXiangqi(location.search)._MODE;
const deferred = new URLSearchParams(location.search).get('deferTables') === '1';
const parts = searchParts(mode, false, deferred);
const source = name => './' + name + '.js?v=' + (name.startsWith('search-classic') ? 'late1' : name === 'search-core' ? 'wdl2' : 'match2');
importScripts(...parts.map(source));
if (!new URLSearchParams(location.search).has('exhibition')) {
  for (const id of campaignParts(mode)) {
    try { importScripts('./' + id + '.js?v=tactic2'); } catch { break; }
  }
}
installSearchHandler(location.search, deferred ? () => {
  importScripts(...searchParts(mode).filter(name => !parts.includes(name)).map(source));
} : undefined);
