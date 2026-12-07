// Starts Watchtower on its page (src/pages/games/watchtower.astro).
// The game fills #game; its jspratt.dev link goes back to the Homepage.
// Plays and Finishes aren't reported yet: the Worker starts logging
// Watchtower when it launches on the Games page.
// ?time=HHMM sets the clock at the start, for trying a particular time.

const game = document.getElementById('game');
const status = document.getElementById('game-status');
const time = new URLSearchParams(location.search).get('time') ?? '';
const match = /^([01]\d|2[0-3]):?([0-5]\d)$/.exec(time);

try {
  // Imported here rather than at the top, so a module that fails to download
  // shows the message below instead of leaving the page on "Loading".
  const { mountWatchtower } = await import('./watchtower.js?v=2026-12-06-v1');
  await mountWatchtower(game, { homeHref: '/', startMinute: match ? Number(match[1]) * 60 + Number(match[2]) : undefined });
  status.remove();
} catch (error) {
  console.error(error);
  status.textContent = 'Watchtower didn’t load. Reload the page to try again.';
}
