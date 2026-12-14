package szalamandra.storywatch;

import android.content.ActivityNotFoundException;
import android.content.Intent;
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

/**
 * Reads text aloud with the phone's own voices.
 *
 * <p>Every spoken text ends with exactly one "ended" event: {id, reason}, where reason is
 * "done", "stopped" or "error". All work runs on Capacitor's plugin thread.
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    private interface EngineTask {
        void run(TextToSpeech engine);
    }

    private TextToSpeech engine;
    private boolean ready;
    private final List<PluginCall> waitingCalls = new ArrayList<>();
    private final List<EngineTask> waitingTasks = new ArrayList<>();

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

    /** Adds {id, text, voice} to the queue. */
    @PluginMethod
    public void speak(PluginCall call) {
        String id = call.getString("id");
        String text = call.getString("text");
        String voiceId = call.getString("voice");
        if (id == null || text == null || voiceId == null) {
            call.reject("id, text and voice are required");
            return;
        }
        withEngine(call, (tts) -> {
            Voice voice = null;
            for (Voice candidate : voicesOf(tts)) {
                if (candidate.getName().equals(voiceId)) voice = candidate;
            }
            // Never fall back to the default voice: it may speak another language.
            if (voice == null || tts.setVoice(voice) != TextToSpeech.SUCCESS) {
                call.reject("Voice not available", "VOICE_UNAVAILABLE");
            } else if (tts.speak(text, TextToSpeech.QUEUE_ADD, null, id) != TextToSpeech.SUCCESS) {
                call.reject("Could not speak", "SPEAK_FAILED");
            } else {
                call.resolve();
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (ready) engine.stop();
        call.resolve();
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
        if (engine != null) engine.shutdown();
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
        public void onStart(String id) {}

        @Override
        public void onDone(String id) {
            report(id, "done");
        }

        @Override
        public void onStop(String id, boolean interrupted) {
            report(id, "stopped");
        }

        @Override
        public void onError(String id, int errorCode) {
            report(id, "error");
        }

        @Override
        @Deprecated
        public void onError(String id) {
            report(id, "error");
        }

        private void report(String id, String reason) {
            JSObject event = new JSObject();
            event.put("id", id);
            event.put("reason", reason);
            notifyListeners("ended", event);
        }
    }
}
