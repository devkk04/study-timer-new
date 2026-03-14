import Head from "next/head";
import { useEffect, useMemo, useRef, useState } from "react";

const PRESETS = [
  { name: "Deep Focus", focus: 50, shortBreak: 10, longBreak: 20, rounds: 4 },
  { name: "Classic Pomodoro", focus: 25, shortBreak: 5, longBreak: 15, rounds: 4 },
  { name: "Exam Sprint", focus: 90, shortBreak: 15, longBreak: 30, rounds: 2 },
];

const STORAGE_KEY = "study-timer-pro-v1";

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const secs = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function clampMinutes(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(180, Math.max(1, Math.round(num)));
}

function ProgressRing({ value }) {
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - value * circumference;

  return (
    <svg className="ring" viewBox="0 0 240 240" aria-hidden="true">
      <defs>
        <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--accent)" />
          <stop offset="100%" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      <circle className="ring-track" cx="120" cy="120" r={radius} />
      <circle
        className="ring-progress"
        cx="120"
        cy="120"
        r={radius}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [theme, setTheme] = useState("dark");
  const [mode, setMode] = useState("focus");
  const [presetName, setPresetName] = useState(PRESETS[1].name);
  const [settings, setSettings] = useState({
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
    rounds: 4,
    autoStartBreaks: true,
    autoStartFocus: false,
    sound: true,
  });
  const [secondsLeft, setSecondsLeft] = useState(settings.focus * 60);
  const [initialSeconds, setInitialSeconds] = useState(settings.focus * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [round, setRound] = useState(1);
  const [completedFocusSessions, setCompletedFocusSessions] = useState(0);
  const [tasks, setTasks] = useState([
    { id: 1, text: "Revise key notes", done: false },
    { id: 2, text: "Complete practice questions", done: false },
  ]);
  const [taskInput, setTaskInput] = useState("");
  const [quoteIndex, setQuoteIndex] = useState(0);

  const tickRef = useRef(null);

  const quotes = [
    "Tiny progress still counts. Keep going.",
    "Focus on one block. The rest can wait.",
    "Discipline beats mood on hard days.",
    "Study now so future you can breathe easier.",
  ];

  const totalTaskCount = tasks.length || 1;
  const completedTaskCount = tasks.filter((task) => task.done).length;
  const taskProgress = completedTaskCount / totalTaskCount;

  useEffect(() => {
    setMounted(true);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.theme) setTheme(parsed.theme);
        if (parsed.mode) setMode(parsed.mode);
        if (parsed.settings) setSettings(parsed.settings);
        if (typeof parsed.secondsLeft === "number") setSecondsLeft(parsed.secondsLeft);
        if (typeof parsed.initialSeconds === "number") setInitialSeconds(parsed.initialSeconds);
        if (typeof parsed.isRunning === "boolean") setIsRunning(false);
        if (typeof parsed.round === "number") setRound(parsed.round);
        if (typeof parsed.completedFocusSessions === "number") {
          setCompletedFocusSessions(parsed.completedFocusSessions);
        }
        if (Array.isArray(parsed.tasks)) setTasks(parsed.tasks);
        if (parsed.presetName) setPresetName(parsed.presetName);
      }
    } catch (error) {
      console.error("Failed to load local data", error);
    }
  }, []);

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.setAttribute("data-theme", theme);
    const payload = {
      theme,
      mode,
      settings,
      secondsLeft,
      initialSeconds,
      round,
      completedFocusSessions,
      tasks,
      presetName,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [mounted, theme, mode, settings, secondsLeft, initialSeconds, round, completedFocusSessions, tasks, presetName]);

  useEffect(() => {
    document.title = `${formatTime(secondsLeft)} • ${mode === "focus" ? "Focus" : mode === "shortBreak" ? "Short Break" : "Long Break"}`;
  }, [secondsLeft, mode]);

  useEffect(() => {
    if (!isRunning) return undefined;

    tickRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(tickRef.current);
          handlePhaseEnd();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(tickRef.current);
  }, [isRunning, mode, round, settings]);

  useEffect(() => {
    const timer = setInterval(() => {
      setQuoteIndex((prev) => (prev + 1) % quotes.length);
    }, 9000);
    return () => clearInterval(timer);
  }, []);

  const progress = useMemo(() => {
    if (!initialSeconds) return 0;
    return 1 - secondsLeft / initialSeconds;
  }, [secondsLeft, initialSeconds]);

  function beep(times = 1) {
    if (!settings.sound || typeof window === "undefined") return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioContext();
      for (let i = 0; i < times; i += 1) {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = 660 + i * 90;
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        const start = ctx.currentTime + i * 0.18;
        gainNode.gain.setValueAtTime(0.001, start);
        gainNode.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
        gainNode.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
        oscillator.start(start);
        oscillator.stop(start + 0.18);
      }
    } catch (error) {
      console.error("Audio failed", error);
    }
  }

  function switchMode(nextMode) {
    const nextSeconds =
      nextMode === "focus"
        ? settings.focus * 60
        : nextMode === "shortBreak"
        ? settings.shortBreak * 60
        : settings.longBreak * 60;

    setMode(nextMode);
    setSecondsLeft(nextSeconds);
    setInitialSeconds(nextSeconds);
  }

  function handlePhaseEnd() {
    beep(mode === "focus" ? 2 : 1);

    if (mode === "focus") {
      const nextCompleted = completedFocusSessions + 1;
      setCompletedFocusSessions(nextCompleted);

      const longBreakNow = nextCompleted % settings.rounds === 0;
      const nextMode = longBreakNow ? "longBreak" : "shortBreak";
      switchMode(nextMode);

      if (longBreakNow) {
        setRound(1);
        setIsRunning(settings.autoStartBreaks);
      } else {
        setRound((prev) => prev + 1);
        setIsRunning(settings.autoStartBreaks);
      }
      return;
    }

    switchMode("focus");
    setIsRunning(settings.autoStartFocus);
  }

  function handlePreset(name) {
    const preset = PRESETS.find((item) => item.name === name);
    if (!preset) return;
    const nextSettings = {
      ...settings,
      focus: preset.focus,
      shortBreak: preset.shortBreak,
      longBreak: preset.longBreak,
      rounds: preset.rounds,
    };
    setPresetName(name);
    setSettings(nextSettings);
    setMode("focus");
    setRound(1);
    setIsRunning(false);
    setSecondsLeft(preset.focus * 60);
    setInitialSeconds(preset.focus * 60);
  }

  function updateSetting(key, value) {
    const nextSettings = { ...settings, [key]: value };
    setSettings(nextSettings);

    if (mode === "focus" && key === "focus") {
      setSecondsLeft(value * 60);
      setInitialSeconds(value * 60);
      setIsRunning(false);
    }
    if (mode === "shortBreak" && key === "shortBreak") {
      setSecondsLeft(value * 60);
      setInitialSeconds(value * 60);
      setIsRunning(false);
    }
    if (mode === "longBreak" && key === "longBreak") {
      setSecondsLeft(value * 60);
      setInitialSeconds(value * 60);
      setIsRunning(false);
    }
  }

  function addTask(event) {
    event.preventDefault();
    const cleaned = taskInput.trim();
    if (!cleaned) return;
    setTasks((prev) => [
      ...prev,
      { id: Date.now(), text: cleaned, done: false },
    ]);
    setTaskInput("");
  }

  function toggleTask(id) {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id ? { ...task, done: !task.done } : task
      )
    );
  }

  function removeTask(id) {
    setTasks((prev) => prev.filter((task) => task.id !== id));
  }

  function resetCurrent() {
    setIsRunning(false);
    switchMode(mode);
  }

  async function toggleFullscreen() {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
      } catch (error) {
        console.error(error);
      }
    } else {
      document.exitFullscreen();
    }
  }

  return (
    <>
      <Head>
        <title>Study Timer Pro</title>
        <meta
          name="description"
          content="A polished Vercel-ready study timer with Pomodoro modes, task tracking, local storage, sound alerts, and a clean dashboard."
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <main className="page-shell">
        <div className="ambient ambient-a" />
        <div className="ambient ambient-b" />

        <section className="hero-card">
          <div className="hero-top">
            <div>
              <p className="eyebrow">Study Timer Pro</p>
              <h1>Focus deeper. Study cleaner. Keep your momentum.</h1>
              <p className="hero-copy">
                A premium-style timer built for long study sessions, exam prep,
                revision blocks, and daily discipline.
              </p>
            </div>

            <div className="header-actions">
              <button className="ghost-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                {theme === "dark" ? "Light mode" : "Dark mode"}
              </button>
              <button className="ghost-btn" onClick={toggleFullscreen}>
                Focus screen
              </button>
            </div>
          </div>

          <div className="dashboard-grid">
            <div className="timer-panel glass">
              <div className="mode-pills">
                <button className={mode === "focus" ? "pill active" : "pill"} onClick={() => { setIsRunning(false); switchMode("focus"); }}>
                  Focus
                </button>
                <button className={mode === "shortBreak" ? "pill active" : "pill"} onClick={() => { setIsRunning(false); switchMode("shortBreak"); }}>
                  Short break
                </button>
                <button className={mode === "longBreak" ? "pill active" : "pill"} onClick={() => { setIsRunning(false); switchMode("longBreak"); }}>
                  Long break
                </button>
              </div>

              <div className="timer-ring-wrap">
                <ProgressRing value={progress} />
                <div className="timer-core">
                  <span className="timer-label">
                    {mode === "focus" ? "Deep Focus" : mode === "shortBreak" ? "Quick Reset" : "Long Recovery"}
                  </span>
                  <div className="timer-text">{formatTime(secondsLeft)}</div>
                  <div className="timer-subline">
                    Round {round} / {settings.rounds}
                  </div>
                </div>
              </div>

              <div className="controls-row">
                <button className="primary-btn" onClick={() => setIsRunning((prev) => !prev)}>
                  {isRunning ? "Pause" : "Start"}
                </button>
                <button className="secondary-btn" onClick={resetCurrent}>
                  Reset
                </button>
              </div>

              <div className="quote-box">
                <span className="quote-tag">Mindset</span>
                <p>{quotes[quoteIndex]}</p>
              </div>
            </div>

            <div className="side-stack">
              <div className="glass info-card">
                <div className="card-head">
                  <h2>Quick presets</h2>
                  <span>1-click setup</span>
                </div>
                <div className="preset-grid">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      className={preset.name === presetName ? "preset-btn active" : "preset-btn"}
                      onClick={() => handlePreset(preset.name)}
                    >
                      <strong>{preset.name}</strong>
                      <small>
                        {preset.focus}/{preset.shortBreak}/{preset.longBreak} mins
                      </small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="glass info-card">
                <div className="card-head">
                  <h2>Session settings</h2>
                  <span>Fully editable</span>
                </div>

                <div className="settings-grid">
                  <label>
                    Focus
                    <input
                      type="number"
                      min="1"
                      max="180"
                      value={settings.focus}
                      onChange={(e) => updateSetting("focus", clampMinutes(e.target.value, settings.focus))}
                    />
                  </label>

                  <label>
                    Short break
                    <input
                      type="number"
                      min="1"
                      max="180"
                      value={settings.shortBreak}
                      onChange={(e) => updateSetting("shortBreak", clampMinutes(e.target.value, settings.shortBreak))}
                    />
                  </label>

                  <label>
                    Long break
                    <input
                      type="number"
                      min="1"
                      max="180"
                      value={settings.longBreak}
                      onChange={(e) => updateSetting("longBreak", clampMinutes(e.target.value, settings.longBreak))}
                    />
                  </label>

                  <label>
                    Rounds
                    <input
                      type="number"
                      min="1"
                      max="12"
                      value={settings.rounds}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          rounds: Math.min(12, Math.max(1, Math.round(Number(e.target.value) || prev.rounds))),
                        }))
                      }
                    />
                  </label>
                </div>

                <div className="toggle-list">
                  <label className="toggle">
                    <input
                      type="checkbox"
                      checked={settings.autoStartBreaks}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, autoStartBreaks: e.target.checked }))
                      }
                    />
                    Auto-start breaks
                  </label>

                  <label className="toggle">
                    <input
                      type="checkbox"
                      checked={settings.autoStartFocus}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, autoStartFocus: e.target.checked }))
                      }
                    />
                    Auto-start focus
                  </label>

                  <label className="toggle">
                    <input
                      type="checkbox"
                      checked={settings.sound}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, sound: e.target.checked }))
                      }
                    />
                    Sound alerts
                  </label>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="bottom-grid">
          <div className="glass tasks-card">
            <div className="card-head">
              <h2>Study tasks</h2>
              <span>{completedTaskCount}/{tasks.length} done</span>
            </div>

            <div className="task-progress">
              <div className="task-progress-bar" style={{ width: `${taskProgress * 100}%` }} />
            </div>

            <form className="task-form" onSubmit={addTask}>
              <input
                type="text"
                placeholder="Add a study task..."
                value={taskInput}
                onChange={(e) => setTaskInput(e.target.value)}
              />
              <button type="submit" className="secondary-btn">
                Add
              </button>
            </form>

            <div className="task-list">
              {tasks.map((task) => (
                <div className="task-item" key={task.id}>
                  <label className={task.done ? "task-text done" : "task-text"}>
                    <input
                      type="checkbox"
                      checked={task.done}
                      onChange={() => toggleTask(task.id)}
                    />
                    <span>{task.text}</span>
                  </label>
                  <button className="icon-btn" onClick={() => removeTask(task.id)} aria-label="Delete task">
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="glass stats-card">
            <div className="card-head">
              <h2>Progress snapshot</h2>
              <span>Stay consistent</span>
            </div>

            <div className="stats-grid">
              <div className="stat-box">
                <strong>{completedFocusSessions}</strong>
                <span>Completed focus sessions</span>
              </div>
              <div className="stat-box">
                <strong>{Math.round((completedFocusSessions * settings.focus) / 60 * 10) / 10}h</strong>
                <span>Total focus hours</span>
              </div>
              <div className="stat-box">
                <strong>{settings.focus}m</strong>
                <span>Current focus duration</span>
              </div>
              <div className="stat-box">
                <strong>{Math.round(taskProgress * 100)}%</strong>
                <span>Task completion</span>
              </div>
            </div>

            <div className="tips-panel">
              <h3>Best way to use it</h3>
              <p>
                Pick a preset, list 3 to 5 tasks, start one focus block, and
                only work on the next clear target. Keep the cycle simple.
              </p>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
