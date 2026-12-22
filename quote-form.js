const maxPhotos = 3;
const maxPhotoBytes = 9_000_000;
const allowedPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function preparePhoto(file) {
  if (file.size <= 350_000 || typeof createImageBitmap !== 'function') return file;

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const compressed = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.78));
    if (compressed?.type === 'image/jpeg' && compressed.size < file.size) {
      return new File([compressed], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: compressed.type });
    }
  } catch {
    // Keep the original photo if the browser cannot resize it.
  } finally {
    bitmap?.close();
  }
  return file;
}

document.querySelectorAll('form[data-quote-form]').forEach(form => {
  const submitButton = form.querySelector('button[type="submit"]');
  const status = form.querySelector('[role="status"]');
  const photoInput = form.querySelector('input[type="file"]');
  const photoList = form.querySelector('[data-photo-list]');
  const alternative = form.querySelector('[data-quote-alternative]');
  const emailLink = form.querySelector('[data-quote-email]');
  const emailAddress = emailLink.href;
  const endpoint = new URL(form.action);
  endpoint.pathname = '/ajax' + endpoint.pathname;
  function showSendFailure() {
    status.textContent = 'The website could not confirm delivery. Email your quote below or call 0481 858 107.';
    alternative.hidden = false;
  }

  emailLink.addEventListener('click', () => {
    const labels = {
      service: 'Service', name: 'Name', phone: 'Phone', vehicle: 'Vehicle',
      year: 'Year', suburb: 'Pickup suburb', condition: 'Condition'
    };
    const fields = new FormData(form);
    const message = Object.entries(labels)
      .filter(([key]) => fields.get(key))
      .map(([key, label]) => label + ': ' + fields.get(key))
      .join('\n');
    emailLink.href = emailAddress + '?subject=' + encodeURIComponent('Vehicle quote request')
      + '&body=' + encodeURIComponent(message);
  });
  const preparedPhotos = new WeakMap();
  let photos = [];
  let submitting = false;

  photoInput.multiple = true;

  function showPhotos() {
    photoList.replaceChildren();
    photoList.hidden = photos.length === 0;
    photos.forEach((file, index) => {
      const row = document.createElement('div');
      const remove = document.createElement('button');
      row.textContent = file.name + ' ';
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + file.name);
      remove.addEventListener('click', () => {
        if (submitting) return;
        photos.splice(index, 1);
        showPhotos();
        photoInput.focus();
      });
      row.append(remove);
      photoList.append(row);
    });
  }

  photoInput.addEventListener('change', () => {
    const selected = [...photos, ...photoInput.files];
    photoInput.value = '';
    if (selected.length > maxPhotos || selected.reduce((sum, file) => sum + file.size, 0) > maxPhotoBytes) {
      status.textContent = 'Choose up to 3 photos, with a combined size of 9 MB or less.';
      return;
    }
    if (selected.some(file => !allowedPhotoTypes.has(file.type) || file.size === 0)) {
      status.textContent = 'Choose non-empty JPG, PNG or WebP photos.';
      return;
    }
    selected.forEach(file => {
      if (!preparedPhotos.has(file)) preparedPhotos.set(file, preparePhoto(file));
    });
    photos = selected;
    status.textContent = '';
    showPhotos();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;

    const fields = new FormData(form);
    fields.delete(photoInput.name);
    alternative.hidden = true;
    submitting = true;
    submitButton.disabled = true;
    photoInput.disabled = true;
    status.textContent = 'Sending your quote request…';
    const slowNotice = setTimeout(() => {
      status.textContent = 'Still waiting for confirmation. You can keep waiting or email your quote directly.';
      alternative.hidden = false;
    }, 5000);

    try {
      const attachments = await Promise.all(photos.map(file => preparedPhotos.get(file)));
      attachments.forEach((file, index) => {
        fields.append(index === 0 ? 'attachment' : 'attachment' + (index + 1), file);
      });
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: photos.length ? fields : new URLSearchParams(fields),
        signal: AbortSignal.timeout(18000)
      });
      const result = await response.json();
      if (!response.ok || (result.success !== true && result.success !== 'true')) {
        showSendFailure();
        return;
      }

      alternative.hidden = true;
      form.reset();
      photos = [];
      showPhotos();
      status.textContent = 'Your quote request was sent. We’ll get back to you as soon as possible.';
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'quote_form_success' });
    } catch {
      showSendFailure();
    } finally {
      clearTimeout(slowNotice);
      submitting = false;
      submitButton.disabled = false;
      photoInput.disabled = false;
    }
  });
});
