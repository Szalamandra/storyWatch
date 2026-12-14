package szalamandra.storywatch;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;

/**
 * Runs only while a story is read aloud. Without it, Android silences an app that is not on the
 * screen. It shows Android's media notification, also on the lock screen, with a Stop button.
 *
 * <p>It does not speak itself: SpeechPlugin does, and starts and stops this service.
 */
public class ReadingService extends Service {

    private static final String CHANNEL = "reading";
    private static final String STOP = "szalamandra.storywatch.STOP_READING";
    private static final int NOTIFICATION = 1;

    private static Runnable onStopPressed = () -> {};

    private MediaSession session;

    /**
     * Must be called while the app is on the screen. startForegroundService() is not needed then,
     * and it would crash the app if reading ended before the notification was up.
     */
    static void start(Context context, String title, String stopLabel, Runnable stopPressed) {
        onStopPressed = stopPressed;
        Intent intent = new Intent(context, ReadingService.class).putExtra("title", title).putExtra("stopLabel", stopLabel);
        context.startService(intent);
    }

    static void stop(Context context) {
        context.stopService(new Intent(context, ReadingService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (STOP.equals(intent.getAction())) {
            onStopPressed.run();
            stopSelf();
            return START_NOT_STICKY;
        }
        String title = intent.getStringExtra("title");
        String stopLabel = intent.getStringExtra("stopLabel");
        startSession(title, stopLabel);
        Notification notification = notification(title, stopLabel);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION, notification);
            }
        } catch (IllegalStateException leftTooSoon) {
            onStopPressed.run();
        }
        return START_NOT_STICKY;
    }

    private void startSession(String title, String stopLabel) {
        if (session == null) {
            session = new MediaSession(this, "Storywatch");
            session.setCallback(
                new MediaSession.Callback() {
                    @Override
                    public void onCustomAction(String action, Bundle extras) {
                        onStopPressed.run();
                    }

                    @Override
                    public void onStop() {
                        onStopPressed.run();
                    }

                    /** The button on a headset. There is nothing to pause, so it stops too. */
                    @Override
                    public boolean onMediaButtonEvent(Intent button) {
                        onStopPressed.run();
                        return true;
                    }
                }
            );
        }
        session.setMetadata(
            new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, getString(R.string.app_name))
                .build()
        );
        session.setPlaybackState(
            new PlaybackState.Builder()
                .setState(PlaybackState.STATE_PLAYING, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1)
                .setActions(PlaybackState.ACTION_STOP)
                .addCustomAction(STOP, stopLabel, R.drawable.ic_stop)
                .build()
        );
        session.setActive(true);
    }

    private Notification notification(String title, String stopLabel) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, getString(R.string.app_name), NotificationManager.IMPORTANCE_LOW);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);

        PendingIntent open = PendingIntent.getActivity(
            this,
            0,
            new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),
            PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent stop = PendingIntent.getService(
            this,
            0,
            new Intent(this, ReadingService.class).setAction(STOP),
            PendingIntent.FLAG_IMMUTABLE
        );
        return new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_reading)
            .setContentTitle(title)
            .setContentText(getString(R.string.app_name))
            .setContentIntent(open)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .addAction(new Notification.Action.Builder(null, stopLabel, stop).build())
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0))
            .build();
    }

    /** The app was swiped away from the list of open apps. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        onStopPressed.run();
    }

    @Override
    public void onDestroy() {
        if (session != null) session.release();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
