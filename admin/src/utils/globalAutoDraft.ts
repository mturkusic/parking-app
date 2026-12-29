const PREFIX = 'global-draft:';

function getFieldKey(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, index: number) {
  const path = window.location.pathname;
  const id = el.name || el.id || el.getAttribute('placeholder') || `idx-${index}`;
  return `${PREFIX}${path}::${id}`;
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;

  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  descriptor?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function restoreDrafts() {
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    'input:not([type="password"]):not([type="file"]):not([type="hidden"]), textarea, select'
  );

  fields.forEach((el, index) => {
    const key = getFieldKey(el, index);
    const saved = localStorage.getItem(key);
    if (saved === null) return;

    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
      const checked = saved === 'true';
      if (el.checked !== checked) {
        el.checked = checked;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else if (el.value === '' && saved !== '') {
      setNativeValue(el, saved);
    }
  });
}

export function initGlobalAutoDraft() {
  // 1. Sačuvaj svaku promjenu na bilo kojoj stranici
  const saveHandler = (e: Event) => {
    const el = e.target;
    if (
      !(el instanceof HTMLInputElement) &&
      !(el instanceof HTMLTextAreaElement) &&
      !(el instanceof HTMLSelectElement)
    ) {
      return;
    }
    if (el instanceof HTMLInputElement && (el.type === 'password' || el.type === 'file' || el.type === 'hidden')) {
      return;
    }

    const fields = Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
        'input:not([type="password"]):not([type="file"]):not([type="hidden"]), textarea, select'
      )
    );
    const index = fields.indexOf(el);
    if (index === -1) return;

    const key = getFieldKey(el, index);
    const value =
      el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')
        ? String(el.checked)
        : el.value;

    try {
      localStorage.setItem(key, value);
    } catch {
      // ignoriši ako je storage pun
    }
  };

  // 2. Očisti draft za trenutnu stranicu kad se forma uspješno pošalje
  const submitHandler = () => {
    const pathPrefix = `${PREFIX}${window.location.pathname}::`;
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith(pathPrefix)) {
        localStorage.removeItem(k);
      }
    });
  };

  document.addEventListener('input', saveHandler, true);
  document.addEventListener('change', saveHandler, true);
  document.addEventListener('submit', submitHandler, true);

  // 3. Vrati podatke kod učitavanja i kad se promijeni DOM / ruta
  setTimeout(restoreDrafts, 150);

  let timer: number | undefined;
  const observer = new MutationObserver(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(restoreDrafts, 150);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    document.removeEventListener('input', saveHandler, true);
    document.removeEventListener('change', saveHandler, true);
    document.removeEventListener('submit', submitHandler, true);
    observer.disconnect();
  };
}