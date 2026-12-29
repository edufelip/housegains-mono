import { TRADE_TURN_COPY, resolveTradeLocale, tradeCopy } from './copy';

describe('trade turn copy', () => {
  test.each(['en-US', 'pt-BR', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'] as const)(
    'has complete copy for %s',
    (locale) => {
      const copy = TRADE_TURN_COPY[locale];
      expect(copy.title).toBeTruthy();
      expect(copy.scope).toBeTruthy();
      expect(copy.request).toBeTruthy();
      expect(copy.accept).toBeTruthy();
      expect(copy.decline).toBeTruthy();
      expect(copy.expired).toBeTruthy();
      expect(copy.unknownPerson).toBeTruthy();
    },
  );

  test('resolves language-region variants without falling back for supported languages', () => {
    expect(resolveTradeLocale('pt')).toBe('pt-BR');
    expect(resolveTradeLocale('de_DE')).toBe('de-DE');
    expect(tradeCopy('fr-CA').title).toBe(TRADE_TURN_COPY['fr-FR'].title);
    expect(tradeCopy('unknown').title).toBe(TRADE_TURN_COPY['en-US'].title);
  });
});
