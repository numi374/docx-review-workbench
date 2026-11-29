const languages = { sourceLanguage: 'ja', targetLanguage: 'zh' };
const unavailable = '本地日译中暂不可用。请使用支持本地翻译的桌面版 Edge 或 Chrome。';

export function createSelectionTranslation(card, output, closeButton, place) {
  let request = null;
  let session = null;
  let position = null;
  let frame = 0;
  let preparing = '';

  function close() {
    request?.abort();
    request = null;
    position = null;
    cancelAnimationFrame(frame);
    frame = 0;
    card.hidden = true;
  }

  function reposition() {
    if (!position || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (position) place(card, position.pin, position.host);
    });
  }

  function loading(message) {
    preparing = message;
    if (!card.hidden) {
      output.textContent = message;
      reposition();
    }
  }

  async function loadSession() {
    const translator = globalThis.Translator;
    if (!translator || await translator.availability(languages) === 'unavailable') throw new DOMException('', 'NotSupportedError');
    return translator.create({
      ...languages,
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', ({ loaded, total }) => {
          if (loaded >= total) loading('正在准备本地翻译…');
          else if (total) loading('首次使用，正在下载本地翻译模型 ' + Math.floor(loaded / total * 100) + '%…');
        });
      },
    });
  }

  async function show(text, pin, host) {
    close();
    request = new AbortController();
    const { signal } = request;
    position = { pin, host };
    output.textContent = preparing || '正在翻译…';
    card.hidden = false;
    place(card, pin, host);
    try {
      if (!session) {
        preparing = '正在准备本地翻译…';
        session = loadSession().finally(() => { preparing = ''; }).catch((error) => {
          session = null;
          throw error;
        });
      }
      const translator = await session;
      if (signal.aborted) return;
      output.textContent = '正在翻译…';
      const result = await translator.translate(text, { signal });
      if (signal.aborted) return;
      output.textContent = result || '没有得到翻译结果。';
    } catch (error) {
      if (signal.aborted) return;
      const messages = {
        NotSupportedError: unavailable,
        NotAllowedError: unavailable,
        QuotaExceededError: '选中文字太多，请缩短选区后再试。',
      };
      output.textContent = messages[error.name] ?? '翻译暂未完成，请重新选择文字重试。';
    }
    reposition();
  }

  closeButton.addEventListener('click', close);
  document.addEventListener('pointerdown', (event) => {
    if (!card.hidden && !event.composedPath().includes(card)) close();
  }, true);
  window.addEventListener('scroll', reposition, { passive: true });
  window.addEventListener('resize', reposition);
  return { show, close, reposition, get open() { return !card.hidden; } };
}
