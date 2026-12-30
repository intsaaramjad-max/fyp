import { Alert, Platform, type AlertButton, type AlertOptions } from 'react-native';

/**
 * Cross-platform alert helper.
 * On native, delegates directly to `Alert.alert`.
 * On web, `Alert.alert` is a no-op in react-native-web, so this falls back to
 * browser dialogs (`window.alert` / `window.confirm` / `window.prompt`) and
 * invokes the matching button's `onPress` callback.
 */
export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: AlertOptions,
): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons, options);
    return;
  }

  const text = message ? `${title}\n\n${message}` : title;

  if (!buttons || buttons.length === 0) {
    window.alert(text);
    return;
  }

  if (buttons.length === 1) {
    window.alert(text);
    buttons[0].onPress?.();
    return;
  }

  const actionButtons = buttons.filter((b) => b.style !== 'cancel');
  const cancelButton = buttons.find((b) => b.style === 'cancel');

  if (actionButtons.length === 1 && cancelButton) {
    if (window.confirm(text)) {
      actionButtons[0].onPress?.();
    } else {
      cancelButton.onPress?.();
    }
    return;
  }

  const selectable = actionButtons.length > 0 ? actionButtons : buttons;
  const list = selectable.map((b, i) => `${i + 1}. ${b.text ?? `Option ${i + 1}`}`).join('\n');
  const input = window.prompt(`${text}\n\nEnter a number:\n${list}`, '1');

  if (input === null) {
    cancelButton?.onPress?.();
    return;
  }

  const idx = Number.parseInt(input.trim(), 10) - 1;
  if (Number.isFinite(idx) && idx >= 0 && idx < selectable.length) {
    selectable[idx].onPress?.();
  } else {
    cancelButton?.onPress?.();
  }
}
