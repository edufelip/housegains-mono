const INVITE_PATH = /^(?:https?:\/\/[^/?#]+\/|housegains:\/\/\/?|\/?)(?:j|join)\/[^/?#]+\/?$/;
let inviteDelivery = 0;

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  const [destination, ...fragment] = path.split('#');
  const queryStart = destination.indexOf('?');
  const pathname = queryStart < 0 ? destination : destination.slice(0, queryStart);
  if (!INVITE_PATH.test(pathname)) return path;

  // Expo Router can reuse a route whose name and path parameters match.
  // Stamp native deliveries so a repeated link updates that route's parameters.
  const separator = queryStart < 0 ? '?' : '&';
  return [`${destination}${separator}inviteDelivery=${++inviteDelivery}`, ...fragment].join('#');
}
