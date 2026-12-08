import { Platform } from 'react-native';

/**
 * Attempts to copy plain text to the clipboard on web.
 * Tries the modern Async Clipboard API first, then falls back to a temporary
 * textarea + `document.execCommand('copy')` for older or restricted browser
 * environments (including some corporate Remote Browser Isolation profiles).
 * Returns `false` if both mechanisms are blocked so callers can show a manual
 * copy fallback UI.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (Platform.OS !== 'web') {
    return false;
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand copy attempt
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}
