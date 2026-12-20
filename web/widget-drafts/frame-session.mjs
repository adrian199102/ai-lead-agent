// Construct inside the trusted frame after attachFrame signals ready.
// Never expose the client or session token to the embedding page.
export function createFrameSession(widgetId, request = globalThis.fetch.bind(globalThis)) {
  if (typeof widgetId !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(widgetId))
    throw new TypeError('Invalid widget');
  let token, pending, active, closed = false;

  async function post(action, fields) {
    if (closed || active) throw new Error('Chat unavailable');
    const controller = new AbortController();
    active = controller;
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await request('/api/public-chat/' + action, {
        method:'POST', mode:'same-origin', credentials:'omit', redirect:'error',
        cache:'no-store', referrerPolicy:'no-referrer', signal:controller.signal,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({widget_id:widgetId, ...fields})
      });
      if (response.status === 401) dispose();
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (controller.signal.aborted) throw new Error();
      return data;
    } catch {
      throw new Error('Chat unavailable');
    } finally {
      clearTimeout(timer);
      active = undefined;
    }
  }

  async function start({method, contact, consent, contactConsent}) {
    if (token || closed || active) throw new Error('Chat unavailable');
    const value = typeof contact === 'string' ? contact.trim() : '';
    if (consent !== true || contactConsent !== true || value.length > 254 ||
        !(method === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) :
          method === 'phone' && /^\+[1-9]\d{7,14}$/.test(value)))
      throw new Error('Valid contact and both permissions required');
    const data = await post('session', {
      contact_method:method, contact_detail:value, contact_consent:true
    });
    if (closed || typeof data?.token !== 'string' || !/^[a-f0-9]{64}$/i.test(data.token))
      throw new Error('Chat unavailable');
    token = data.token;
  }

  async function send(text) {
    if (!token || closed || active) throw new Error('Chat unavailable');
    if (typeof text !== 'string' || !text.trim() || text.length > 4000)
      throw new Error('Invalid message');
    const message = text.trim();
    if (pending && pending.message !== message)
      throw new Error('Retry your previous message first');
    pending ??= {event_key:crypto.randomUUID(), message};
    const data = await post('message', {token, ...pending});
    const reply = data?.result?.out_reply;
    if (closed || typeof reply !== 'string' || !reply.trim()) throw new Error('Chat unavailable');
    pending = undefined;
    return reply;
  }

  function dispose() {
    closed = true;
    token = pending = undefined;
    active?.abort();
  }
  return Object.freeze({start, send, dispose});
}
