/* Part 12 prototype. Hosted-link launcher only; embedding requires WID-002 approval. */
(function () {
  'use strict';
  var script = document.currentScript;
  if (!script) return;
  var id = script.getAttribute('data-widget-id') || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return;
  var source;
  try { source = new URL(script.src); } catch (_) { return; }
  if (source.protocol !== 'https:') return;
  var key = 'ai-sales-launcher-' + id.toLowerCase();
  function mount() {
    if (!document.body || document.getElementById(key)) return;
    var host = document.createElement('div');
    if (!host.attachShadow) return;
    host.id = key;
    var root = host.attachShadow({mode:'closed'});
    var link = document.createElement('a');
    link.href = new URL('/chat/' + id, source.origin).href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Chat with us';
    link.setAttribute('aria-label','Chat with us (opens in a new tab)');
    var style = document.createElement('style');
    style.textContent = ':host{all:initial;position:fixed;right:16px;bottom:16px;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:2147483000}a{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:24px;background:#174d45;color:white;font:600 16px system-ui,sans-serif;text-decoration:none;box-shadow:0 2px 12px #0003}a:focus-visible{outline:3px solid #111;outline-offset:3px}';
    root.appendChild(style);
    root.appendChild(link);
    document.body.appendChild(host);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
