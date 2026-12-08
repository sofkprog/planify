(() => {
  'use strict';
  const form = document.getElementById('surveyForm');
  const button = form.querySelector('button[type="submit"]');
  const status = document.getElementById('surveyStatus');
  const endpoint = (window.PLANIFY?.surveyEndpoint || '').trim();
  const valid = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(endpoint);
  if (!valid) { document.getElementById('surveySetup').hidden = false; return; }
  button.disabled = false;
  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), x => x.toString(16).padStart(2, '0')).join('');
  let previous = null;
  const show = message => { status.textContent = message; status.hidden = false; };
  // Read only a receipt for a random ID; never retrieve respondent data.
  function receipt(id) {
    return new Promise(resolve => {
      const cb = 'planifyReceipt_' + randomId();
      const script = document.createElement('script');
      let timer;
      function done(saved) {
        clearTimeout(timer); script.remove(); delete window[cb]; resolve(saved === true);
      }
      window[cb] = result => done(result?.saved === true);
      script.onerror = () => done(false);
      const url = new URL(endpoint);
      url.search = new URLSearchParams({action:'status', id, callback:cb, _:Date.now()});
      script.src = url.toString();
      timer = setTimeout(() => done(false), 8000);
      document.head.appendChild(script);
    });
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    const answers = new URLSearchParams(new FormData(form));
    const signature = answers.toString();
    const id = previous?.signature === signature ? previous.id : randomId();
    previous = {signature,id};
    answers.set('id',id);
    button.disabled = true;
    button.textContent = 'Отправляем…';
    show('Сохраняем ваш ответ…');
    try {
      // A simple POST works with Apps Script redirects. An opaque response is
      // not treated as success: the independent receipt must confirm storage.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try { await fetch(endpoint,{method:'POST',mode:'no-cors',credentials:'omit',body:answers,signal:controller.signal}); }
      catch (_) { /* A response may be blocked after the write; verify anyway. */ }
      finally { clearTimeout(timer); }
      let saved = false;
      for (let i=0;i<4&&!saved;i++) {
        if(i) await new Promise(r=>setTimeout(r,1200));
        saved=await receipt(id);
      }
      if(!saved) throw new Error('No confirmed receipt');
      show('Спасибо! Ваш ответ успешно отправлен.');
      form.reset(); previous=null;
      if(typeof goal==='function') goal('survey_submit');
    } catch (_) {
      show('Не удалось подтвердить сохранение ответа. Проверьте подключение к интернету и попробуйте ещё раз. Ваши выбранные варианты сохранены в форме.');
    } finally { button.disabled=false; button.textContent='Отправить ответ'; }
  });
})();
