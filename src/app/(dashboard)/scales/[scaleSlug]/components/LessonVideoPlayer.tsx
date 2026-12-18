"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from "@/components/ui/appIcons";
import { ChapterList } from "./ChapterList";
import { usePosition, type LessonMedia } from "./usePosition";

function formatTime(seconds: number) {
  return Math.floor(seconds / 60) + ":" + Math.floor(seconds % 60).toString().padStart(2, "0");
}

function loopTime(seconds: number) {
  return formatTime(seconds) + "." + Math.floor(seconds * 10) % 10;
}

type InlineVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
};

const SPEEDS = [.5, .75, 1, 1.25, 1.5];
const MIN_LOOP = .5;

export function LessonVideoPlayer({ src, title, position, save, chapters, onLocation }: LessonMedia) {
  const frame = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const initial = useRef(position ?? 0);
  const lastSaved = useRef(position ?? 0);
  const bookmark = usePosition(save);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const [warning, setWarning] = useState("");
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const second = Math.floor(time);
  useEffect(() => {
    onLocation?.(!duration || failed || second >= duration ? null : second);
  }, [second, duration, failed, onLocation]);

  useEffect(() => {
    const video = videoRef.current;
    // The browser can load cached metadata before React attaches its listeners.
    const metadata = () => {
      if (!video) return;
      const length = Number.isFinite(video.duration) ? video.duration : 0;
      setDuration(length);
      if (initial.current > 0 && initial.current < length - .5) {
        video.currentTime = initial.current;
        setTime(initial.current);
      }
    };
    video?.addEventListener("loadedmetadata", metadata);
    if (video?.error) setFailed(true);
    if (video && video.readyState >= 1) metadata();
    const check = () => setFull(document.fullscreenElement === frame.current);
    const startNative = () => setFull(true);
    const endNative = () => setFull(false);
    const visibility = () => { if (document.hidden) video?.pause(); };
    document.addEventListener("fullscreenchange", check);
    document.addEventListener("visibilitychange", visibility);
    video?.addEventListener("webkitbeginfullscreen", startNative);
    video?.addEventListener("webkitendfullscreen", endNative);
    return () => {
      document.removeEventListener("fullscreenchange", check);
      video?.removeEventListener("loadedmetadata", metadata);
      document.removeEventListener("visibilitychange", visibility);
      video?.removeEventListener("webkitbeginfullscreen", startNative);
      video?.removeEventListener("webkitendfullscreen", endNative);
    };
  }, []);

  // Native timeupdate can arrive a quarter of a second late. Watch the
  // media clock only during active loops, including at half speed.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playing || from === null || to === null) return;
    let request = 0;
    const tick = () => {
      if (!video.seeking && video.currentTime >= to) video.currentTime = from;
      request = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(request);
  }, [playing, from, to]);

  function saveTime(seconds: number, now = false) {
    const whole = Math.max(0, Math.floor(seconds));
    if (!Number.isFinite(whole) || whole === lastSaved.current) return;
    if (!now && Math.abs(lastSaved.current - whole) < 15) return;
    lastSaved.current = whole;
    void bookmark.record(whole);
  }

  async function play() {
    try {
      setWarning("");
      await videoRef.current?.play();
    } catch (error) {
      if ((error as Error).name !== "AbortError") setWarning("Couldn’t start playback. Try again.");
    }
  }

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void play();
    else video.pause();
  }

  function resetLoop() {
    setFrom(null);
    setTo(null);
  }

  function seek(requested: number) {
    const video = videoRef.current;
    if (!video || !duration) return;
    const target = Math.max(0, Math.min(requested, duration));
    if (from !== null && to !== null && (target < from || target >= to)) resetLoop();
    video.currentTime = target;
    setTime(target);
  }

  function markLoop() {
    const video = videoRef.current;
    if (!video || !duration) return;
    if (from === null) return setFrom(video.currentTime);
    if (to !== null) return resetLoop();
    if (video.currentTime - from < MIN_LOOP) return;
    setTo(video.currentTime);
    video.currentTime = from;
    setTime(from);
    void play();
  }

  async function toggleFullscreen() {
    const video = videoRef.current as InlineVideo | null;
    if (!video || !frame.current) return;
    try {
      if (video.webkitDisplayingFullscreen) video.webkitExitFullscreen?.();
      else if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled && frame.current.requestFullscreen) await frame.current.requestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
      else setWarning("Fullscreen is unavailable on this device.");
    } catch {
      setWarning("This browser couldn’t switch to fullscreen.");
    }
  }

  const marking = from !== null && to === null;
  return (
    <div className="lesson-film" ref={frame} role="region" aria-label={title}>
      <div className="film-screen">
        <video ref={videoRef} src={src} playsInline preload="metadata" aria-label={title}
          onDurationChange={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
          }}
          onTimeUpdate={(e) => {
            const video = e.currentTarget;
            setTime(video.currentTime);
            if (!video.paused && !video.seeking && !video.ended) saveTime(video.currentTime);
          }}
          onPlay={() => setPlaying(true)}
          onPause={(e) => {
            setPlaying(false);
            if (!e.currentTarget.ended) saveTime(e.currentTarget.currentTime, true);
          }}
          onEnded={(e) => {
            if (from !== null && to !== null) {
              e.currentTarget.currentTime = from;
              void play();
            } else {
              setPlaying(false);
              saveTime(0, true);
            }
          }}
          onError={() => { setFailed(true); setPlaying(false); }}
          onVolumeChange={(e) => { setMuted(e.currentTarget.muted); setVolume(e.currentTarget.volume); }}
          onClick={togglePlay}
        />
        {failed && (
          <div role="status" className="film-error">
            <p>This video is unavailable.</p>
            <button type="button" onClick={() => { setFailed(false); videoRef.current?.load(); }}>Try again</button>
          </div>
        )}
      </div>
      <div className="film-controls">
        <input data-bare aria-label="Seek" type="range" min={0} max={duration} step=".05" value={time} disabled={!duration}
          aria-valuetext={formatTime(time) + " of " + formatTime(duration)} onChange={(e) => seek(Number(e.target.value))}
          onPointerUp={() => saveTime(videoRef.current?.currentTime ?? time, true)}
          onKeyUp={() => saveTime(videoRef.current?.currentTime ?? time, true)} />
        <div className="film-buttons">
          <button type="button" disabled={failed} aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}>{playing ? <Pause /> : <Play />}</button>
          <button type="button" disabled={!duration} aria-label="Back 15 seconds" title="Back 15 seconds" onClick={() => { seek(time - 15); saveTime(Math.max(0, time - 15), true); }}><RotateCcw /></button>
          <button type="button" disabled={!duration} aria-label="Forward 15 seconds" title="Forward 15 seconds" onClick={() => { seek(time + 15); saveTime(Math.min(duration, time + 15), true); }}><RotateCw /></button>
          <span>{formatTime(time)} <span className="film-length">/ {formatTime(duration)}</span></span>
          <button type="button" aria-label={muted || !volume ? "Unmute" : "Mute"} onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            if (video.volume === 0) { video.volume = 1; video.muted = false; }
            else video.muted = !video.muted;
          }}>{muted || !volume ? <VolumeX /> : <Volume2 />}</button>
          <input data-bare type="range" aria-label="Volume" min={0} max={1} step=".05" value={muted ? 0 : volume} onChange={(e) => {
            const video = videoRef.current;
            if (video) { video.volume = Number(e.target.value); video.muted = !video.volume; }
          }} />
          <button type="button" aria-label={full ? "Exit fullscreen" : "Fullscreen"} onClick={toggleFullscreen}>
            {full ? <Minimize /> : <Maximize />}
          </button>
        </div>
        <div className="film-study">
          <select data-bare value={speed} aria-label="Playback speed" onChange={(e) => {
            const rate = Number(e.target.value);
            setSpeed(rate);
            if (videoRef.current) {
              videoRef.current.defaultPlaybackRate = rate;
              videoRef.current.playbackRate = rate;
            }
          }}>
            {SPEEDS.map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
          </select>
          <button type="button" disabled={failed || !duration || (from === null ? duration - time < MIN_LOOP : marking && time - from < MIN_LOOP)} onClick={markLoop}>
            {from === null ? "Loop from here" : to === null ? "Set end" : "Clear loop"}
          </button>
          {marking && <button type="button" onClick={resetLoop}>Cancel</button>}
          {from !== null && (
            <span role="status">{to === null ? `Start at ${loopTime(from)}. Play or seek to the end of the passage.` : `Repeating ${loopTime(from)} to ${loopTime(to)}`}</span>
          )}
        </div>
      </div>
      {!failed && <ChapterList type="VIDEO" chapters={chapters} current={time} limit={duration > 0 ? Math.ceil(duration) - 1 : -1}
        jump={(value) => { resetLoop(); seek(value); saveTime(value, true); }} />}
      {warning && <p role="alert" className="score-warning">{warning}</p>}
      {bookmark.error && <p role="alert" className="score-warning">{bookmark.error} <button type="button" onClick={bookmark.retry}>Retry</button></p>}
    </div>
  );
}
