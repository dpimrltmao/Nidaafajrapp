package com.nidaa.fajr;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** The same incoming wake-up screen handles every alarm, including a cold start. */
public class FajrCallActivity extends Activity {
    private static final int SURFACE = Color.rgb(18, 24, 36);
    private static final int GOLD = Color.rgb(226, 168, 86);
    private static final int LIGHT = Color.rgb(244, 246, 250);
    private String sessionId;
    private TextView status;
    private Button answer;
    private Button snooze;
    private Button dismiss;
    private final Runnable sessionChanged = this::refresh;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        sessionId = getIntent().getStringExtra(FajrAlarmStorage.ID);
        FajrAlarmStorage.Alarm alarm = FajrCallService.active(sessionId);
        if (alarm == null) {
            finish();
            return;
        }
        showOnLockScreen();
        setContentView(createScreen(alarm));
    }

    @SuppressWarnings("deprecation")
    private void showOnLockScreen() {
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @Override
    protected void onStart() {
        super.onStart();
        FajrCallService.observe(sessionChanged);
        refresh();
    }

    @Override
    protected void onStop() {
        FajrCallService.unobserve(sessionChanged);
        super.onStop();
    }

    private View createScreen(FajrAlarmStorage.Alarm alarm) {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[]{Color.rgb(30, 44, 64), SURFACE, Color.rgb(10, 14, 22)}));

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        content.setPadding(dp(24), dp(56), dp(24), dp(40));
        scroll.addView(content);

        label(content, alarm.test() ? "NIDAA • TEST CALL" : "NIDAA • FAJR ALARM", 14, GOLD, 0);
        ImageView avatar = new ImageView(this);
        avatar.setImageResource(android.R.drawable.ic_menu_call);
        avatar.setColorFilter(GOLD);
        avatar.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        avatar.setPadding(dp(21), dp(21), dp(21), dp(21));
        GradientDrawable circle = new GradientDrawable();
        circle.setColor(SURFACE);
        circle.setShape(GradientDrawable.OVAL);
        avatar.setBackground(circle);
        LinearLayout.LayoutParams avatarBounds = new LinearLayout.LayoutParams(dp(78), dp(78));
        avatarBounds.topMargin = dp(32);
        content.addView(avatar, avatarBounds);
        status = label(content, "Incoming wake-up call", 18, LIGHT, 24);
        TextView caller = label(content, alarm.voice().name(), 34, LIGHT, 8);
        caller.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        label(content, alarm.voice().subtitle(), 16, Color.rgb(172, 184, 202), 6);

        answer = button(content, "Answer", Color.rgb(27, 122, 75), FajrCallService.ANSWER, 48);
        snooze = button(content, "Snooze 5 min", SURFACE, FajrCallService.SNOOZE, 12);
        dismiss = button(content, "Dismiss", Color.rgb(123, 42, 54), FajrCallService.DISMISS, 12);
        return scroll;
    }

    private TextView label(LinearLayout group, String text, int size, int color, int top) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = dp(top);
        group.addView(view, params);
        return view;
    }

    private Button button(LinearLayout group, String title, int color, String action, int top) {
        Button button = new Button(this);
        button.setText(title);
        button.setAllCaps(false);
        button.setTextSize(18);
        button.setTextColor(LIGHT);
        button.setMinHeight(dp(56));
        GradientDrawable background = new GradientDrawable();
        background.setColor(color);
        background.setCornerRadius(dp(28));
        button.setBackground(background);
        button.setOnClickListener(view -> FajrCallService.act(sessionId, action));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            Math.min(dp(320), getResources().getDisplayMetrics().widthPixels - dp(48)), -2);
        params.topMargin = dp(top);
        group.addView(button, params);
        return button;
    }

    private void refresh() {
        if (FajrCallService.active(sessionId) == null) {
            finish();
            return;
        }
        if (status == null || !FajrCallService.isAnswered(sessionId)) return;
        status.setText(R.string.fajr_playing_adhan);
        answer.setVisibility(View.GONE);
        snooze.setVisibility(View.GONE);
        dismiss.setText(R.string.fajr_end_call);
        dismiss.setOnClickListener(view -> FajrCallService.act(sessionId, FajrCallService.END));
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
