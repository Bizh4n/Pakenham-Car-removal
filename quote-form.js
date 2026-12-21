document.querySelectorAll('form[data-quote-form]').forEach(form => {
  const submitButton = form.querySelector('button[type="submit"]');
  const status = form.querySelector('[role="status"]');
  const endpoint = new URL(form.action);
  endpoint.pathname = '/ajax' + endpoint.pathname;
  const sendFailed = 'We could not confirm your quote was sent. Please try again or call 0481 858 107.';
  let submitting = false;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;

    submitting = true;
    submitButton.disabled = true;
    status.textContent = 'Sending your quote request…';

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams(new FormData(form)),
        signal: AbortSignal.timeout(25000)
      });
      const result = await response.json();
      if (!response.ok || (result.success !== true && result.success !== 'true')) {
        status.textContent = sendFailed;
        return;
      }

      form.reset();
      status.textContent = 'Your quote request was sent. We’ll get back to you as soon as possible.';
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'quote_form_success' });
    } catch {
      status.textContent = sendFailed;
    } finally {
      submitting = false;
      submitButton.disabled = false;
    }
  });

  form.querySelectorAll('[data-quote-contact]').forEach(button => {
    button.addEventListener('click', () => {
      if (!form.reportValidity()) return;

      const fields = new FormData(form);
      const message = Array.from(fields.entries())
        .filter(([key]) => !key.startsWith('_'))
        .map(([key, value]) => key + ': ' + value)
        .join('\n');
      const method = button.dataset.quoteContact;
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'quote_contact_intent', contact_method: method });

      if (method === 'sms') {
        const separator = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) ? '&' : '?';
        window.location.href = 'sms:0481858107' + separator + 'body=' + encodeURIComponent(message);
      } else {
        window.location.href = 'mailto:Pakenhamcarremoval@gmail.com?subject=Vehicle%20quote&body=' + encodeURIComponent(message);
      }
    });
  });
});
