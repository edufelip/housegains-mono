const INVITE_HOST = 'housegains.web.app';
const INVITE_CODE = /^[A-HJ-NP-Z2-9]{6}$/i;

// Match the original path before a URL parser can normalize dot segments or backslashes.
const INVITE_LINK = /^([^:/]+):\/\/([^/?#]+)\/(?:j|join)\/([^/\\?#\s]+)\/?([?#][^\s]*)?$/;

function normalizeInviteCode(value: string): string | null {
  const code = value.trim();
  return INVITE_CODE.test(code) ? code.toUpperCase() : null;
}

export function inviteUrl(code: string): string {
  const normalized = normalizeInviteCode(code);
  if (!normalized) throw new Error('Invalid invite code.');
  return `https://${INVITE_HOST}/j/${normalized}`;
}

export function extractInviteCode(value: string): string | null {
  const input = value.trim();
  const rawCode = normalizeInviteCode(input);
  if (rawCode) return rawCode;

  const match = INVITE_LINK.exec(input);
  if (!match) return null;
  const [, scheme, authority, encodedCode, suffix] = match;
  const host = authority.toLowerCase();
  if (scheme.toLowerCase() !== 'https' || (host !== INVITE_HOST && host !== `${INVITE_HOST}:443`)) {
    return null;
  }

  try {
    if (suffix) decodeURI(suffix);
    return normalizeInviteCode(decodeURIComponent(encodedCode));
  } catch {
    return null;
  }
}
