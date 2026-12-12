package com.polisync.kejetiamarket;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.SafeBrowsingResponse;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.content.ClipData;
import android.net.http.SslError;

import java.util.Locale;

/** A restricted remote-content shell. It deliberately exposes no JavaScript bridge. */
public final class MainActivity extends Activity {
    private static final String HOME_URL = "https://kejetiaonlinemall.com/";
    private static final String PRIMARY_HOST = "kejetiaonlinemall.com";
    private static final String WWW_HOST = "www.kejetiaonlinemall.com";
    private static final int REQUEST_LOCATION_PERMISSION = 4101;
    private static final int REQUEST_FILE_PICKER = 4102;

    private WebView webView;
    private View errorPanel;
    private GeolocationPermissions.Callback pendingGeolocationCallback;
    private String pendingGeolocationOrigin;
    private ValueCallback<Uri[]> pendingFileChooserCallback;
    private boolean pendingFileChooserMultiple;
    private String pendingFileChooserOrigin;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // Needed for the system picker’s permission-granted content:// upload URIs.
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                Uri uri = Uri.parse(origin);
                if (!isKejetiaHost(uri)) {
                    callback.invoke(origin, false, false);
                    return;
                }
                boolean hasLocationPermission = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                if (hasLocationPermission) {
                    callback.invoke(origin, true, false);
                    return;
                }
                pendingGeolocationOrigin = origin;
                pendingGeolocationCallback = callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, REQUEST_LOCATION_PERMISSION);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                Uri pageUri = view == null || view.getUrl() == null ? null : Uri.parse(view.getUrl());
                if (!isKejetiaHost(pageUri)) {
                    filePathCallback.onReceiveValue(null);
                    return true;
                }
                if (pendingFileChooserCallback != null) pendingFileChooserCallback.onReceiveValue(null);
                pendingFileChooserCallback = filePathCallback;
                pendingFileChooserOrigin = pageUri.getScheme() + "://" + pageUri.getHost().toLowerCase(Locale.ROOT)
                        + (pageUri.getPort() == -1 ? "" : ":" + pageUri.getPort());
                pendingFileChooserMultiple = fileChooserParams != null && fileChooserParams.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES, allowedUploadMimeTypes(fileChooserParams));
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, pendingFileChooserMultiple);
                try {
                    startActivityForResult(intent, REQUEST_FILE_PICKER);
                    return true;
                } catch (ActivityNotFoundException ignored) {
                    pendingFileChooserCallback = null;
                    pendingFileChooserOrigin = null;
                    filePathCallback.onReceiveValue(null);
                    return false;
                }
            }
        });
        webView.setWebViewClient(new RestrictedNavigationClient());
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));

        errorPanel = createErrorPanel();
        errorPanel.setVisibility(View.GONE);
        root.addView(errorPanel, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        if (savedInstanceState != null && webView.restoreState(savedInstanceState) != null) {
            // Restored WebView state retains the hosted navigation history.
        } else {
            webView.loadUrl(HOME_URL);
        }
    }

    private View createErrorPanel() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setPadding(32, 32, 32, 32);
        panel.setBackgroundColor(Color.WHITE);
        TextView message = new TextView(this);
        message.setText("Kejetia Online Mall is temporarily unavailable. Check your connection and try again.");
        message.setTextColor(Color.rgb(35, 35, 35));
        message.setTextSize(18);
        message.setGravity(Gravity.CENTER);
        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setOnClickListener(v -> {
            errorPanel.setVisibility(View.GONE);
            webView.reload();
        });
        panel.addView(message);
        panel.addView(retry);
        return panel;
    }

    private boolean isKejetiaHost(Uri uri) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) return false;
        int port = uri.getPort();
        if (port != -1 && port != 443) return false;
        String host = uri.getHost();
        return host != null && (PRIMARY_HOST.equalsIgnoreCase(host) || WWW_HOST.equalsIgnoreCase(host));
    }

    private boolean isSameAllowedOrigin(String expectedOrigin, Uri currentUri) {
        if (expectedOrigin == null || !isKejetiaHost(currentUri)) return false;
        String currentOrigin = currentUri.getScheme() + "://" + currentUri.getHost().toLowerCase(Locale.ROOT)
                + (currentUri.getPort() == -1 ? "" : ":" + currentUri.getPort());
        return expectedOrigin.equalsIgnoreCase(currentOrigin);
    }

    private boolean isAllowedUploadUri(Uri uri) {
        if (uri == null || !"content".equalsIgnoreCase(uri.getScheme())) return false;
        String mimeType = getContentResolver().getType(uri);
        if (mimeType == null) return false;
        String normalizedType = mimeType.toLowerCase(Locale.ROOT);
        return normalizedType.startsWith("image/") || normalizedType.startsWith("video/");
    }

    private String[] allowedUploadMimeTypes(WebChromeClient.FileChooserParams params) {
        java.util.LinkedHashSet<String> types = new java.util.LinkedHashSet<>();
        if (params != null && params.getAcceptTypes() != null) {
            for (String raw : params.getAcceptTypes()) {
                if (raw == null) continue;
                for (String candidate : raw.split(",")) {
                    String type = candidate.trim().toLowerCase(Locale.ROOT);
                    if (type.startsWith("image/") || type.startsWith("video/")) types.add(type);
                }
            }
        }
        if (types.isEmpty()) {
            types.add("image/*");
            types.add("video/*");
        }
        return types.toArray(new String[0]);
    }

    private boolean isSafeExternalUri(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        return "https".equals(scheme) || "mailto".equals(scheme) || "tel".equals(scheme);
    }

    private void openExternal(Uri uri) {
        if (!isSafeExternalUri(uri)) {
            Toast.makeText(this, "This link type is not supported.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            Toast.makeText(this, "No app is available to open this link.", Toast.LENGTH_SHORT).show();
        }
    }

    private final class RestrictedNavigationClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isKejetiaHost(uri)) return false;
            openExternal(uri);
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            errorPanel.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) errorPanel.setVisibility(View.VISIBLE);
        }

        @Override
        public void onSafeBrowsingHit(WebView view, WebResourceRequest request, int threatType,
                                      SafeBrowsingResponse callback) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) callback.backToSafety(true);
            else super.onSafeBrowsingHit(view, request, threatType, callback);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_LOCATION_PERMISSION && pendingGeolocationCallback != null) {
            boolean granted = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            pendingGeolocationCallback.invoke(pendingGeolocationOrigin, granted, false);
            pendingGeolocationCallback = null;
            pendingGeolocationOrigin = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_FILE_PICKER && pendingFileChooserCallback != null) {
            Uri[] results = null;
            Uri currentUri = webView == null || webView.getUrl() == null ? null : Uri.parse(webView.getUrl());
            boolean sameOrigin = isSameAllowedOrigin(pendingFileChooserOrigin, currentUri);
            if (sameOrigin && resultCode == RESULT_OK && data != null) {
                ClipData clipData = data.getClipData();
                if (clipData != null) {
                    int count = pendingFileChooserMultiple ? clipData.getItemCount() : Math.min(1, clipData.getItemCount());
                    java.util.ArrayList<Uri> accepted = new java.util.ArrayList<>();
                    for (int i = 0; i < count; i++) {
                        Uri candidate = clipData.getItemAt(i).getUri();
                        if (isAllowedUploadUri(candidate)) accepted.add(candidate);
                    }
                    results = accepted.toArray(new Uri[0]);
                } else if (data.getData() != null && isAllowedUploadUri(data.getData())) {
                    results = new Uri[]{data.getData()};
                }
            }
            pendingFileChooserCallback.onReceiveValue(results);
            pendingFileChooserCallback = null;
            pendingFileChooserOrigin = null;
            pendingFileChooserMultiple = false;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (pendingGeolocationCallback != null) {
            pendingGeolocationCallback.invoke(pendingGeolocationOrigin, false, false);
            pendingGeolocationCallback = null;
            pendingGeolocationOrigin = null;
        }
        if (pendingFileChooserCallback != null) {
            pendingFileChooserCallback.onReceiveValue(null);
            pendingFileChooserCallback = null;
            pendingFileChooserOrigin = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
