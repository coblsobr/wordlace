package com.wordlace.app;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Very light haptics. The stock haptics plugin only offers fixed strengths, and
 * even its "light" one is a firm 50ms buzz; this plays short pulses at a strength
 * the app chooses.
 *
 * play({ pulses: [ms, ms, ...], gap: ms, strength: 1-255 })
 */
@CapacitorPlugin(name = "Buzz")
public class BuzzPlugin extends Plugin {

    private Vibrator vibrator;

    @Override
    public void load() {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            vibrator = vm != null ? vm.getDefaultVibrator() : null;
        } else {
            vibrator = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
        }
    }

    @PluginMethod
    public void play(PluginCall call) {
        if (vibrator == null || !vibrator.hasVibrator()) {
            call.resolve();
            return;
        }
        JSArray pulses = call.getArray("pulses");
        int gap = Math.max(0, call.getInt("gap", 60));
        int strength = Math.max(1, Math.min(255, call.getInt("strength", 60)));
        int n = pulses == null ? 0 : pulses.length();
        if (n == 0) {
            call.resolve();
            return;
        }

        // waveform: [wait, on, off, on, off, ...]
        long[] timings = new long[n * 2];
        int[] amps = new int[n * 2];
        for (int i = 0; i < n; i++) {
            timings[i * 2] = i == 0 ? 0 : gap;
            timings[i * 2 + 1] = Math.max(1, Math.min(200, pulses.optInt(i, 10)));
            amps[i * 2] = 0;
            amps[i * 2 + 1] = strength;
        }

        try {
            if (Build.VERSION.SDK_INT >= 26) {
                if (!vibrator.hasAmplitudeControl()) {
                    // on/off motors can't go softer, so keep them short instead
                    for (int i = 1; i < timings.length; i += 2) timings[i] = Math.min(timings[i], 12);
                    vibrator.vibrate(VibrationEffect.createWaveform(timings, -1));
                } else {
                    vibrator.vibrate(VibrationEffect.createWaveform(timings, amps, -1));
                }
            } else {
                for (int i = 1; i < timings.length; i += 2) timings[i] = Math.min(timings[i], 12);
                vibrator.vibrate(timings, -1);
            }
        } catch (Exception ignored) {
            // no buzz this time
        }
        call.resolve();
    }
}
