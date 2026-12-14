package com.fletbox.dr.music.fletbox;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.schabi.newpipe.extractor.Image;
import org.schabi.newpipe.extractor.InfoItem;
import org.schabi.newpipe.extractor.ListExtractor;
import org.schabi.newpipe.extractor.MediaFormat;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.localization.ContentCountry;
import org.schabi.newpipe.extractor.localization.Localization;
import org.schabi.newpipe.extractor.search.SearchExtractor;
import org.schabi.newpipe.extractor.services.youtube.YoutubeService;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.StreamInfo;
import org.schabi.newpipe.extractor.stream.StreamInfoItem;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * YouTube for the web layer, extracted in Kotlin/Java by NewPipe Extractor:
 * no Python, no FFmpeg, no native binaries. The JS half is in
 * src/data/youtube.js (search and stream).
 */
@CapacitorPlugin(name = "NewPipe")
public class NewPipePlugin extends Plugin {

    private static final Pattern VIDEO_ID = Pattern.compile("[?&]v=([A-Za-z0-9_-]{11})");
    private static volatile boolean initialized = false;

    private final ExecutorService executor = Executors.newCachedThreadPool();

    /**
     * NewPipe's HTTP layer. It asks for the same requests a browser makes, so a
     * plain HttpURLConnection with the headers it hands over is enough.
     */
    private static final class FletDownloader extends Downloader {
        @Override
        public Response execute(Request request) throws IOException {
            HttpURLConnection connection = (HttpURLConnection) new URL(request.url()).openConnection();
            connection.setRequestMethod(request.httpMethod());
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(25000);
            for (Map.Entry<String, List<String>> header : request.headers().entrySet()) {
                for (String value : header.getValue()) {
                    connection.addRequestProperty(header.getKey(), value);
                }
            }
            byte[] data = request.dataToSend();
            if (data != null && data.length > 0) {
                connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(data);
                }
            }
            int code = connection.getResponseCode();
            Map<String, List<String>> headers = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            for (Map.Entry<String, List<String>> header : connection.getHeaderFields().entrySet()) {
                if (header.getKey() != null) headers.put(header.getKey(), header.getValue());
            }
            InputStream input = code >= 400 ? connection.getErrorStream() : connection.getInputStream();
            StringBuilder body = new StringBuilder();
            if (input != null) {
                try (BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
                    char[] buffer = new char[8192];
                    int read;
                    while ((read = reader.read(buffer)) > 0) body.append(buffer, 0, read);
                }
            }
            return new Response(code, connection.getResponseMessage(), headers, body.toString(), connection.getURL().toString());
        }
    }

    private void ensureInit() {
        if (initialized) return;
        synchronized (NewPipePlugin.class) {
            if (initialized) return;
            NewPipe.init(
                new FletDownloader(),
                Localization.fromLocale(Locale.getDefault()),
                new ContentCountry(Locale.getDefault().getCountry())
            );
            initialized = true;
        }
    }

    private interface Action {
        JSObject run() throws Exception;
    }

    private void run(PluginCall call, Action action) {
        executor.execute(() -> {
            try {
                ensureInit();
                call.resolve(action.run());
            } catch (Throwable error) {
                String message = error.getMessage() == null ? error.toString() : error.getMessage();
                if (error instanceof Exception) call.reject(message, (Exception) error);
                else call.reject(message);
            }
        });
    }

    private static String idOf(String url) {
        if (url == null) return "";
        Matcher matcher = VIDEO_ID.matcher(url);
        if (matcher.find()) return matcher.group(1);
        int slash = url.lastIndexOf('/');
        String tail = slash >= 0 ? url.substring(slash + 1) : url;
        return tail.length() == 11 ? tail : "";
    }

    private static String bestThumbnail(List<Image> images) {
        if (images == null || images.isEmpty()) return "";
        Image best = images.get(0);
        for (Image image : images) {
            if (image.getHeight() > best.getHeight()) best = image;
        }
        return best.getUrl();
    }

    @PluginMethod
    public void search(PluginCall call) {
        run(call, () -> {
            String query = call.getString("query", "").trim();
            if (query.isEmpty()) throw new Exception("missing query");
            int limit = Math.max(1, Math.min(call.getInt("limit", 20), 50));
            YoutubeService service = ServiceList.YouTube;
            SearchExtractor extractor = service
                .getSearchExtractor(service.getSearchQHFactory().fromQuery(query, Collections.singletonList("videos"), ""));
            // getInitialPage() reads the answer; fetchPage() is what asks for it.
            extractor.fetchPage();
            ListExtractor.InfoItemsPage<InfoItem> page = extractor.getInitialPage();
            JSArray items = new JSArray();
            for (InfoItem item : page.getItems()) {
                if (items.length() >= limit) break;
                if (!(item instanceof StreamInfoItem)) continue;
                StreamInfoItem stream = (StreamInfoItem) item;
                String id = idOf(stream.getUrl());
                if (id.isEmpty()) continue;
                JSObject entry = new JSObject();
                entry.put("id", id);
                entry.put("title", stream.getName() == null ? "" : stream.getName());
                entry.put("artist", stream.getUploaderName() == null ? "" : stream.getUploaderName());
                entry.put("duration", stream.getDuration());
                entry.put("thumbnail", bestThumbnail(stream.getThumbnails()));
                items.put(entry);
            }
            JSObject result = new JSObject();
            result.put("items", items);
            return result;
        });
    }

    /** The audio stream the app plays/downloads: M4A first, then bitrate. */
    private static AudioStream bestAudio(StreamInfo info) {
        AudioStream best = null;
        long bestScore = Long.MIN_VALUE;
        for (AudioStream audio : info.getAudioStreams()) {
            if (!audio.isUrl() || audio.getUrl() == null || audio.getUrl().isEmpty()) continue;
            long score = (audio.getFormat() == MediaFormat.M4A ? 1_000_000L : 0) + audio.getAverageBitrate();
            if (score > bestScore) {
                bestScore = score;
                best = audio;
            }
        }
        return best;
    }

    @PluginMethod
    public void stream(PluginCall call) {
        run(call, () -> {
            String id = call.getString("id", "");
            if (id == null || !id.matches("[A-Za-z0-9_-]{11}")) throw new Exception("invalid id");
            YoutubeService service = ServiceList.YouTube;
            StreamInfo info = StreamInfo.getInfo(service, "https://www.youtube.com/watch?v=" + id);
            AudioStream best = bestAudio(info);
            if (best == null) throw new Exception("no audio stream");
            JSObject result = new JSObject();
            result.put("url", best.getUrl());
            result.put("bitrate", best.getAverageBitrate());
            result.put("format", best.getFormat() == null ? "" : best.getFormat().getName());
            result.put("mime", best.getFormat() == null ? "" : best.getFormat().getMimeType());
            return result;
        });
    }

    /**
     * Downloads the best audio stream into the app's files directory and
     * resolves with its path; the WebView reads it through Capacitor's file
     * server (convertFileSrc). This is the native half of "Descargar" in
     * src/data/downloads.js, which used to call a YtDlp plugin that no APK
     * ever shipped — so downloads always failed on device.
     */
    @PluginMethod
    public void download(PluginCall call) {
        run(call, () -> {
            String id = call.getString("id", "");
            if (id == null || !id.matches("[A-Za-z0-9_-]{11}")) throw new Exception("invalid id");
            YoutubeService service = ServiceList.YouTube;
            StreamInfo info = StreamInfo.getInfo(service, "https://www.youtube.com/watch?v=" + id);
            AudioStream best = bestAudio(info);
            if (best == null) throw new Exception("no audio stream");
            String ext = best.getFormat() == MediaFormat.M4A ? "m4a" : "audio";
            File dir = new File(getContext().getFilesDir(), "downloads");
            if (!dir.exists()) dir.mkdirs();
            File out = new File(dir, id + "." + ext);
            HttpURLConnection connection = (HttpURLConnection) new URL(best.getUrl()).openConnection();
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(120000);
            int code = connection.getResponseCode();
            if (code != 200) throw new Exception("http " + code);
            long total = connection.getContentLengthLong();
            long received = 0;
            int lastPercent = -1;
            try (InputStream in = connection.getInputStream(); OutputStream os = new FileOutputStream(out)) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) > 0) {
                    os.write(buffer, 0, read);
                    received += read;
                    if (total > 0) {
                        int percent = (int) Math.min(99, received * 100 / total);
                        if (percent != lastPercent) {
                            lastPercent = percent;
                            JSObject progress = new JSObject();
                            progress.put("id", id);
                            progress.put("progress", percent);
                            notifyListeners("dlProgress", progress);
                        }
                    }
                }
            }
            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("path", out.getAbsolutePath());
            result.put("format", best.getFormat() == null ? "" : best.getFormat().getName());
            result.put("size", out.length());
            return result;
        });
    }
}
