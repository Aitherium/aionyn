// Redirect clean SPA paths (/login, /signup, /auth, /vault, /passport, /spaces, ...)
// on GitHub Pages to Aionyn's hash routes without leaving aionyn.com.
(function () {
  var path = window.location.pathname || '/';
  var trimmed = path.length > 1 ? path.replace(/\/+$/, '') : path;
  var lower = trimmed.toLowerCase();

  var exact = {
    '/login': '#/account',
    '/signup': '#/account',
    '/auth': '#/account',
    '/vault': '#/account',
    '/account': '#/account',
    '/passport': '#/spaces',
    '/passports': '#/spaces',
    '/spaces': '#/spaces',
    '/verify': '#/verify',
    '/network': '#/network',
    '/worlds': '#/worlds',
    '/feed': '#/feed',
    '/forums': '#/forums',
    '/messages': '#/messages',
    '/people': '#/people',
    '/import': '#/import'
  };

  var target = exact[lower] || '';
  if (!target) {
    var prefixes = [
      ['/vault/', '#/account/'],
      ['/account/', '#/account/'],
      ['/u/', '#/u/'],
      ['/worlds/', '#/worlds/'],
      ['/w/', '#/w/'],
      ['/forums/', '#/forums/'],
      ['/messages/', '#/messages/'],
      ['/verify/', '#/verify/']
    ];
    for (var i = 0; i < prefixes.length; i++) {
      if (lower.indexOf(prefixes[i][0]) === 0) {
        var rest = trimmed.slice(prefixes[i][0].length);
        if (rest) {
          target = prefixes[i][1] + rest;
          break;
        }
      }
    }
  }

  if (target) {
    window.location.replace('/' + target);
  }
})();
