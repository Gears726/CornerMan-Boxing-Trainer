package com.dmfrickstudios.cornerman;

import android.app.Activity;
import android.graphics.Color;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.FrameLayout;
import java.util.Locale;

public class MainActivity extends Activity {
    private WebView webView;
    private TextToSpeech tts;
    private ToneGenerator tones;
    private boolean voiceReady = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(17,19,22));
        getWindow().setNavigationBarColor(Color.rgb(17,19,22));
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(17,19,22));
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(17,19,22));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100);
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !r.getUrl().toString().startsWith("file:///android_asset/");
            }
        });
        webView.addJavascriptInterface(new NativeBridge(), "CornerManNative");
        root.addView(webView, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        root.requestApplyInsets();
        try { tones = new ToneGenerator(AudioManager.STREAM_MUSIC, 78); }
        catch (RuntimeException ignored) { tones = null; }
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS && tts != null) {
                int lang = tts.setLanguage(Locale.US);
                voiceReady = lang != TextToSpeech.LANG_MISSING_DATA && lang != TextToSpeech.LANG_NOT_SUPPORTED;
                tts.setSpeechRate(0.93f);
            }
        });
        webView.loadUrl("file:///android_asset/index.html");
    }

    public class NativeBridge {
        @JavascriptInterface public void sound(String kind) {
            runOnUiThread(() -> {
               if (tones == null) return;
               try {
                   if ("warning".equals(kind)) tones.startTone(ToneGenerator.TONE_PROP_BEEP, 140);
                   else if ("work".equals(kind)) tones.startTone(ToneGenerator.TONE_PROP_ACK, 425);
                   else tones.startTone(ToneGenerator.TONE_PROP_BEEP2, 440);
               } catch (RuntimeException ignored) {}
            });
        }

        @JavascriptInterface public void speak(String phrase) {
            if (phrase == null || phrase.length() > 180) return;
            runOnUiThread(() -> {
                if (tts != null && voiceReady) {
                    tts.speak(phrase, TextToSpeech.QUEUE_FLUSH, null, "cornerman_" + System.currentTimeMillis());
                }
            });
        }

        @JavascriptInterface public void keepAwake(boolean enabled) {
            runOnUiThread(() -> {
                if (enabled) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }

    @Override protected void onPause() {
        if (webView != null) webView.evaluateJavascript("window.CornerMan && window.CornerMan.onBackground()", null);
        super.onPause();
    }

    @Override protected void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        if (tones != null) { tones.release(); }
        if (webView != null) { webView.removeJavascriptInterface("CornerManNative"); webView.destroy(); }
        super.onDestroy();
    }
}
