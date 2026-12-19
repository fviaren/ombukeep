export type TestItem = { alt: string; caption: string | null } & (
  | { photo: string }
  // The name its files in demo/test-videos start with
  | { video: string }
);

type TestVideoAlbum = {
  title: string;
  description: string;
  visitorPassword: string;
  pages: readonly { title: string; description: string; items: readonly TestItem[] }[];
};

// An album for trying out videos on previews and in development, never on the
// live site (see demo/test-videos/README.md)
export const testVideoAlbum: TestVideoAlbum = {
  title: "Test videos",
  description: "Only on previews and in development: photos and videos side by side.",
  visitorPassword: "up up and away",
  pages: [
    {
      title: "Balloon ride",
      description: "Two photos and two videos, one of them tall.",
      items: [
        { photo: "box-inspector-1.jpg", alt: "Fluffy sits in a cardboard box", caption: null },
        {
          video: "wide",
          alt: "A drawn hot-air balloon drifts over brown and green hills",
          caption: "Up, up and away",
        },
        { video: "tall", alt: "A drawn hot-air balloon drifts past a yellow sun", caption: null },
        { photo: "box-inspector-3.jpg", alt: "Fluffy looks over his shoulder", caption: null },
      ],
    },
    {
      title: "Only a video",
      description: "A page with no photos still has a cover.",
      items: [{ video: "tall", alt: "", caption: null }],
    },
  ],
};
