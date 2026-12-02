package com.nidaa.fajr;

import android.app.Activity;
import android.content.Intent;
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
    private Button decline;
    private Button end;
    private LinearLayout quiz;
    private TextView quizPrompt;
    private TextView quizFeedback;
    private final Button[] choices = new Button[4];
    private final Runnable sessionChanged = this::refresh;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        showOnLockScreen();
        openSession(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openSession(intent);
    }

    private void openSession(Intent intent) {
        String id = intent.getStringExtra(FajrAlarmStorage.ID);
        FajrAlarmStorage.Alarm alarm = FajrCallService.active(id);
        if (alarm == null) {
            if (FajrCallService.active(sessionId) == null) finish();
            return;
        }
        if (!id.equals(sessionId)) {
            sessionId = id;
            setContentView(createScreen(alarm));
        }
        FajrCallService.act(sessionId, intent.getAction());
        refresh();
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

        answer = button(content, getString(R.string.fajr_answer), Color.rgb(27, 122, 75), 32);
        answer.setOnClickListener(view -> FajrCallService.act(sessionId, FajrCallService.ANSWER));
        decline = button(content, getString(R.string.fajr_decline), Color.rgb(123, 42, 54), 12);
        decline.setOnClickListener(view -> FajrCallService.act(sessionId, FajrCallService.DECLINE));
        end = button(content, getString(R.string.fajr_end_call), Color.rgb(123, 42, 54), 32);
        end.setOnClickListener(view -> FajrCallService.act(sessionId, FajrCallService.END));

        quiz = new LinearLayout(this);
        quiz.setOrientation(LinearLayout.VERTICAL);
        quiz.setGravity(Gravity.CENTER);
        content.addView(quiz);
        quizPrompt = label(quiz, "", 26, GOLD, 20);
        quizFeedback = label(quiz, "", 15, Color.rgb(252, 165, 165), 10);
        quizFeedback.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        LinearLayout[] rows = {new LinearLayout(this), new LinearLayout(this)};
        for (LinearLayout row : rows) {
            quiz.addView(row, new LinearLayout.LayoutParams(
                Math.min(dp(320), getResources().getDisplayMetrics().widthPixels - dp(48)), -2));
        }
        for (int i = 0; i < choices.length; i++) {
            int choice = FajrCallService.wakeSession(sessionId).choices().get(i);
            choices[i] = button(rows[i / 2], Integer.toString(choice), Color.rgb(31, 48, 69), 8);
            LinearLayout.LayoutParams choiceParams = new LinearLayout.LayoutParams(0, -2, 1);
            choiceParams.setMargins(dp(4), dp(8), dp(4), 0);
            choices[i].setLayoutParams(choiceParams);
            choices[i].setOnClickListener(view -> FajrCallService.selectAnswer(sessionId, choice));
        }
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

    private Button button(LinearLayout group, String title, int color, int top) {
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
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            Math.min(dp(320), getResources().getDisplayMetrics().widthPixels - dp(48)), -2);
        params.topMargin = dp(top);
        group.addView(button, params);
        return button;
    }

    private void refresh() {
        FajrWakeSession session = FajrCallService.wakeSession(sessionId);
        if (session == null) {
            finish();
            return;
        }
        boolean ringing = session.phase() == FajrWakeSession.Phase.RINGING;
        boolean checking = session.phase() == FajrWakeSession.Phase.QUIZ;
        boolean playing = FajrCallService.isAdhanPlaying(sessionId);
        if (ringing || playing) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        status.setText(ringing ? R.string.fajr_incoming_call
            : checking ? R.string.fajr_wake_quiz : R.string.fajr_playing_adhan);
        answer.setVisibility(ringing ? View.VISIBLE : View.GONE);
        decline.setVisibility(ringing ? View.VISIBLE : View.GONE);
        end.setVisibility(!ringing && !checking ? View.VISIBLE : View.GONE);
        quiz.setVisibility(checking ? View.VISIBLE : View.GONE);
        if (checking) {
            quizPrompt.setText(getString(R.string.fajr_quiz_question, session.first(), session.second()));
            quizFeedback.setText(session.incorrect() ? R.string.fajr_quiz_retry : R.string.fajr_quiz_help);
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
