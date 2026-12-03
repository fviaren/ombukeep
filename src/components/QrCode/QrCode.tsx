import { encode } from "uqr";
import styles from "./QrCode.module.css";

// The empty margin scanners need around a code, in modules
const quietZone = 4;

type QrCodeProps = Readonly<{ value: string; label: string }>;

// Drawn on the server as one SVG path, so it needs no browser JavaScript and
// stays sharp at any print size. Error correction "Q" still scans with a
// quarter of the code scratched or smudged, which suits stickers in a book.
export const QrCode = ({ value, label }: QrCodeProps) => {
  const { data, size } = encode(value, { ecc: "Q", border: 0 });

  // Each run of dark modules in a row becomes one rectangle
  let path = "";
  data.forEach((row, y) => {
    let x = 0;
    while (x < size) {
      if (!row[x]) {
        x++;
        continue;
      }
      const start = x;
      while (row[x]) x++;
      path += `M${start} ${y}h${x - start}v1h${start - x}z`;
    }
  });

  const full = size + quietZone * 2;
  return (
    <svg
      className={styles.qrCode}
      viewBox={`${-quietZone} ${-quietZone} ${full} ${full}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect className={styles.paper} x={-quietZone} y={-quietZone} width={full} height={full} />
      <path className={styles.ink} d={path} />
    </svg>
  );
};
