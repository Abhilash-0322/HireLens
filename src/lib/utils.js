export function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]?.toUpperCase()).join('') || 'C';
}

export function readableAnswer(text, { streaming = false } = {}) {
  const stripped = text.replace(/\s*\[\[[^\]]+\]\]/g, '');
  if (!streaming) return stripped.trimStart();
  const unmatched = stripped.lastIndexOf('[[');
  const visible = unmatched >= 0 ? stripped.slice(0, unmatched) : stripped;
  return visible.trimStart();
}