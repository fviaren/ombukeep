// Help text around adding photos and videos
export const uploadsCopy = {
  hints: {
    photos: "Photos: JPEG, PNG or WebP, up to 25 MB each.",
    videos: "Videos: up to 10 minutes and 500 MB each. A minute takes about 20 MB of your storage.",
    privacy: "Location is removed before upload.",
  },
  // While a video is being added
  keepOpen:
    "Videos are converted on this device, one at a time, which can take as long as the video itself. Keep this page open until they're added.",
  problems: {
    unsupported: "Only JPEG, PNG and WebP photos can be added.",
    "too-large": "This photo is over 25 MB or 60 megapixels.",
    unreadable:
      "This photo couldn't be read. If it's a HEIC photo, save it as JPEG (or share it from your phone's Photos app) and try again.",
    "video-unreadable": "This video couldn't be read. MP4, MOV and WebM files work best.",
    "video-too-large":
      "This video is over 500 MB. A shorter one, or one in a lower quality, will fit.",
    "video-too-long":
      "This video is over 10 minutes. Trim it, or split it in two, and add it again.",
    "cannot-convert":
      "This browser can't convert this video. Try the latest Chrome, Edge or Safari, or another device. On an iPhone, recording in “Most Compatible” (Settings, Camera, Formats) also helps.",
    "cannot-convert-sound":
      "This browser can't convert this video's sound, so it wasn't added. Try the latest Chrome, Edge or Safari, or another device.",
    "page-full": "This page already has 200 photos and videos.",
    "over-quota": "There isn't enough room left in your 1 GB of storage.",
    failed: "This couldn't be uploaded. Check your connection and try again.",
  },
} as const;

export type UploadProblem = keyof typeof uploadsCopy.problems;
