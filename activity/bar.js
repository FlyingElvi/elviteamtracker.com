// The site's header over the Activity's own pages (see bar.html). Its menus and boxes need more room
// than its row: the shell is told how tall the row is, and when something is open over the page.
import { mountAuth } from '/leaderboards/auth.js?v=37';

const nav = document.querySelector('.nav');
const shell = window.parent.SiteHost;
const tell = () => shell?.bar(nav.offsetHeight, !!document.querySelector('.nav-menu:not([hidden]), dialog[open]'));
new ResizeObserver(tell).observe(nav);
new MutationObserver(tell).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open'] });
mountAuth();
