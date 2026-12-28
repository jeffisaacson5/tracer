/* Tracer: saving a file from a page (core).
   claude.ai blocks <a download> and confirm()/prompt(), so every Save button goes through here.
     TLSave.file(name, data)  -> 'saved' | 'declined' | 'blocked'   data: text or a Blob
   'blocked' means this view cannot save at all (outside guest, or downloads not declared): offer Copy instead. */
(function () {
  'use strict';
  function host() {
    var c = null; try { c = window.claude; } catch (e) {}
    if (c && typeof c.use === 'function') return c;
    try { c = window.parent !== window ? window.parent.claude : null; } catch (e) { c = null; }
    return c && typeof c.use === 'function' ? c : null;
  }
  async function file(name, data) {
    var c = host();
    if (c) {
      var d = null; try { d = await c.use('downloads'); } catch (e) {}
      if (!d) return 'blocked';
      try { await d.save({ filename: name, data: data }); return 'saved'; } catch (e) { return 'declined'; }
    }
    /* opened outside claude.ai (a local copy): the browser's own download works */
    try {
      var a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/plain' })); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); return 'saved';
    } catch (e) { return 'blocked'; }
  }
  window.TLSave = { file: file, host: host };
})();
