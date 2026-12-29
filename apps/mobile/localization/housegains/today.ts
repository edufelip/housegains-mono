const todayEnUS = {
  'housegains.screens.dashboard.nextEffortMinutes': '{minutes} min',
  'housegains.screens.dashboard.quickHelp': 'A 2-minute way to help',
  'housegains.screens.dashboard.quickHelpEffort': 'About {minutes} min',
  'housegains.screens.dashboard.quickHelpOpen': 'Help with {step}',
  'housegains.screens.dashboard.quickHelpAccessibilityHint':
    'Open the chore to help. The assignment stays unchanged.',
  'housegains.screens.dashboard.inviteBody': 'Invite someone to share the work with you.',
  'housegains.screens.dashboard.inviteAction': 'Invite your household',
  'housegains.screens.dashboard.inviteDismiss': 'Not now',
} as const;

const todayPtBR: Record<keyof typeof todayEnUS, string> = {
  'housegains.screens.dashboard.nextEffortMinutes': '{minutes} min',
  'housegains.screens.dashboard.quickHelp': 'Uma forma de ajudar em 2 minutos',
  'housegains.screens.dashboard.quickHelpEffort': 'Cerca de {minutes} min',
  'housegains.screens.dashboard.quickHelpOpen': 'Ajudar com {step}',
  'housegains.screens.dashboard.quickHelpAccessibilityHint':
    'Abra a tarefa para ajudar. A atribuição não muda.',
  'housegains.screens.dashboard.inviteBody': 'Convide alguém para dividir o trabalho com você.',
  'housegains.screens.dashboard.inviteAction': 'Convidar pessoas da casa',
  'housegains.screens.dashboard.inviteDismiss': 'Agora não',
};

const todayEsES: Record<keyof typeof todayEnUS, string> = {
  'housegains.screens.dashboard.nextEffortMinutes': '{minutes} min',
  'housegains.screens.dashboard.quickHelp': 'Una forma de ayudar en 2 minutos',
  'housegains.screens.dashboard.quickHelpEffort': 'Unos {minutes} min',
  'housegains.screens.dashboard.quickHelpOpen': 'Ayudar con {step}',
  'housegains.screens.dashboard.quickHelpAccessibilityHint':
    'Abre la tarea para ayudar. La asignación no cambia.',
  'housegains.screens.dashboard.inviteBody': 'Invita a alguien para compartir el trabajo contigo.',
  'housegains.screens.dashboard.inviteAction': 'Invitar a quienes viven contigo',
  'housegains.screens.dashboard.inviteDismiss': 'Ahora no',
};

const todayFrFR: Record<keyof typeof todayEnUS, string> = {
  'housegains.screens.dashboard.nextEffortMinutes': '{minutes} min',
  'housegains.screens.dashboard.quickHelp': 'Un coup de main en 2 minutes',
  'housegains.screens.dashboard.quickHelpEffort': 'Environ {minutes} min',
  'housegains.screens.dashboard.quickHelpOpen': 'Aider avec {step}',
  'housegains.screens.dashboard.quickHelpAccessibilityHint':
    'Ouvre la tâche pour aider. L’attribution ne change pas.',
  'housegains.screens.dashboard.inviteBody': 'Invite quelqu’un à partager le travail avec toi.',
  'housegains.screens.dashboard.inviteAction': 'Inviter les membres du foyer',
  'housegains.screens.dashboard.inviteDismiss': 'Pas maintenant',
};

const todayDeDE: Record<keyof typeof todayEnUS, string> = {
  'housegains.screens.dashboard.nextEffortMinutes': '{minutes} Min.',
  'housegains.screens.dashboard.quickHelp': 'In 2 Minuten helfen',
  'housegains.screens.dashboard.quickHelpEffort': 'Etwa {minutes} Min.',
  'housegains.screens.dashboard.quickHelpOpen': 'Bei {step} helfen',
  'housegains.screens.dashboard.quickHelpAccessibilityHint':
    'Aufgabe zum Helfen öffnen. Die Zuweisung bleibt unverändert.',
  'housegains.screens.dashboard.inviteBody': 'Lade jemanden ein, die Arbeit mit dir zu teilen.',
  'housegains.screens.dashboard.inviteAction': 'Haushalt einladen',
  'housegains.screens.dashboard.inviteDismiss': 'Jetzt nicht',
};

const todayItIT: Record<keyof typeof todayEnUS, string> = {
  'housegains.screens.dashboard.nextEffortMinutes': '{minutes} min',
  'housegains.screens.dashboard.quickHelp': 'Un aiuto in 2 minuti',
  'housegains.screens.dashboard.quickHelpEffort': 'Circa {minutes} min',
  'housegains.screens.dashboard.quickHelpOpen': 'Aiuta con {step}',
  'housegains.screens.dashboard.quickHelpAccessibilityHint':
    'Apri la faccenda per aiutare. L’assegnazione non cambia.',
  'housegains.screens.dashboard.inviteBody': 'Invita qualcuno a dividere il lavoro con te.',
  'housegains.screens.dashboard.inviteAction': 'Invita chi vive con te',
  'housegains.screens.dashboard.inviteDismiss': 'Non ora',
};

export { todayEnUS, todayPtBR, todayEsES, todayFrFR, todayDeDE, todayItIT };
