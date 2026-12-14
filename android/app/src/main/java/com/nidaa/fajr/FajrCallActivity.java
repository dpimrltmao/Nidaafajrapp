package com.nidaa.fajr;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.core.graphics.ColorUtils;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/** The same incoming wake-up screen handles every alarm, including a cold start. */
public class FajrCallActivity extends Activity {
    private static final int SURFACE = Color.rgb(18, 24, 36);
    private static final int GOLD = Color.rgb(226, 168, 86);
    private static final int LIGHT = Color.rgb(244, 246, 250);
    private String sessionId;
    private TextView status;
    private Button answer;
    private Button decline;
    private LinearLayout identity;
    private GradientDrawable sky;
    private LinearLayout quiz;
    private LinearLayout recitation;
    private TextView surahName;
    private TextView surahText;
    private TextView recitationCount;
    private Button countRecitation;
    private String[] surahNames;
    private String[] surahTexts;
    private LinearLayout walk;
    private TextView walkHelp;
    private TextView stepCount;
    private ProgressBar stepProgress;
    private Button finishWake;
    private int displayedSurah = -1;
    private int displayedSteps = -1;
    private TextView quizPrompt;
    private TextView quizFeedback;
    private final Button[] choices = new Button[4];
    private final Runnable sessionChanged = this::refresh;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setVolumeControlStream(AudioManager.STREAM_ALARM);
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
        sky = new GradientDrawable();
        sky.setOrientation(GradientDrawable.Orientation.TOP_BOTTOM);
        updateSky(0);
        scroll.setBackground(sky);
        displayedSurah = -1;
        displayedSteps = -1;

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        content.setPadding(dp(24), dp(56), dp(24), dp(40));
        ViewCompat.setOnApplyWindowInsetsListener(scroll, (view, insets) -> {
            var padding = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            content.setPadding(Math.max(dp(24), padding.left), Math.max(dp(56), padding.top),
                Math.max(dp(24), padding.right), Math.max(dp(40), padding.bottom));
            return insets;
        });
        scroll.addView(content);

        label(content, alarm.test() ? "NIDAA • TEST CALL" :
            alarm.voice().early() ? "NIDAA • PRE-FAJR REMINDER" : "NIDAA • FAJR ALARM", 14, GOLD, 0);
        identity = column(content);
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
        identity.addView(avatar, avatarBounds);
        TextView caller = label(identity, alarm.voice().name(), 34, LIGHT, 8);
        caller.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        label(identity, alarm.voice().subtitle(), 16, Color.rgb(172, 184, 202), 6);
        status = label(content, "", 25, LIGHT, 24);
        status.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        ViewCompat.setAccessibilityHeading(status, true);

