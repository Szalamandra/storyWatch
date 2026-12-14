// The only file that talks to Capacitor. In a browser every function does nothing.
import { App } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

const onAndroid = Capacitor.getPlatform() === 'android';

/** Keeps the clock and battery icons readable. `Dark` means light icons on a dark background. */
export function setSystemBars(theme) {
  if (!onAndroid) return;
  SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
}

/**
 * Calls `closeTopLayer` when Back is pressed. If it returns false there was nothing to close,
 * and the app goes to the background with its state kept. Returns a function that stops listening.
 */
export function onBack(closeTopLayer) {
  if (!onAndroid) return () => {};
  const listener = App.addListener('backButton', () => {
    if (!closeTopLayer()) App.minimizeApp();
  });
  return () => listener.then((handle) => handle.remove());
}
