"use client";

import type { SyntheticEvent } from "react";
import { useRef, useState } from "react";
import { PlayCircle } from "@/components/PlayCircle/PlayCircle";
import { useFreshLinks } from "@/hooks/useFreshLinks";
import styles from "./SignedVideo.module.css";

// Every link works for at least an hour after the server gives it (ADR 0005)
const linkLifetimeMs = 60 * 60 * 1000;

type SignedVideoProps = Readonly<{
  src: string;
  poster: string;
  width: number;
  height: number;
  label: string;
  // Where to start, in seconds, and where it is now, for a screen that lets
  // people come back to a video
  startTime?: () => number;
  onTimeChange?: (seconds: number) => void;
  className?: string;
}>;

// The browser's own player for a video behind a signed link (ADR 0021). The
// player asks for pieces of the file as it goes, so a link can expire during
// a long pause. It then gets a fresh one and continues from the same moment.
export const SignedVideo = ({
  src,
  poster,
  width,
  height,
  label,
  startTime,
  onTimeChange,
  className,
}: SignedVideoProps) => {
  const requestFreshLinks = useFreshLinks();
  // The link in use. It only changes when needed: a new one restarts the
  // player, and other parts of the screen can refresh the links at any time.
  const [current, setCurrent] = useState(src);
  const [isRenewing, setIsRenewing] = useState(false);
  const [isPaused, setIsPaused] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const givenAtRef = useRef<number | null>(null);
  // Where the player is, to go back to once a new link has loaded
  const playbackRef = useRef<{ time: number | null; isPlaying: boolean }>({
    time: null,
    isPlaying: false,
  });

  if (isRenewing && src !== current) {
    setCurrent(src);
    setIsRenewing(false);
  }

  const renew = () => {
    setIsRenewing(true);
    if (src === current) requestFreshLinks();
  };

  const handlePlay = () => {
    setIsPaused(false);
    playbackRef.current.isPlaying = true;
    const isOld = givenAtRef.current !== null && Date.now() - givenAtRef.current > linkLifetimeMs;
    if (isOld) renew();
  };

  const handleTimeUpdate = ({ currentTarget: video }: SyntheticEvent<HTMLVideoElement>) => {
    // Changing the link resets the player to 0 before the new one has loaded
    if (video.readyState === HTMLMediaElement.HAVE_NOTHING) return;
    // A video watched to its end starts over next time
    const time = video.ended ? 0 : video.currentTime;
    playbackRef.current.time = time;
    onTimeChange?.(time);
  };

  const handleLoadedMetadata = ({ currentTarget: video }: SyntheticEvent<HTMLVideoElement>) => {
    const { isPlaying } = playbackRef.current;
    const time = playbackRef.current.time ?? startTime?.() ?? 0;
    if (time > 0) video.currentTime = time;
    // A browser may refuse to play without a new tap; its controls still work
    if (isPlaying && video.paused) video.play().catch(() => undefined);
  };

  return (
    <span className={styles.player}>
      <video
        ref={videoRef}
        className={className}
        src={current}
        poster={poster}
        width={width}
        height={height}
        aria-label={label}
        controls
        playsInline
        preload="metadata"
        onLoadStart={() => {
          givenAtRef.current = Date.now();
        }}
        onLoadedMetadata={handleLoadedMetadata}
        onPlay={handlePlay}
        onPause={() => {
          playbackRef.current.isPlaying = false;
          setIsPaused(true);
        }}
        onTimeUpdate={handleTimeUpdate}
        onError={renew}
      />
      {/* The player's own controls do the same for keyboards and screen
          readers, so this one is only for the mouse */}
      {isPaused && (
        <button
          className={styles.play}
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          // Keeps the focus where it was, as this button is about to go away
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => videoRef.current?.play().catch(() => undefined)}
        >
          <PlayCircle />
        </button>
      )}
    </span>
  );
};
