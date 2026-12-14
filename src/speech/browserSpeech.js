// Reading aloud in a desktop browser, with the same functions as `androidSpeech`.

const synthesis = globalThis.speechSynthesis;

export const browserSpeech = synthesis && {
  async voices() {
    let list = synthesis.getVoices();
    if (!list.length) {
      // The first call only starts loading them. Some browsers have none and stay silent about it.
      await Promise.race([
        new Promise((resolve) => synthesis.addEventListener('voiceschanged', resolve, { once: true })),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
      list = synthesis.getVoices();
    }
    return list.map((voice) => ({
      id: voice.voiceURI,
      language: voice.lang,
      offline: voice.localService,
      installed: true,
      quality: 0,
    }));
  },

  async read({ id, voice: voiceId, sentences }) {
    synthesis.cancel();
    const voice = synthesis.getVoices().find(({ voiceURI }) => voiceURI === voiceId);
    sentences.forEach((sentence, index) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      if (index === sentences.length - 1) utterance.onend = () => report({ id, reason: 'done' });
      utterance.onerror = ({ error }) => {
        report({ id, reason: ['canceled', 'interrupted'].includes(error) ? 'stopped' : 'error' });
      };
      synthesis.speak(utterance);
    });
  },

  async stop() {
    synthesis.cancel();
  },

  onEnded(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

const listeners = new Set();
const report = (event) => listeners.forEach((listener) => listener(event));