        answer = button(content, getString(R.string.fajr_answer), Color.rgb(27, 122, 75), 32);
        answer.setOnClickListener(view -> FajrCallService.act(sessionId, FajrCallService.ANSWER));
        decline = button(content, getString(R.string.fajr_decline), Color.rgb(123, 42, 54), 12);
        decline.setOnClickListener(view -> FajrCallService.act(sessionId, FajrCallService.DECLINE));
        button(content, "Stop alarm", Color.rgb(49, 61, 77), 12)
            .setOnClickListener(view -> FajrCallService.act(sessionId, FajrCallService.STOP));
        quiz = column(content);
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
        createRecitation(content);
        createWalk(content);
        return scroll;
    }

    private LinearLayout column(LinearLayout group) {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        group.addView(panel, new LinearLayout.LayoutParams(-1, -2));
        return panel;
    }

    private void createRecitation(LinearLayout content) {
        recitation = column(content);
        surahNames = getResources().getStringArray(R.array.fajr_surah_names);
        surahTexts = getResources().getStringArray(R.array.fajr_surah_texts);
        surahName = label(recitation, "", 20, GOLD, 16);
        surahText = label(recitation, "", 27, LIGHT, 12);
        surahText.setTextDirection(View.TEXT_DIRECTION_RTL);
        surahText.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        surahText.setTextLocale(java.util.Locale.forLanguageTag("ar"));
        surahText.setLineSpacing(dp(5), 1f);
        recitationCount = label(recitation, "", 16, LIGHT, 16);
        recitationCount.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        countRecitation = button(recitation, getString(R.string.fajr_count_recitation), Color.rgb(35, 78, 86), 10);
        label(recitation, getString(R.string.fajr_recitation_help), 14, LIGHT, 10);
    }

    private void createWalk(LinearLayout content) {
        walk = column(content);
        walkHelp = label(walk, "", 17, LIGHT, 12);
        stepCount = label(walk, "", 28, GOLD, 20);
        stepCount.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        stepProgress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        stepProgress.setMax(FajrStepCounter.GOAL);
        stepProgress.setProgressTintList(android.content.res.ColorStateList.valueOf(GOLD));
        walk.addView(stepProgress, new LinearLayout.LayoutParams(Math.min(dp(280),
            getResources().getDisplayMetrics().widthPixels - dp(48)), dp(12)));
        finishWake = button(walk, "", Color.rgb(35, 78, 86), 24);
        finishWake.setOnClickListener(view -> {
            FajrCallService.closeWakeScreen(sessionId);
            finish();
        });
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
        FajrWakeSession.Phase phase = session.phase();
        boolean ringing = phase == FajrWakeSession.Phase.RINGING;
        boolean checking = phase == FajrWakeSession.Phase.QUIZ;
        boolean reading = phase == FajrWakeSession.Phase.RECITATION;
        boolean complete = phase == FajrWakeSession.Phase.COMPLETE;
        if (ringing || checking || reading) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        status.setText(switch (phase) {
            case RINGING -> R.string.fajr_incoming_call;
            case QUIZ -> R.string.fajr_wake_quiz;
            case RECITATION -> R.string.fajr_recitation_title;
            case WALK -> R.string.fajr_walk_title;
            case COMPLETE -> R.string.fajr_walk_complete;
        });
        identity.setVisibility(ringing ? View.VISIBLE : View.GONE);
        answer.setVisibility(ringing ? View.VISIBLE : View.GONE);
        decline.setVisibility(ringing ? View.VISIBLE : View.GONE);
        quiz.setVisibility(checking ? View.VISIBLE : View.GONE);
        recitation.setVisibility(reading ? View.VISIBLE : View.GONE);
        walk.setVisibility(phase == FajrWakeSession.Phase.WALK || complete ? View.VISIBLE : View.GONE);
        if (checking) {
            quizPrompt.setText(getString(R.string.fajr_quiz_question, session.first(), session.second()));
            quizFeedback.setText(session.incorrect() ? R.string.fajr_quiz_retry : R.string.fajr_quiz_help);
        }
        if (reading) updateRecitation(session);
        if (phase == FajrWakeSession.Phase.WALK || complete) updateWalk(session, complete);
    }

    private void updateRecitation(FajrWakeSession session) {
        int index = session.surahIndex();
        if (index != displayedSurah) {
            displayedSurah = index;
            surahName.setText(surahNames[index]);
            surahText.setText(surahTexts[index]);
        }
        recitationCount.setText(getString(R.string.fajr_recitation_progress,
            index + 1, FajrWakeSession.SURAH_COUNT, session.repetitions(), FajrWakeSession.RECITATIONS_PER_SURAH));
        countRecitation.setEnabled(session.repetitions() < FajrWakeSession.RECITATIONS_PER_SURAH);
        int expected = session.recitations();
        countRecitation.setOnClickListener(view -> FajrCallService.countRecitation(sessionId, expected));
    }

    private void updateWalk(FajrWakeSession session, boolean complete) {
        FajrStepCounter.Availability availability = FajrCallService.stepAvailability(sessionId);
        boolean ready = availability == FajrStepCounter.Availability.READY;
        walkHelp.setText(complete ? R.string.fajr_step_goal_reached : switch (availability) {
            case READY -> R.string.fajr_walk_help;
            case NO_SENSOR -> R.string.fajr_no_step_sensor;
            case PERMISSION_REQUIRED -> R.string.fajr_motion_needed;
            case UNAVAILABLE -> R.string.fajr_step_unavailable;
        });
        stepProgress.setVisibility(ready ? View.VISIBLE : View.GONE);
        stepCount.setVisibility(ready ? View.VISIBLE : View.GONE);
        if (session.steps() != displayedSteps) {
            displayedSteps = session.steps();
            stepCount.setText(getString(R.string.fajr_step_progress, displayedSteps, FajrStepCounter.GOAL));
            stepProgress.setProgress(displayedSteps);
            updateSky(displayedSteps);
        }
        finishWake.setVisibility(complete || !ready ? View.VISIBLE : View.GONE);
        finishWake.setText(complete ? R.string.fajr_walk_done : R.string.fajr_end_without_steps);
    }

    private void updateSky(int steps) {
        float progress = (float) steps / FajrStepCounter.GOAL;
        sky.setColors(new int[] {
            ColorUtils.blendARGB(Color.rgb(30, 44, 64), Color.rgb(65, 83, 109), progress),
            ColorUtils.blendARGB(SURFACE, Color.rgb(48, 42, 65), progress),
            ColorUtils.blendARGB(Color.rgb(10, 14, 22), Color.rgb(118, 67, 57), progress)
        });
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
