/*
 * Entry-chunk guard for the static deployments.
 *
 * A host can serve the HTML shell from a short-lived cache while the hashed entry chunk it
 * references has already been removed by a deployment. No module runs in that case, so the React
 * error boundary never mounts and the visitor is left on the pre-JS fallback. Reloading once
 * replaces the stale HTML with the current build; the session guard keeps a broken deploy from
 * turning into a reload loop.
 *
 * Kept as a classic script outside the bundle: it must run even when the entry chunk is gone.
 */
(function () {
  var KEY = 'ccs:boot-recovery';
  var WINDOW_MS = 10 * 60 * 1000;

  function allowReload() {
    try {
      var last = Number(window.sessionStorage.getItem(KEY)) || 0;
      if (Date.now() - last < WINDOW_MS) return false;
      window.sessionStorage.setItem(KEY, String(Date.now()));
      return true;
    } catch {
      // Storage denied: without it the reload cannot be rate-limited, so keep the page as is.
      return false;
    }
  }

  function isEntryScript(node) {
    if (!node || node.tagName !== 'SCRIPT') return false;
    var src = node.getAttribute('src') || '';
    return /\/assets\/index[-.]/.test(src);
  }

  window.addEventListener('error', function (event) {
    if (!isEntryScript(event.target)) return;
    if (window.navigator.onLine === false) return;
    if (!allowReload()) return;
    window.location.reload();
  }, true);
})();
