// Up to two letters for avatars; words without a letter or digit (e.g. '&') are skipped.
export const avatarInitials = (name, fallback = '?') => String(name || '')
  .trim()
  .split(/\s+/)
  .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ''))
  .filter(Boolean)
  .slice(0, 2)
  .map((word) => word[0])
  .join('')
  .toUpperCase() || fallback;

export const clientInitials = (clientName) => {
  const initials = String(clientName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

  return initials || 'CLIENT';
};

export const currency = (amount) =>
  `₹ ${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
