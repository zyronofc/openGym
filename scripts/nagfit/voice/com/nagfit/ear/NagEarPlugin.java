package com.nagfit.ear;

import android.Manifest;
import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.k2fsa.sherpa.onnx.GeneratedAudio;
import com.k2fsa.sherpa.onnx.OfflineModelConfig;
import com.k2fsa.sherpa.onnx.OfflineRecognizer;
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig;
import com.k2fsa.sherpa.onnx.OfflineStream;
import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig;
import com.k2fsa.sherpa.onnx.SileroVadModelConfig;
import com.k2fsa.sherpa.onnx.Vad;
import com.k2fsa.sherpa.onnx.VadModelConfig;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * NagFit's trainer, the part that listens and speaks: Whisper (base.en) behind a voice detector,
 * and a Piper voice, both run on the phone by sherpa-onnx. No audio is stored and none leaves the
 * phone. The mic is only open between listen() and the end of it, never while the trainer itself
 * is talking, and closes when the app leaves the screen. Music ducks while it speaks.
 *
 * Written without lambdas: the dex compiler in the Ubuntu archive is the old one.
 */
@CapacitorPlugin(name = "NagEar", permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mic") })
public class NagEarPlugin extends Plugin {
    private static final int RATE = 16000;
    private static final int WINDOW = 512;
    private static final int PAD = RATE * 2 / 5;
    private static final String DATA = "nag-voice-1";

    private final ExecutorService loader = Executors.newSingleThreadExecutor();
    private final ExecutorService voice = Executors.newSingleThreadExecutor();
    private final Object lock = new Object();
    private OfflineRecognizer ear;
    private Vad vad;
    private OfflineTts tts;
    private Thread mic;
    private volatile int micRun;      // a number per listen(), so an old thread knows it is over
    private volatile int sayRun;      // the same for hush()
    private volatile long quietAt;    // the trainer is audible until then

    /** Loads the models (a few seconds, once). Resolves { ear, voice }. */
    @PluginMethod
    public void prepare(final PluginCall call) {
        loader.execute(new Runnable() {
            @Override public void run() {
                try {
                    load();
                    JSObject out = new JSObject();
                    out.put("ear", ear != null);
                    out.put("voice", tts != null);
                    call.resolve(out);
                } catch (Throwable e) {   // UnsatisfiedLinkError on a phone the engine was not built for
                    call.reject("voice engine: " + e);
                }
            }
        });
    }

    private void load() throws IOException {
        synchronized (lock) {
            if (ear != null && tts != null) return;
            AssetManager am = getContext().getAssets();
            int threads = Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() - 2));
            if (tts == null) {
                File data = unpack(am);
                OfflineTtsVitsModelConfig v = new OfflineTtsVitsModelConfig();
                v.setModel("nag/voice.onnx");
                v.setTokens("nag/voice-tokens.txt");
                v.setDataDir(data.getAbsolutePath());
                OfflineTtsModelConfig m = new OfflineTtsModelConfig();
                m.setVits(v);
                m.setNumThreads(threads);
                OfflineTtsConfig c = new OfflineTtsConfig();
                c.setModel(m);
                tts = new OfflineTts(am, c);
            }
            if (ear == null) {
                SileroVadModelConfig s = new SileroVadModelConfig();
                s.setModel("nag/vad.onnx");
                s.setThreshold(0.55f);
                s.setMinSilenceDuration(0.6f);
                s.setMinSpeechDuration(0.3f);
                s.setMaxSpeechDuration(9f);
                s.setWindowSize(WINDOW);
                VadModelConfig vc = new VadModelConfig();
                vc.setSileroVadModelConfig(s);
                vc.setSampleRate(RATE);
                vc.setNumThreads(1);
                vad = new Vad(am, vc);
                OfflineWhisperModelConfig w = new OfflineWhisperModelConfig();
                w.setEncoder("nag/ear-encoder.onnx");
                w.setDecoder("nag/ear-decoder.onnx");
                w.setLanguage("en");
                w.setTask("transcribe");
                OfflineModelConfig m = new OfflineModelConfig();
                m.setWhisper(w);
                m.setTokens("nag/ear-tokens.txt");
                m.setModelType("whisper");
                m.setNumThreads(threads);
                OfflineRecognizerConfig c = new OfflineRecognizerConfig();
                c.setModelConfig(m);
                ear = new OfflineRecognizer(am, c);
            }
        }
    }

    // The pronunciation data has to be real files. Written once, marked when complete.
    private File unpack(AssetManager am) throws IOException {
        File dir = new File(getContext().getFilesDir(), DATA);
        File ok = new File(dir, ".complete");
        File root = new File(dir, "espeak-ng-data");
        if (ok.exists()) return root;
        copy(am, "nag/espeak-ng-data", root);
        if (!ok.createNewFile() && !ok.exists()) throw new IOException("no room for the voice");
        return root;
    }

    private static void copy(AssetManager am, String from, File to) throws IOException {
        String[] kids = am.list(from);
        if (kids != null && kids.length > 0) {
            if (!to.isDirectory() && !to.mkdirs()) throw new IOException("mkdir " + to);
            for (String k : kids) copy(am, from + "/" + k, new File(to, k));
            return;
        }
        InputStream in = am.open(from);
        try {
            OutputStream out = new FileOutputStream(to);
            try {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            } finally { out.close(); }
        } finally { in.close(); }
    }

    /* ---------------------------------------------------------------------------- speaking -- */

    /** Says { text, speed } and resolves { done } when it has been said, done false when hushed. */
    @PluginMethod
    public void say(final PluginCall call) {
        final String text = call.getString("text", "");
        final float speed = call.getFloat("speed", 1f);
        final int run = ++sayRun;     // a new line replaces the one being said
        voice.execute(new Runnable() {
            @Override public void run() {
                boolean done = false;
                try {
                    if (tts == null) { call.reject("not ready"); return; }
                    if (run == sayRun && text.length() > 0) {
                        GeneratedAudio a = tts.generate(text, 0, Math.max(0.6f, Math.min(1.6f, speed)));
                        if (run == sayRun) done = play(a.getSamples(), a.getSampleRate(), run);
                    }
                    JSObject out = new JSObject();
                    out.put("done", done);
                    call.resolve(out);
                } catch (Throwable e) { call.reject("voice: " + e); }
            }
        });
    }

    @PluginMethod
    public void hush(PluginCall call) { sayRun++; call.resolve(); }

    @SuppressWarnings("deprecation")
    private boolean play(float[] f, int rate, int run) throws InterruptedException {
        if (f == null || f.length == 0) return false;
        short[] s = new short[f.length];
        for (int i = 0; i < f.length; i++) s[i] = (short) (Math.max(-1f, Math.min(1f, f[i])) * 32767);
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        AudioTrack t = new AudioTrack(
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(),
            new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build(),
            Math.max(AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT), rate / 2 * 2),
            AudioTrack.MODE_STREAM, AudioManager.AUDIO_SESSION_ID_GENERATE);
        am.requestAudioFocus(FOCUS, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
        try {
            quietAt = Long.MAX_VALUE;
            t.play();
            int at = 0;
            while (at < s.length && run == sayRun) {
                int n = t.write(s, at, Math.min(rate / 10, s.length - at));
                if (n <= 0) break;
                at += n;
            }
            boolean all = at >= s.length;
            if (all) {
                t.stop();             // plays out what is buffered
                long until = System.currentTimeMillis() + 2000;
                while (run == sayRun && t.getPlaybackHeadPosition() < s.length && System.currentTimeMillis() < until) Thread.sleep(20);
            } else { t.pause(); t.flush(); }
            return all && run == sayRun;
        } finally {
            quietAt = System.currentTimeMillis() + 250;
            am.abandonAudioFocus(FOCUS);
            t.release();
        }
    }
    private static final AudioManager.OnAudioFocusChangeListener FOCUS = new AudioManager.OnAudioFocusChangeListener() {
        @Override public void onAudioFocusChange(int change) { }
    };

    /* --------------------------------------------------------------------------- listening -- */

    /**
     * Opens the mic. Emits 'heard' { text } per sentence and 'ear' { state: listening | speech |
     * thinking | off }. Ends after one sentence or `maxMs` without one; with `keep` it goes on
     * until stop().
     */
    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) { call.reject("mic", "denied"); return; }
        if (ear == null || vad == null) { call.reject("not ready"); return; }
        final int maxMs = call.getInt("maxMs", 8000);
        final boolean keep = call.getBoolean("keep", false);
        final int run = ++micRun;
        final Thread before = mic;
        Thread th = new Thread(new Runnable() {
            @Override public void run() {
                try { if (before != null) before.join(4000); } catch (InterruptedException e) { return; }
                try { hear(run, maxMs, keep); } catch (Throwable e) { state("off", String.valueOf(e)); }
            }
        }, "nag-ear");
        mic = th;
        th.start();
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) { micRun++; call.resolve(); }

    private void hear(int run, int maxMs, boolean keep) {
        if (run != micRun) return;
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE * 2 * 4));
        if (rec.getState() != AudioRecord.STATE_INITIALIZED) { rec.release(); state("off", "mic busy"); return; }
        String why = "";
        try {
            vad.reset();
            vad.clear();
            rec.startRecording();
            state("listening", "");
            short[] buf = new short[WINDOW];
            float[] x = new float[WINDOW];
            long deadline = 0;
            boolean talking = false, muted = false;
            while (run == micRun) {
                int n = 0;
                while (n < WINDOW && run == micRun) {
                    int r = rec.read(buf, n, WINDOW - n);
                    if (r <= 0) { why = "mic " + r; break; }
                    n += r;
                }
                if (n < WINDOW) break;
                long now = System.currentTimeMillis();
                if (now < quietAt) { muted = true; deadline = 0; continue; }     // its own voice is not an answer
                if (muted) { muted = false; vad.reset(); vad.clear(); }
                if (deadline == 0) deadline = now + maxMs;
                for (int i = 0; i < WINDOW; i++) x[i] = buf[i] / 32768f;
                vad.acceptWaveform(x);
                boolean sp = vad.isSpeechDetected();
                if (sp != talking) { talking = sp; if (sp) state("speech", ""); }
                boolean got = false;
                while (!vad.empty() && run == micRun) {
                    float[] seg = vad.front().getSamples();
                    vad.pop();
                    state("thinking", "");
                    String text = write(seg);
                    if (run != micRun) break;
                    if (text.length() > 0) {
                        JSObject o = new JSObject();
                        o.put("text", text);
                        notifyListeners("heard", o);
                        got = true;
                    }
                    if (keep) state("listening", "");
                }
                if (!keep && got) break;
                if (!keep && !talking && now > deadline) break;
            }
        } finally {
            try { rec.stop(); } catch (IllegalStateException e) { /* never started */ }
            rec.release();
            if (run == micRun) state("off", why);
        }
    }

    // A little silence on both sides: Whisper loses the first word of a phrase that starts at once.
    private String write(float[] said) {
        float[] samples = new float[said.length + PAD * 2];
        System.arraycopy(said, 0, samples, PAD, said.length);
        OfflineStream st = ear.createStream();
        try {
            st.acceptWaveform(samples, RATE);
            ear.decode(st);
            return ear.getResult(st).getText().trim();
        } finally { st.release(); }
    }

    private void state(String s, String why) {
        JSObject o = new JSObject();
        o.put("state", s);
        if (why.length() > 0) o.put("why", why);
        notifyListeners("ear", o);
    }

    // Off the screen: the mic is closed and the trainer stops talking.
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        micRun++;
        sayRun++;
        state("off", "");
    }

    @Override
    protected void handleOnDestroy() {
        micRun++;
        sayRun++;
        super.handleOnDestroy();
    }
}
