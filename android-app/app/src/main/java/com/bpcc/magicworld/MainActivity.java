package com.bpcc.magicworld;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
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

/**
 * BPCC 魔术世界安卓壳：系统 WebView 全屏加载线上游戏。
 * 定制点：沉浸式全屏、屏幕常亮、禁橡皮筋与长按菜单、加载/断网重试页、UA 标记 BPCCApp。
 * 游戏内容全部来自线上服务器，壳本身几乎不需要更新。
 */
public class MainActivity extends Activity {
    private static final String GAME_URL = "https://40dashou.baconmagic.cn/";
    private WebView webView;
    private View splash;
    private View errorView;
    private boolean finishedOnce = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout root = new FrameLayout(this);
        setContentView(root);

        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setOnLongClickListener(v -> true);
        root.addView(webView);

        splash = makeSplash();
        root.addView(splash);

        errorView = makeErrorView();
        errorView.setVisibility(View.GONE);
        root.addView(errorView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setLoadsImagesAutomatically(true);
        s.setUserAgentString(s.getUserAgentString() + " BPCCApp/1.0");

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if (host != null && (host.contains("baconmagic.cn") || "107.174.42.43".equals(host))) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    showError();
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                finishedOnce = true;
                splash.setVisibility(View.GONE);
                errorView.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
            }
        });

        applyImmersive();
        webView.loadUrl(GAME_URL);
        webView.postDelayed(() -> {
            if (!finishedOnce) splash.setVisibility(View.GONE);
        }, 10000);
    }

    private View makeSplash() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.rgb(24, 16, 38));
        TextView title = new TextView(this);
        title.setText("魔术世界");
        title.setTextSize(30);
        title.setTextColor(Color.parseColor("#ffe6b0"));
        title.setGravity(Gravity.CENTER);
        box.addView(title);
        TextView sub = new TextView(this);
        sub.setText("BPCC · Bacon Playing Card Company");
        sub.setTextSize(13);
        sub.setTextColor(Color.parseColor("#cdbfe8"));
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, 12, 0, 0);
        box.addView(sub);
        TextView loading = new TextView(this);
        loading.setText("正在打开世界…");
        loading.setTextSize(14);
        loading.setTextColor(Color.parseColor("#9a8fb5"));
        loading.setGravity(Gravity.CENTER);
        loading.setPadding(0, 36, 0, 0);
        box.addView(loading);
        return box;
    }

    private View makeErrorView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(48, 48, 48, 48);
        box.setBackgroundColor(Color.rgb(24, 18, 46));
        TextView title = new TextView(this);
        title.setText("连接不上服务器");
        title.setTextSize(22);
        title.setTextColor(Color.parseColor("#ffe6b0"));
        title.setGravity(Gravity.CENTER);
        box.addView(title);
        TextView desc = new TextView(this);
        desc.setText("检查网络后重试。角色进度都存在服务器上，不会丢。");
        desc.setTextSize(14);
        desc.setTextColor(Color.parseColor("#cdbfe8"));
        desc.setGravity(Gravity.CENTER);
        desc.setPadding(0, 18, 0, 36);
        box.addView(desc);
        Button retry = new Button(this);
        retry.setText("重新连接");
        retry.setOnClickListener(v -> {
            errorView.setVisibility(View.GONE);
            splash.setVisibility(View.VISIBLE);
            webView.setVisibility(View.VISIBLE);
            webView.loadUrl(GAME_URL);
        });
        box.addView(retry);
        return box;
    }

    private void showError() {
        splash.setVisibility(View.GONE);
        webView.setVisibility(View.GONE);
        errorView.setVisibility(View.VISIBLE);
    }

    private void applyImmersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        applyImmersive();
        if (webView != null) webView.onResume();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            moveTaskToBack(true);
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
