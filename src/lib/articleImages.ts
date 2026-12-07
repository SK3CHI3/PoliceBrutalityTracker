/** Images in article bodies are written on their own line as ![caption](url). */
const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

// Only our own files or https images, never javascript: or data: URLs
const isSafeSrc = (src: string) => src.startsWith('/') || src.startsWith('https://');

export function parseImage(line: string): { alt: string; src: string } | null {
  const m = line.trim().match(IMAGE_LINE);
  if (!m || !isSafeSrc(m[2])) return null;
  return { alt: m[1], src: m[2] };
}

/** The first image in an article body, for cards and previews. */
export function firstImage(content: string | null | undefined): { alt: string; src: string } | null {
  for (const block of (content || '').split('\n\n')) {
    const img = parseImage(block);
    if (img) return img;
  }
  return null;
}
