importScripts('./engine.js?v=match2');
const mode = new URLSearchParams(location.search).get('mode') || 'kw';
importScripts(...searchParts(mode).map(name => './' + name + '.js?v=match2'));
installSearchHandler(location.search);
