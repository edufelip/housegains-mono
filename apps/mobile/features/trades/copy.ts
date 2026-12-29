import type { SupportedLocale } from '@/localization/core';

export interface TradeTurnCopy {
  eyebrow: string;
  title: string;
  scope: string;
  choosePerson: string;
  request: string;
  requestPending: string;
  pendingOutgoing: string;
  pendingIncoming: string;
  unknownPerson: string;
  accept: string;
  decline: string;
  accepted: string;
  declined: string;
  expired: string;
  forDate: string;
  expires: string;
  noRecipients: string;
  unavailable: string;
  error: string;
  responseError: string;
}

/** Trade copy deliberately lives with the feature so it can be shipped independently. */
export const TRADE_TURN_COPY: Record<SupportedLocale, TradeTurnCopy> = {
  'en-US': {
    eyebrow: 'ONE-DAY SWAP',
    title: 'Trade a turn',
    scope: 'Ask someone to take this turn. Your recurring assignment stays unchanged.',
    choosePerson: 'Ask a housemate',
    request: 'Send request',
    requestPending: 'Sending…',
    pendingOutgoing: 'Waiting for {name} to respond.',
    pendingIncoming: '{name} asked you to take this turn.',
    unknownPerson: 'that person',
    accept: 'Accept',
    decline: 'Decline',
    accepted: 'Turn traded with {name}.',
    declined: 'The turn request was declined.',
    expired: 'The turn request expired without a response.',
    forDate: 'For {date}',
    expires: 'Respond by {date}',
    noRecipients: 'There is no other housemate to ask yet.',
    unavailable: 'Only the person assigned to this turn can request a swap.',
    error: 'The request could not be sent. Try again.',
    responseError: 'That response could not be saved. Try again.',
  },
  'pt-BR': {
    eyebrow: 'TROCA DE UM DIA',
    title: 'Trocar uma vez',
    scope: 'Peça para alguém assumir este turno. Sua escala recorrente não muda.',
    choosePerson: 'Pedir a alguém da casa',
    request: 'Enviar pedido',
    requestPending: 'Enviando…',
    pendingOutgoing: 'Aguardando a resposta de {name}.',
    pendingIncoming: '{name} pediu que você assuma este turno.',
    unknownPerson: 'essa pessoa',
    accept: 'Aceitar',
    decline: 'Recusar',
    accepted: 'Turno trocado com {name}.',
    declined: 'O pedido de troca foi recusado.',
    expired: 'O pedido de troca expirou sem resposta.',
    forDate: 'Para {date}',
    expires: 'Responda até {date}',
    noRecipients: 'Ainda não há outra pessoa da casa para pedir.',
    unavailable: 'Só quem está responsável por este turno pode pedir a troca.',
    error: 'Não foi possível enviar o pedido. Tente novamente.',
    responseError: 'Não foi possível salvar essa resposta. Tente novamente.',
  },
  'es-ES': {
    eyebrow: 'CAMBIO DE UN DÍA',
    title: 'Cambiar un turno',
    scope: 'Pide a alguien que haga este turno. Tu asignación recurrente no cambia.',
    choosePerson: 'Pedir a alguien de casa',
    request: 'Enviar solicitud',
    requestPending: 'Enviando…',
    pendingOutgoing: 'Esperando la respuesta de {name}.',
    pendingIncoming: '{name} te ha pedido que hagas este turno.',
    unknownPerson: 'esa persona',
    accept: 'Aceptar',
    decline: 'Rechazar',
    accepted: 'Turno cambiado con {name}.',
    declined: 'La solicitud de cambio fue rechazada.',
    expired: 'La solicitud de cambio caducó sin respuesta.',
    forDate: 'Para {date}',
    expires: 'Responde antes de {date}',
    noRecipients: 'Todavía no hay otra persona de casa a quien pedirlo.',
    unavailable: 'Solo la persona asignada a este turno puede pedir el cambio.',
    error: 'No se pudo enviar la solicitud. Inténtalo de nuevo.',
    responseError: 'No se pudo guardar la respuesta. Inténtalo de nuevo.',
  },
  'fr-FR': {
    eyebrow: 'ÉCHANGE D’UN JOUR',
    title: 'Échanger un tour',
    scope: 'Demandez à quelqu’un de prendre ce tour. Votre planning récurrent ne change pas.',
    choosePerson: 'Demander à un membre du foyer',
    request: 'Envoyer la demande',
    requestPending: 'Envoi…',
    pendingOutgoing: 'En attente de la réponse de {name}.',
    pendingIncoming: '{name} vous demande de prendre ce tour.',
    unknownPerson: 'cette personne',
    accept: 'Accepter',
    decline: 'Refuser',
    accepted: 'Tour échangé avec {name}.',
    declined: 'La demande d’échange a été refusée.',
    expired: 'La demande d’échange a expiré sans réponse.',
    forDate: 'Pour le {date}',
    expires: 'Répondez avant le {date}',
    noRecipients: 'Il n’y a pas encore d’autre membre du foyer à solliciter.',
    unavailable: 'Seule la personne assignée à ce tour peut demander un échange.',
    error: 'Impossible d’envoyer la demande. Réessayez.',
    responseError: 'Impossible d’enregistrer la réponse. Réessayez.',
  },
  'de-DE': {
    eyebrow: 'TAUSCH FÜR EINEN TAG',
    title: 'Eine Aufgabe tauschen',
    scope:
      'Bitte jemanden, diese Aufgabe zu übernehmen. Deine wiederkehrende Aufgabe bleibt gleich.',
    choosePerson: 'Mitbewohner fragen',
    request: 'Anfrage senden',
    requestPending: 'Wird gesendet…',
    pendingOutgoing: 'Warte auf die Antwort von {name}.',
    pendingIncoming: '{name} bittet dich, diese Aufgabe zu übernehmen.',
    unknownPerson: 'diese Person',
    accept: 'Annehmen',
    decline: 'Ablehnen',
    accepted: 'Aufgabe mit {name} getauscht.',
    declined: 'Die Tauschanfrage wurde abgelehnt.',
    expired: 'Die Tauschanfrage ist ohne Antwort abgelaufen.',
    forDate: 'Für {date}',
    expires: 'Antworte bis {date}',
    noRecipients: 'Es gibt noch niemanden im Haushalt, den du fragen kannst.',
    unavailable: 'Nur die zugewiesene Person kann diese Aufgabe tauschen.',
    error: 'Die Anfrage konnte nicht gesendet werden. Versuch es erneut.',
    responseError: 'Die Antwort konnte nicht gespeichert werden. Versuch es erneut.',
  },
  'it-IT': {
    eyebrow: 'SCAMBIO DI UN GIORNO',
    title: 'Scambia un turno',
    scope: 'Chiedi a qualcuno di occuparsi di questo turno. Il tuo incarico ricorrente non cambia.',
    choosePerson: 'Chiedi a una persona di casa',
    request: 'Invia richiesta',
    requestPending: 'Invio…',
    pendingOutgoing: 'In attesa della risposta di {name}.',
    pendingIncoming: '{name} ti ha chiesto di occuparti di questo turno.',
    unknownPerson: 'questa persona',
    accept: 'Accetta',
    decline: 'Rifiuta',
    accepted: 'Turno scambiato con {name}.',
    declined: 'La richiesta di scambio è stata rifiutata.',
    expired: 'La richiesta di scambio è scaduta senza risposta.',
    forDate: 'Per {date}',
    expires: 'Rispondi entro {date}',
    noRecipients: 'Non c’è ancora nessun’altra persona di casa da invitare.',
    unavailable: 'Solo chi ha questo turno assegnato può chiedere lo scambio.',
    error: 'Non è stato possibile inviare la richiesta. Riprova.',
    responseError: 'Non è stato possibile salvare la risposta. Riprova.',
  },
};

export function resolveTradeLocale(rawLocale?: string): SupportedLocale {
  const normalized = (rawLocale ?? '').trim().replaceAll('_', '-').toLowerCase();
  if (normalized === 'pt-br' || normalized.startsWith('pt')) return 'pt-BR';
  if (normalized === 'es-es' || normalized.startsWith('es')) return 'es-ES';
  if (normalized === 'fr-fr' || normalized.startsWith('fr')) return 'fr-FR';
  if (normalized === 'de-de' || normalized.startsWith('de')) return 'de-DE';
  if (normalized === 'it-it' || normalized.startsWith('it')) return 'it-IT';
  return 'en-US';
}

export function tradeCopy(locale?: string): TradeTurnCopy {
  return TRADE_TURN_COPY[resolveTradeLocale(locale)];
}

export function interpolateTradeCopy(template: string, params: Record<string, string | number>) {
  return Object.entries(params).reduce(
    (result, [name, value]) => result.replaceAll(`{${name}}`, String(value)),
    template,
  );
}
