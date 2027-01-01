// Discord opens the bot's Activity at the root of the site, on Discord's own address: on to
// its page, which tells who is there and brings the site back in a frame. On the site: nothing.
(function () {
  if (!/\.discordsays\.com$/.test(location.hostname) || !/[?&]frame_id=/.test(location.search)) return;
  // Discord's kit answers the page it thinks it came from: without this, it would be ours.
  var none = document.createElement('meta');
  none.name = 'referrer';
  none.content = 'no-referrer';
  document.head.append(none);
  location.replace('/activity/' + location.search + location.hash);
})();
