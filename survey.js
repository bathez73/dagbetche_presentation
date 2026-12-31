/* Frontend commun aux deux enquêtes : aucune donnée sensible dans localStorage. */
(() => {
  'use strict';
  const form = document.getElementById('survey-form');
  if (!form) return;
  const button = document.getElementById('submit');
  const status = document.getElementById('form-status');
  const success = document.getElementById('success');
  const captchaContainer = document.getElementById('captcha');
  const answer = document.createElement('input');
  answer.autocomplete = 'off';
  answer.required = true;
  answer.maxLength = 5;
  answer.setAttribute('aria-label','Code de vérification à cinq caractères');
  const refresh = document.createElement('button');
  refresh.type = 'button';
  refresh.textContent = 'Changer le code';
  refresh.addEventListener('click', () => init());
  let captchaToken = '';
  let enabled = false;
  let busy = false;

  function message(text, kind = '') {
    status.textContent = text;
    status.className = 'status ' + kind;
    status.dataset.dismissed = 'false';
    if (kind === 'error') {
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'feedback-dismiss';
      close.textContent = 'Fermer la notification';
      close.addEventListener('click', () => { status.dataset.dismissed = 'true'; close.remove(); });
      status.append(close);
    }
  }
  function updateSubmit() { button.disabled = !enabled || !captchaToken || busy; }
  async function init(retry = false) {
    enabled = false;
    captchaToken = '';
    answer.value = '';
    refresh.disabled = true;
    updateSubmit();
    try {
      const response = await fetch('/api/survey-config?survey=' + encodeURIComponent(form.dataset.survey),
        {cache:'no-store',credentials:'omit'});
      const config = await response.json();
      if (!response.ok || !config.enabled || !config.image || !config.token) throw new Error();
      const image = document.createElement('img');
      image.alt = 'Code de vérification';
      image.src = config.image;
      const label = document.createElement('label');
      label.append('Recopiez les 5 caractères du code (valable 10 minutes)', answer);
      captchaContainer.replaceChildren(image, label, refresh);
      captchaToken = config.token;
      enabled = true;
      if (!retry) message('La collecte est ouverte.');
    } catch {
      captchaContainer.replaceChildren(refresh);
      message('Vérification indisponible. Réessayez plus tard.', 'error');
    } finally {
      refresh.disabled = false;
      updateSubmit();
    }
  }

  function buildAnswers() {
    const data = new FormData(form);
    const answers = {};
    let answered = false;
    form.querySelectorAll('fieldset[data-question]').forEach(fieldset => {
      const key = fieldset.dataset.question;
      const multi = fieldset.dataset.multi === 'true';
      const input = fieldset.querySelector(`textarea[name="${key}"]`);
      const value = multi ? data.getAll(key) : String(data.get(key) || '').trim();
      answers[key] = value;
      if (multi ? value.length > 0 : value.length > 0) answered = true;
      const other = fieldset.querySelector(`textarea[name="${key}_other"]`);
      if (other) {
        answers[`${key}_other`] = other.value.trim();
        if (answers[`${key}_other`]) answered = true;
      }
    });
    if (!answered) {
      message('Veuillez renseigner au moins une réponse avant de continuer.', 'error');
      return null;
    }
    if (!form.elements.ageConfirmed.checked || !form.elements.consent.checked) {
      message('Confirmez votre majorité et votre consentement avant l’envoi.', 'error');
      return null;
    }
    return {
      survey: form.dataset.survey,
      answers,
      ageConfirmed: true,
      consent: true,
      website: data.get('website') || '',
      challenge: captchaToken, captcha: answer.value.trim()
    };
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !enabled || !captchaToken) return;
    const payload = buildAnswers();
    if (!payload) return;
    busy = true;
    refresh.disabled = true;
    updateSubmit();
    message('Envoi sécurisé de vos réponses…');
    try {
      const response = await fetch('/api/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        cache: 'no-store', credentials: 'omit', body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.saved !== true) throw new Error(result.message || 'Envoi non confirmé');
      form.hidden = true;
      success.hidden = false;
      success.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      message('Enregistrement non confirmé : ' + (error.message || 'une erreur est survenue') + '. Vos réponses n’ont pas été confirmées. Réessayez.', 'error');
      await init(true);
    } finally { busy = false; updateSubmit(); }
  });
  init();
})();
