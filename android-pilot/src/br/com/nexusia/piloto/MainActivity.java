package br.com.nexusia.piloto;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.graphics.Insets;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public final class MainActivity extends Activity {
    private static final Uri NEXUS =
        Uri.parse("https://alexlinearfrotas-dev.github.io/nexus-ia/conta.html?v=4.22-android");
    private static final int DARK = Color.rgb(16, 17, 19);
    private TextView message;

    @SuppressWarnings("deprecation")
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        ScrollView frame = new ScrollView(this);
        frame.setFillViewport(true);
        frame.setBackgroundColor(DARK);
        LinearLayout content = new LinearLayout(this);
        content.setGravity(Gravity.CENTER);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(24), dp(28), dp(24), dp(28));
        frame.addView(content, new ScrollView.LayoutParams(-1, -1));
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.nexus_icon);
        logo.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        content.addView(logo, new LinearLayout.LayoutParams(dp(72), dp(72)));
        content.addView(label("NEXUS IA", 28, Color.WHITE), spaced(15));
        content.addView(label("Piloto Android · 4.22", 15, 0xffa6abad), spaced(5));
        Button open = new Button(this);
        open.setText("Abrir a NEXUS");
        open.setAllCaps(false);
        open.setMinHeight(dp(48));
        open.setOnClickListener(v -> openNexus());
        content.addView(open, spaced(21));
        message = label("Abre o endereço oficial da NEXUS pelo navegador.", 14, 0xffb3b8bf);
        message.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        content.addView(message, spaced(12));
        setContentView(frame);
    }

    private void openNexus() {
        // The installed browser keeps control of credentials, downloads and media permission prompts.
        Intent chrome = new Intent(Intent.ACTION_VIEW, NEXUS);
        chrome.addCategory(Intent.CATEGORY_BROWSABLE);
        chrome.setPackage("com.android.chrome");
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        chrome.putExtras(extras);
        chrome.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", DARK);
        try {
            startActivity(chrome);
        } catch (ActivityNotFoundException unavailable) {
            Intent fallback = new Intent(Intent.ACTION_VIEW, NEXUS);
            fallback.addCategory(Intent.CATEGORY_BROWSABLE);
            try {
                startActivity(fallback);
            } catch (ActivityNotFoundException missing) {
                message.setText("Nenhum navegador disponível. Abra o endereço oficial da NEXUS em um navegador Android.");
            }
        }
    }

    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private LinearLayout.LayoutParams spaced(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(top); return p;
    }
    private TextView label(String text, int sp, int color) {
        TextView v = new TextView(this); v.setGravity(Gravity.CENTER);
        v.setText(text); v.setTextSize(sp); v.setTextColor(color); return v;
    }
}
