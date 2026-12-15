package com.fletbox.dr.music.fletbox;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.Settings;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * The device's media library for the web layer: MediaStore on Android.
 * The JS half is scanMedia()/filterMedia() in flet-box (src/tools/media.js).
 *
 * Android 13 split storage into per-type grants (READ_MEDIA_AUDIO/VIDEO/IMAGES);
 * older releases use READ_EXTERNAL_STORAGE. Each alias is requested only when
 * the matching type is scanned, and only if the manifest declares it.
 */
@CapacitorPlugin(
    name = "MediaLibrary",
    permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "video", strings = { Manifest.permission.READ_MEDIA_VIDEO }),
        @Permission(alias = "image", strings = { Manifest.permission.READ_MEDIA_IMAGES }),
        @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
    }
)
public class MediaLibraryPlugin extends Plugin {

    private static final String AUDIO = "audio";
    private static final String COLUMN_DURATION = "duration";

    private final ExecutorService executor = Executors.newCachedThreadPool();

    /** The permission aliases one scan needs. */
    private String[] aliasesFor(String type) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return new String[] { "storage" };
        }
        if ("video".equals(type)) return new String[] { "video" };
        if ("image".equals(type)) return new String[] { "image" };
        if ("all".equals(type)) return new String[] { AUDIO, "video", "image" };
        return new String[] { AUDIO };
    }

    private boolean granted(String[] aliases) {
        for (String alias : aliases) {
            if (getPermissionState(alias) != PermissionState.GRANTED) return false;
        }
        return true;
    }

    @PluginMethod
    public void scan(PluginCall call) {
        String[] aliases = aliasesFor(call.getString("type", AUDIO));
        if (!granted(aliases)) {
            requestPermissionForAliases(aliases, call, "afterPermission");
            return;
        }
        read(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        // The call keeps its data across the permission dialog.
        if (granted(aliasesFor(call.getString("type", AUDIO)))) read(call);
        else call.reject("permission denied");
    }

    private void read(PluginCall call) {
        String type = call.getString("type", AUDIO);
        JSArray items = new JSArray();
        try {
            if (AUDIO.equals(type) || "all".equals(type)) {
                collect(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, AUDIO, MediaStore.Audio.Media.IS_MUSIC + " != 0", items);
            }
            if ("video".equals(type) || "all".equals(type)) {
                collect(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, "video", null, items);
            }
            if ("image".equals(type) || "all".equals(type)) {
                collect(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, "image", null, items);
            }
        } catch (Exception error) {
            call.reject(error.getMessage() == null ? error.toString() : error.getMessage(), error);
            return;
        }
        JSObject result = new JSObject();
        result.put("items", items);
        call.resolve(result);
    }

    /**
     * Reads one MediaStore collection into `out`. Columns are looked up by name
     * per row because each type has its own (ARTIST/ALBUM only exist for audio,
     * DURATION not for images), and a missing one reads as empty.
     */
    private void collect(Uri collection, String type, String selection, JSArray out) {
        ContentResolver resolver = getContext().getContentResolver();
        java.util.List<String> columns = new java.util.ArrayList<>();
        columns.add(MediaStore.MediaColumns._ID);
        columns.add(MediaStore.MediaColumns.TITLE);
        columns.add(MediaStore.MediaColumns.DISPLAY_NAME);
        columns.add(MediaStore.MediaColumns.SIZE);
        columns.add(MediaStore.MediaColumns.MIME_TYPE);
        columns.add(MediaStore.MediaColumns.DATE_ADDED);
        if (!"image".equals(type)) columns.add(COLUMN_DURATION);
        if (AUDIO.equals(type)) {
            columns.add(MediaStore.Audio.Media.ARTIST);
            columns.add(MediaStore.Audio.Media.ALBUM);
        }
        // RELATIVE_PATH (the folder, e.g. "Music/Salsa/") exists from API 29;
        // projecting it below that would fail the whole query.
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            columns.add(MediaStore.MediaColumns.RELATIVE_PATH);
        }

        String[] projection = columns.toArray(new String[0]);
        try (Cursor cursor = resolver.query(collection, projection, selection, null, MediaStore.MediaColumns.TITLE + " ASC")) {
            if (cursor == null) return;
            while (cursor.moveToNext()) {
                long id = number(cursor, MediaStore.MediaColumns._ID);
                JSObject item = new JSObject();
                item.put("id", type + ":" + id);
                item.put("type", type);
                item.put("title", text(cursor, MediaStore.MediaColumns.TITLE));
                item.put("fileName", text(cursor, MediaStore.MediaColumns.DISPLAY_NAME));
                item.put("mimeType", text(cursor, MediaStore.MediaColumns.MIME_TYPE));
                item.put("size", number(cursor, MediaStore.MediaColumns.SIZE));
                // DATE_ADDED is seconds; the JS side works in milliseconds.
                item.put("addedAt", number(cursor, MediaStore.MediaColumns.DATE_ADDED) * 1000);
                // MediaStore reports milliseconds; MediaItem.duration is seconds.
                item.put("duration", number(cursor, COLUMN_DURATION) / 1000.0);
                if (AUDIO.equals(type)) {
                    item.put("artist", text(cursor, MediaStore.Audio.Media.ARTIST));
                    item.put("album", text(cursor, MediaStore.Audio.Media.ALBUM));
                    if (android.os.Build.VERSION.SDK_INT >= 29) {
                        item.put("folder", text(cursor, MediaStore.MediaColumns.RELATIVE_PATH));
                    }
                }
                // The WebView plays this through Capacitor's content:// server.
                item.put("uri", ContentUris.withAppendedId(collection, id).toString());
                out.put(item);
            }
        }
    }

    /**
     * System screens for the "music must not stop" guide. MIUI kills
     * backgrounded players unless the app is autostart-allowed and battery
     * unrestricted; the guide can only say so, these open the exact screen.
     * Each falls back to the app-details page, which exists everywhere.
     */
    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            openAppDetails(call);
        }
    }

    @PluginMethod
    public void openAutostartSettings(PluginCall call) {
        Intent intent = new Intent();
        intent.setComponent(new ComponentName(
            "com.miui.securitycenter",
            "com.miui.permcenter.autostart.AutoStartManagementActivity"));
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            openAppDetails(call);
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        openAppDetails(call);
    }

    private void openAppDetails(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
        }
    }

    /**
     * Opens Android's folder picker (SAF) and scans what it returns. The tree
     * grant is persisted, so the same folder keeps working after a restart.
     * No storage permission is involved: the reader picked the folder.
     */
    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "folderPicked");
    }

    @ActivityCallback
    private void folderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            call.reject("cancelled");
            return;
        }
        final Uri tree = data.getData();
        try {
            getContext().getContentResolver()
                .takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException ignored) {
            // Some providers do not offer persistable grants; the scan still runs now.
        }
        executor.execute(() -> {
            try {
                JSArray items = new JSArray();
                scanTree(tree, DocumentsContract.getTreeDocumentId(tree), items, "");
                JSObject ret = new JSObject();
                ret.put("tree", tree.toString());
                ret.put("items", items);
                call.resolve(ret);
            } catch (Throwable error) {
                call.reject(error.getMessage() == null ? error.toString() : error.getMessage());
            }
        });
    }

    /** Every audio document under one tree, depth first, folder included. */
    private void scanTree(Uri tree, String parentId, JSArray out, String folder) {
        if (out.length() >= 5000) return;
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId);
        String[] projection = {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE
        };
        ContentResolver resolver = getContext().getContentResolver();
        try (Cursor cursor = resolver.query(children, projection, null, null, null)) {
            if (cursor == null) return;
            while (cursor.moveToNext()) {
                String id = cursor.getString(0);
                String name = cursor.getString(1);
                String mime = cursor.getString(2);
                long size = cursor.getLong(3);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    scanTree(tree, id, out, folder.isEmpty() ? name : folder + "/" + name);
                    continue;
                }
                if (!isAudio(mime, name)) continue;
                JSObject item = new JSObject();
                item.put("id", id);
                item.put("title", name == null ? "" : name.replaceFirst("\\.[A-Za-z0-9]{2,5}$", ""));
                item.put("fileName", name == null ? "" : name);
                item.put("mimeType", mime == null ? "" : mime);
                item.put("size", size);
                if (!folder.isEmpty()) item.put("folder", folder);
                item.put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, id).toString());
                out.put(item);
            }
        }
    }

    private boolean isAudio(String mime, String name) {
        if (mime != null && mime.startsWith("audio/")) return true;
        if (mime != null && mime.startsWith("video/")) return true;
        String lower = name == null ? "" : name.toLowerCase();
        return lower.matches(".*\\.(mp3|m4a|m4b|aac|flac|ogg|oga|opus|wav|wma|aiff|aif|mp4|webm|amr|mid|midi)$");
    }

    private String text(Cursor cursor, String column) {
        int index = cursor.getColumnIndex(column);
        if (index < 0) return "";
        String value = cursor.getString(index);
        return value == null ? "" : value;
    }

    private long number(Cursor cursor, String column) {
        int index = cursor.getColumnIndex(column);
        return index < 0 ? 0 : cursor.getLong(index);
    }
}
