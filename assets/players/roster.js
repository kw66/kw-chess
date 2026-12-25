// The old contest entrants were withdrawn. Keep only character portraits used
// by story dialogue and historical replay fallback.
const ChessRoster = (() => {
  const house = Object.freeze({ id: 'house', name: '弈衡', avatar: './assets/story-art/q-jade-king.webp' });
  const list = Object.freeze([]);
  const seats = (a, b) => (a.name === b.name ? [a.name + ' 甲', b.name + ' 乙'] : [a.name, b.name]);
  const get = () => undefined;
  function face(player) {
    return `<picture class="cast-face chess-avatar" data-player-id="${player.id}"><img src="${player.avatar}" alt=""></picture>`;
  }
  return Object.freeze({ list, house, seats, get, face });
})();
