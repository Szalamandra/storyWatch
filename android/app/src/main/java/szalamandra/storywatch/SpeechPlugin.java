package szalamandra.storywatch;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.json.JSONException;

/**
 * Reads text aloud with the phone's own voices, also while the app is in the background.
 *
 * <p>One text is read at a time. Every text that started ends with exactly one "ended" event:
 * {id, reason}, where reason is "done", "stopped", "interrupted" (another app wants to be heard)
 * or "error". All work runs on Capacitor's plugin thread, so nothing here needs a lock.
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    private interface EngineTask {
        void run(TextToSpeech engine);
    }

    private static final AudioAttributes SPOKEN_STORY = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build();

    private TextToSpeech engine;
    private boolean ready;
    private final List<PluginCall> waitingCalls = new ArrayList<>();
    private final List<EngineTask> waitingTasks = new ArrayList<>();

    /** The text being read, or null. */
    private String readingId;
    private String lastSentence;
    private AudioFocusRequest focus;

    @PluginMethod
    public void voices(PluginCall call) {
        withEngine(call, (tts) -> {
            JSArray list = new JSArray();
            for (Voice voice : voicesOf(tts)) {
                JSObject item = new JSObject();
                item.put("id", voice.getName());
                item.put("language", voice.getLocale().toLanguageTag());
                item.put("offline", !voice.isNetworkConnectionRequired());
                item.put("installed", !voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED));
                item.put("quality", voice.getQuality());
                list.put(item);
            }
            JSObject result = new JSObject();
            result.put("voices", list);
            call.resolve(result);
        });
    }

    /**
     * Reads {id, title, stopLabel, voice, sentences}. Title and label are for the notification.
     * All sentences go to Android at once, so reading goes on when the web page sleeps.
     */
    @PluginMethod
    public void read(PluginCall call) {
        String id = call.getString("id");
        String title = call.getString("title");
        String stopLabel = call.getString("stopLabel");
        String voiceId = call.getString("voice");
        JSArray given = call.getArray("sentences");
        if (id == null || title == null || stopLabel == null || voiceId == null || given == null || given.length() == 0) {
            call.reject("id, title, stopLabel, voice and sentences are required");
            return;
        }
        List<String> sentences;
        try {
            sentences = given.toList();
        } catch (JSONException e) {
            call.reject("sentences must be texts");
            return;
        }
        withEngine(call, (tts) -> {
            finish("stopped");
            Voice voice = null;
            for (Voice candidate : voicesOf(tts)) {
                if (candidate.getName().equals(voiceId)) voice = candidate;
            }
            // Never fall back to the default voice: it may speak another language.
            if (voice == null || tts.setVoice(voice) != TextToSpeech.SUCCESS) {
                call.reject("Voice not available", "VOICE_UNAVAILABLE");
                return;
            }
            tts.setAudioAttributes(SPOKEN_STORY);
            if (!takeFocus()) {
                call.reject("Another app is using the sound", "SOUND_IN_USE");
                return;
            }
            readingId = id;
            lastSentence = id + "/" + (sentences.size() - 1);
            try {
                ReadingService.start(getContext(), title, stopLabel, () -> execute(() -> finish("stopped")));
            } catch (IllegalStateException e) {
                // The app was left in the same moment. Android does not allow starting now.
                finish("error");
                call.reject("Could not start reading", "SPEAK_FAILED", e);
                return;
            }
            for (int i = 0; i < sentences.size(); i++) {
                if (tts.speak(sentences.get(i), TextToSpeech.QUEUE_ADD, null, id + "/" + i) != TextToSpeech.SUCCESS) {
                    finish("error");
                    call.reject("Could not speak", "SPEAK_FAILED");
                    return;
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        finish("stopped");
        call.resolve();
    }

    /** Resolves with {id} of the text being read, or without it. */
    @PluginMethod
    public void current(PluginCall call) {
        JSObject result = new JSObject();
        if (readingId != null) result.put("id", readingId);
        call.resolve(result);
    }

    /** Opens the screen where voices are downloaded. */
    @PluginMethod
    public void openVoiceSetup(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA));
        } catch (ActivityNotFoundException noInstaller) {
            try {
                getActivity().startActivity(new Intent("com.android.settings.TTS_SETTINGS"));
            } catch (ActivityNotFoundException noSettings) {
                call.reject("No voice settings on this phone", "NO_SETTINGS");
                return;
            }
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        finish("stopped");
        if (engine != null) engine.shutdown();
    }

    /** Ends the current reading, if there is one, and reports why. */
    private void finish(String reason) {
        if (readingId == null) return;
        JSObject event = new JSObject();
        event.put("id", readingId);
        event.put("reason", reason);
        readingId = null;

        if (!reason.equals("done")) engine.stop();
        audio().abandonAudioFocusRequest(focus);
        ReadingService.stop(getContext());
        notifyListeners("ended", event);
    }

    /**
     * Asks the other apps to be quiet. Music pauses and comes back afterwards. When another app
     * wants to be heard, or a call comes in, Android tells us and reading ends. A short
     * notification sound only asks to lower the volume, and that does not end it.
     */
    private boolean takeFocus() {
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(SPOKEN_STORY)
            .setOnAudioFocusChangeListener((change) -> {
                boolean interrupted = change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT;
                if (interrupted) execute(() -> finish("interrupted"));
            })
            .build();
        return audio().requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    private AudioManager audio() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    /** The engine starts in the background on first use. Early calls wait for it. */
    private void withEngine(PluginCall call, EngineTask task) {
        if (ready) {
            task.run(engine);
            return;
        }
        waitingCalls.add(call);
        waitingTasks.add(task);
        if (engine == null) engine = new TextToSpeech(getContext(), (status) -> execute(() -> engineStarted(status)));
    }

    private void engineStarted(int status) {
        ready = status == TextToSpeech.SUCCESS;
        if (ready) {
            engine.setOnUtteranceProgressListener(new EndReporter());
            for (EngineTask task : waitingTasks) task.run(engine);
        } else {
            engine = null; // The next call tries again.
            for (PluginCall call : waitingCalls) call.reject("No speech engine", "NO_ENGINE");
        }
        waitingCalls.clear();
        waitingTasks.clear();
    }

    /** Android returns null when the engine has no voices or has just been replaced. */
    private static Set<Voice> voicesOf(TextToSpeech tts) {
        Set<Voice> voices = tts.getVoices();
        return voices == null ? Set.of() : voices;
    }

    private class EndReporter extends UtteranceProgressListener {

        @Override
        public void onStart(String sentence) {}

        @Override
        public void onDone(String sentence) {
            execute(() -> {
                if (sentence.equals(lastSentence)) endOf(sentence, "done");
            });
        }

        @Override
        public void onStop(String sentence, boolean interrupted) {
            execute(() -> endOf(sentence, "stopped"));
        }

        @Override
        public void onError(String sentence, int errorCode) {
            execute(() -> endOf(sentence, "error"));
        }

        @Override
        @Deprecated
        public void onError(String sentence) {
            onError(sentence, TextToSpeech.ERROR);
        }

        /** Late news about a text that has already ended is ignored. */
        private void endOf(String sentence, String reason) {
            if (readingId != null && sentence.startsWith(readingId + "/")) finish(reason);
        }
    }
}
