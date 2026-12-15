// The only file that talks to Capacitor. In a browser every function does nothing.
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';

const onAndroid = Capacitor.getPlatform() === 'android';

/** True inside the Android app, false in a browser. */
export const isAndroidApp = onAndroid;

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

/** "Save as" and the private safety copy (FilesPlugin.java), or null in a browser. */
export const androidFiles = onAndroid ? registerPlugin('Files') : null;

const Speech = onAndroid ? registerPlugin('Speech') : null;

/** Reading aloud with the phone's voices (SpeechPlugin.java), or null in a browser. */
export const androidSpeech = Speech && {
  voices: async () => (await Speech.voices()).voices,
  /** { id, title, stopLabel, voice, sentences } */
  read: (request) => Speech.read(request),
  stop: () => Speech.stop(),
  /** The id of the text being read, also after the app was in the background. */
  current: async () => (await Speech.current()).id,
  openVoiceSetup: () => Speech.openVoiceSetup(),
  onEnded(listener) {
    const handle = Speech.addListener('ended', listener);
    return () => handle.then((one) => one.remove());
  },
};
