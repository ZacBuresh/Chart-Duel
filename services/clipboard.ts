import { Platform } from 'react-native';

function copyWithExecCommandSync(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  let textarea: HTMLTextAreaElement | null = null;
  const previouslyFocused =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  // Intercept the copy event so even if CSS user-select interferes with textarea
  // selection, the exact plain-text payload is written directly to clipboardData.
  let intercepted = false;
  const onCopy = (event: ClipboardEvent) => {
    if (event.clipboardData) {
      event.clipboardData.setData('text/plain', text);
      event.preventDefault();
      intercepted = true;
    }
  };

  try {
    document.addEventListener('copy', onCopy);

    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.width = '2px';
    textarea.style.height = '2px';
    textarea.style.padding = '0';
    textarea.style.border = 'none';
    textarea.style.outline = 'none';
    textarea.style.boxShadow = 'none';
    textarea.style.background = 'transparent';
    textarea.style.opacity = '0.01';
    textarea.style.fontSize = '16px';
    textarea.style.userSelect = 'text';
    (textarea.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect =
      'text';
    document.body.appendChild(textarea);

    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const execOk = document.execCommand('copy');
    return Boolean(execOk || intercepted);
  } catch {
    return false;
  } finally {
    document.removeEventListener('copy', onCopy);
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
    previouslyFocused?.focus?.({ preventScroll: true });
  }
}

/**
 * Copies plain text to the clipboard on web.
 *
 * Uses both synchronous `execCommand('copy')` (with `clipboardData` interception)
 * and the Async Clipboard API (`navigator.clipboard.writeText`) when available so
 * copying succeeds across standard desktop/mobile browsers, HTTP LAN URLs, and
 * embedded webviews.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (Platform.OS !== 'web') {
    return false;
  }

  const syncOk = copyWithExecCommandSync(text);

  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return syncOk;
    }
  }

  return syncOk;
}
