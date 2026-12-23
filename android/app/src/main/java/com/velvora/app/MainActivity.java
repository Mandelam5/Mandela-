package com.velvora.app;

import android.annotation.SuppressLint;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.splashscreen.SplashScreen;

public class MainActivity extends AppCompatActivity {
    private static final String PREFS_NAME = "velvora_prefs";
    private static final String KEY_SERVER_URL = "server_url";

    private WebView webView;
    private LinearLayout errorView;
    private TextView errorMessageView;
    private EditText urlInputView;
    private String currentUrl;
    private boolean pageFailed = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        setTheme(R.style.Theme_Velvora);
        super.onCreate(savedInstanceState);

        int bgDark = Color.parseColor("#0B0E14");
        getWindow().setStatusBarColor(bgDark);
        getWindow().setNavigationBarColor(bgDark);

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String defaultUrl = getString(R.string.velvora_app_url);
        String savedUrl = prefs.getString(KEY_SERVER_URL, "");
        currentUrl = isValidHttpsUrl(savedUrl) ? savedUrl : defaultUrl;

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(bgDark);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.setBackgroundColor(bgDark);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                return !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    pageFailed = true;
                    showErrorState("Unable to reach the VELVORA server. Check your internet connection or confirm your server URL below.");
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                super.onReceivedHttpError(view, request, errorResponse);
                if (request != null && request.isForMainFrame() && errorResponse != null) {
                    int code = errorResponse.getStatusCode();
                    if (code >= 400 && code != 401) {
                        pageFailed = true;
                        if (code == 404) {
                            showErrorState("The server returned HTTP 404 (not published yet). Publish VELVORA first, then tap Retry, or enter your live HTTPS URL below.");
                        } else {
                            showErrorState("The server returned HTTP " + code + ". Try again shortly or update the live HTTPS URL below.");
                        }
                    }
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (!pageFailed) {
                    showWebViewState();
                }
            }
        });

        errorView = buildErrorView(bgDark, prefs);
        errorView.setVisibility(View.GONE);

        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        root.addView(errorView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
        webView.loadUrl(currentUrl);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.getVisibility() == View.VISIBLE && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    finish();
                }
            }
        });
    }

    private LinearLayout buildErrorView(int bgDark, SharedPreferences prefs) {
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setGravity(Gravity.CENTER);
        container.setBackgroundColor(bgDark);
        int sidePad = dp(28);
        container.setPadding(sidePad, sidePad, sidePad, sidePad);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.splash_logo);
        logo.setContentDescription("VELVORA");
        LinearLayout.LayoutParams logoParams = new LinearLayout.LayoutParams(dp(72), dp(72));
        logoParams.bottomMargin = dp(18);
        container.addView(logo, logoParams);

        TextView brandTitle = new TextView(this);
        brandTitle.setText("VELVORA");
        brandTitle.setTextColor(Color.parseColor("#F1F4F9"));
        brandTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        brandTitle.setTypeface(Typeface.DEFAULT_BOLD);
        brandTitle.setLetterSpacing(0.22f);
        brandTitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        titleParams.bottomMargin = dp(10);
        container.addView(brandTitle, titleParams);

        errorMessageView = new TextView(this);
        errorMessageView.setText("Unable to connect right now. Check your internet connection and try again.");
        errorMessageView.setTextColor(Color.parseColor("#9AA4B5"));
        errorMessageView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        errorMessageView.setGravity(Gravity.CENTER);
        errorMessageView.setLineSpacing(dp(4), 1.0f);
        LinearLayout.LayoutParams msgParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        msgParams.bottomMargin = dp(22);
        container.addView(errorMessageView, msgParams);

        urlInputView = new EditText(this);
        urlInputView.setText(currentUrl);
        urlInputView.setHint("https://your-published-url.run.app");
        urlInputView.setHintTextColor(Color.parseColor("#5E687B"));
        urlInputView.setTextColor(Color.parseColor("#F1F4F9"));
        urlInputView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        urlInputView.setSingleLine(true);
        urlInputView.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlInputView.setPadding(dp(14), dp(12), dp(14), dp(12));
        GradientDrawable inputBg = new GradientDrawable();
        inputBg.setColor(Color.parseColor("#131822"));
        inputBg.setStroke(dp(1), Color.parseColor("#252D3F"));
        inputBg.setCornerRadius(dp(12));
        urlInputView.setBackground(inputBg);
        LinearLayout.LayoutParams inputParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(48)
        );
        inputParams.bottomMargin = dp(14);
        container.addView(urlInputView, inputParams);

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        buttons.setGravity(Gravity.CENTER);

        Button retryBtn = new Button(this);
        retryBtn.setText("Connect & Retry");
        retryBtn.setAllCaps(false);
        retryBtn.setTextColor(Color.WHITE);
        retryBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        retryBtn.setTypeface(Typeface.DEFAULT_BOLD);
        retryBtn.setMinHeight(dp(48));
        retryBtn.setPadding(dp(24), dp(10), dp(24), dp(10));

        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#2451F5"));
        btnBg.setCornerRadius(dp(12));
        retryBtn.setBackground(btnBg);

        retryBtn.setOnClickListener(v -> {
            String entered = urlInputView.getText() != null ? urlInputView.getText().toString().trim() : "";
            while (entered.endsWith(".")) {
                entered = entered.substring(0, entered.length() - 1);
            }
            if (isValidHttpsUrl(entered)) {
                currentUrl = entered;
                prefs.edit().putString(KEY_SERVER_URL, currentUrl).apply();
                pageFailed = false;
                showWebViewState();
                webView.loadUrl(currentUrl);
            } else {
                errorMessageView.setText("Please enter a valid live URL starting with https://");
            }
        });

        LinearLayout.LayoutParams btnParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        buttons.addView(retryBtn, btnParams);

        container.addView(buttons, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        return container;
    }

    private boolean isValidHttpsUrl(String value) {
        if (value == null || value.isEmpty()) return false;
        try {
            Uri uri = Uri.parse(value);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && !uri.getHost().isEmpty();
        } catch (Exception e) {
            return false;
        }
    }

    private void showErrorState(String message) {
        runOnUiThread(() -> {
            if (errorView != null && webView != null) {
                if (errorMessageView != null && message != null) {
                    errorMessageView.setText(message);
                }
                if (urlInputView != null) {
                    urlInputView.setText(currentUrl);
                }
                webView.setVisibility(View.GONE);
                errorView.setVisibility(View.VISIBLE);
            }
        });
    }

    private void showWebViewState() {
        runOnUiThread(() -> {
            if (errorView != null && webView != null) {
                errorView.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
            }
        });
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
