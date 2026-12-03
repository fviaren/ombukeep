// The text printed under a page's QR code. Long enough for a short title,
// short enough to stay readable on the smallest sticker in two lines.
export const stickerLabelMaxLength = 40;

// Pages without their own label use the title, shortened at a word boundary
// when it doesn't fit
export const stickerLabelFor = (page: { title: string; stickerLabel: string | null }) => {
  if (page.stickerLabel) return page.stickerLabel;
  if (page.title.length <= stickerLabelMaxLength) return page.title;
  const cut = page.title.slice(0, stickerLabelMaxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const shortened = lastSpace >= stickerLabelMaxLength / 2 ? cut.slice(0, lastSpace) : cut;
  return `${shortened.trimEnd()}…`;
};
