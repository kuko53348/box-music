package com.fletbox.dr.music.fletbox;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;
import com.yausername.youtubedl_android.YoutubeDLResponse;

import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * yt-dlp for the APK: the native half of the engine the web build gets from
 * scripts/engine.mjs. Search, resolve, download and the OTA-style update of
 * yt-dlp itself (YouTube changes and the binary has to follow).
 */
@CapacitorPlugin(name = "YtDlp")
public class YtDlpPlugin extends Plugin {

    private final ExecutorService executor = Executors.newCachedThreadPool();
    private volatile boolean initialized = false;
    private File cacheDir = null;

    private void ensureInit() throws Exception {
        if (initialized) return;
        synchronized (this) {
            if (initialized) return;
            YoutubeDL.getInstance().init(getContext().getApplicationContext());
            try {
                FFmpeg.getInstance().init(getContext().getApplicationContext());
            } catch (Throwable ignored) {
                // Downloading still works without ffmpeg; only remuxing does not.
            }
            cacheDir = new File(getContext().getCacheDir(), "yt-dlp");
            cacheDir.mkdirs();
            initialized = true;
        }
    }

    private void common(YoutubeDLRequest request) {
        if (cacheDir != null) request.addOption("--cache-dir", cacheDir.getAbsolutePath());
        request.addOption("--no-warnings");
    }

    private interface Action {
        JSObject run() throws Exception;
    }

    private void run(PluginCall call, Action action) {
        executor.execute(() -> {
            try {
                call.resolve(action.run());
            } catch (Throwable error) {
                String message = error.getMessage() == null ? error.toString() : error.getMessage();
                if (error instanceof Exception) call.reject(message, (Exception) error);
                else call.reject(message);
            }
        });
    }

    @PluginMethod
    public void version(PluginCall call) {
        run(call, () -> {
            ensureInit();
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("version", YoutubeDL.getInstance().versionName(getContext()));
            return ret;
        });
    }

    /** The OTA part: fetches the latest stable yt-dlp into the app. */
    @PluginMethod
    public void update(PluginCall call) {
        run(call, () -> {
            ensureInit();
            YoutubeDL.UpdateStatus status = YoutubeDL.getInstance().updateYoutubeDL(getContext(), YoutubeDL.UpdateChannel._STABLE);
            // A new yt-dlp may parse the player differently: drop the cache.
            if (cacheDir != null) {
                cacheDir.delete();
                cacheDir.mkdirs();
            }
            JSObject ret = new JSObject();
            ret.put("ok", status == YoutubeDL.UpdateStatus.DONE || status == YoutubeDL.UpdateStatus.ALREADY_UP_TO_DATE);
            ret.put("status", status == null ? "ERROR" : status.name());
            ret.put("version", YoutubeDL.getInstance().versionName(getContext()));
            return ret;
        });
    }

    @PluginMethod
    public void search(PluginCall call) {
        run(call, () -> {
            ensureInit();
            String query = call.getString("query", "");
            int limit = call.getInt("limit", 20);
            YoutubeDLRequest request = new YoutubeDLRequest("ytsearch" + limit + ":" + query);
            common(request);
            request.addOption("--flat-playlist");
            request.addOption("--dump-single-json");
            YoutubeDLResponse response = YoutubeDL.getInstance().execute(request);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("json", response.getOut());
            return ret;
        });
    }

    @PluginMethod
    public void resolve(PluginCall call) {
        run(call, () -> {
            ensureInit();
            String id = call.getString("id");
            if (id == null || id.isEmpty()) throw new Exception("missing id");
            YoutubeDLRequest request = new YoutubeDLRequest("https://www.youtube.com/watch?v=" + id);
            common(request);
            request.addOption("-f", "bestaudio[ext=m4a]/bestaudio");
            request.addOption("--dump-single-json");
            request.addOption("--no-playlist");
            YoutubeDLResponse response = YoutubeDL.getInstance().execute(request, "resolve_" + id);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("json", response.getOut());
            return ret;
        });
    }

    @PluginMethod
    public void download(PluginCall call) {
        run(call, () -> {
            ensureInit();
            String id = call.getString("id");
            if (id == null || id.isEmpty()) throw new Exception("missing id");
            String title = call.getString("title", id);
            String artist = call.getString("artist", "");
            File dir = new File(getContext().getFilesDir(), "downloads");
            dir.mkdirs();
            String name = (artist.isEmpty() ? title : artist + " - " + title).replaceAll("[\\\\/:*?\"<>|]", "_");
            File target = new File(dir, name + ".m4a");
            YoutubeDLRequest request = new YoutubeDLRequest("https://www.youtube.com/watch?v=" + id);
            common(request);
            request.addOption("-f", "bestaudio[ext=m4a]/bestaudio");
            request.addOption("-o", target.getAbsolutePath());
            request.addOption("--no-playlist");
            YoutubeDL.getInstance().execute(request, "download_" + id);
            JSObject ret = new JSObject();
            ret.put("ok", target.exists());
            ret.put("path", target.getAbsolutePath());
            ret.put("size", target.length());
            return ret;
        });
    }
}
