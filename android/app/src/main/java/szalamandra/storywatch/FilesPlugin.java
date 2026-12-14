package szalamandra.storywatch;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.AtomicFile;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Android's "Save as" dialog, and one private safety copy of the library. */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {

    private String textToSave;

    /** Saves {name, text} where the person chooses. Resolves with {saved: false} if they cancel. */
    @PluginMethod
    public void saveAs(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("text");
        if (name == null || text == null) {
            call.reject("name and text are required");
            return;
        }
        // Capacitor puts the call's data in Android's saved state while the dialog is open.
        // A large library there would crash the app, so the text is kept here instead.
        textToSave = text;
        call.getData().remove("text");

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(call, intent, "placeChosen");
        } catch (ActivityNotFoundException e) {
            textToSave = null;
            call.reject("No file picker on this phone", "NO_PICKER");
        }
    }

    @ActivityCallback
    private void placeChosen(PluginCall call, ActivityResult result) {
        String text = textToSave;
        textToSave = null;
        if (call == null) return;
        Uri place = result.getData() == null ? null : result.getData().getData();
        if (place == null || text == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        execute(() -> {
            // "t" empties an existing file first. Without it, a shorter backup saved over a
            // longer one would keep the old ending and be unreadable.
            try (OutputStream out = getContext().getContentResolver().openOutputStream(place, "wt")) {
                if (out == null) throw new IOException("The place cannot be written to");
                out.write(text.getBytes(StandardCharsets.UTF_8));
            } catch (IOException | SecurityException e) {
                call.reject("Could not save the file", "WRITE_FAILED", e);
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    /** Replaces the safety copy with {text}. A failed write keeps the previous copy. */
    @PluginMethod
    public void writeSafetyCopy(PluginCall call) {
        String text = call.getString("text");
        if (text == null) {
            call.reject("text is required");
            return;
        }
        AtomicFile file = safetyCopy();
        FileOutputStream out = null;
        try {
            out = file.startWrite();
            out.write(text.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
            call.resolve();
        } catch (IOException e) {
            file.failWrite(out);
            call.reject("Could not write the safety copy", "WRITE_FAILED", e);
        }
    }

    /** Resolves with {text}, or without it if there is no safety copy yet. */
    @PluginMethod
    public void readSafetyCopy(PluginCall call) {
        try {
            String text = new String(safetyCopy().readFully(), StandardCharsets.UTF_8);
            call.resolve(new JSObject().put("text", text));
        } catch (FileNotFoundException e) {
            call.resolve(new JSObject());
        } catch (IOException e) {
            call.reject("Could not read the safety copy", "READ_FAILED", e);
        }
    }

    private AtomicFile safetyCopy() {
        return new AtomicFile(new File(getContext().getFilesDir(), "library-safety-copy.json"));
    }
}
