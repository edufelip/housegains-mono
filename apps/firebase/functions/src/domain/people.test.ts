import { describe, expect, it } from 'vitest';
import {
  gamiHouseRateBody,
  gamiHouseRateTitle,
  gamiStreakReminderBody,
  gamiStreakReminderTitle,
  gamiWeekCloseBody,
  gamiWeekCloseTitle,
  weekMissedAssignmentsBody,
  weekMissedAssignmentsTitle,
  weekTopBody,
  weekTopTitle,
} from './people';

const ALL_LOCALES = ['en-US', 'pt-BR', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'] as const;

describe('weekly standings copy', () => {
  it('gives every locale its own top member title and body', () => {
    expect(new Set(ALL_LOCALES.map((locale) => weekTopTitle(locale))).size).toBe(ALL_LOCALES.length);
    expect(new Set(ALL_LOCALES.map((locale) => weekTopBody(locale, 'Sam', 40))).size).toBe(ALL_LOCALES.length);
    expect(weekTopTitle('en-US')).toBe('Top member of the week');
    expect(weekTopTitle('pt-BR')).toBe('Destaque da semana');
    expect(weekTopBody('en-US', 'Sam', 40)).toBe('Sam earned 40 XP this week.');
    expect(weekTopBody('pt-BR', 'Sam', 40)).toBe('Sam ganhou 40 XP nesta semana.');
  });

  it.each([
    ['en-US', 'Household chore summary', 'Assignments left incomplete: 4 of 9'],
    ['pt-BR', 'Resumo das tarefas da casa', 'Atribuições não concluídas: 4 de 9'],
    ['es-ES', 'Resumen de tareas del hogar', 'Asignaciones sin completar: 4 de 9'],
    ['fr-FR', 'Bilan des tâches du foyer', 'Attributions non terminées : 4 sur 9'],
    ['de-DE', 'Aufgabenübersicht für den Haushalt', 'Offene Aufgabenzuweisungen: 4 von 9'],
    ['it-IT', 'Riepilogo delle faccende di casa', 'Assegnazioni non completate: 4 su 9'],
  ])('shows anonymous household assignment counts in %s', (locale, title, body) => {
    expect(weekMissedAssignmentsTitle(locale)).toBe(title);
    expect(weekMissedAssignmentsBody(locale, 4, 9)).toBe(body);
  });

  it('falls back to en-US for unknown locales', () => {
    expect(weekTopTitle('ja-JP')).toBe(weekTopTitle('en-US'));
    expect(weekTopBody(undefined, 'Sam', 40)).toBe('Sam earned 40 XP this week.');
    expect(weekMissedAssignmentsTitle(null)).toBe('Household chore summary');
    expect(weekMissedAssignmentsBody(7, 1, 1)).toBe('Assignments left incomplete: 1 of 1');
  });
});

describe('gamification push copy (contract C7)', () => {
  it('uses the contract pt-BR reminder copy', () => {
    expect(gamiStreakReminderBody('pt-BR', 2, 8)).toBe('Faltam 2 etapas para manter suas 8 semanas.');
    expect(gamiHouseRateBody('pt-BR', 52)).toBe('A casa está em 52% esta semana.');
  });

  it('has interpolated copy in all six locales with nothing left unreplaced', () => {
    for (const locale of ALL_LOCALES) {
      const copy = [
        gamiStreakReminderTitle(locale),
        gamiStreakReminderBody(locale, 2, 8),
        gamiHouseRateTitle(locale),
        gamiHouseRateBody(locale, 52),
        gamiWeekCloseTitle(locale, 'ganhos'),
        gamiWeekCloseBody(locale, 'ganhos', 55),
        gamiWeekCloseTitle(locale, 'zelo'),
        gamiWeekCloseBody(locale, 'zelo', 60),
      ];
      for (const text of copy) {
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toMatch(/[{}]/);
      }
      expect(gamiStreakReminderBody(locale, 2, 8)).toContain('8');
      expect(gamiHouseRateBody(locale, 52)).toContain('52');
    }
  });

  it('falls back to en-US for unknown locales', () => {
    expect(gamiHouseRateBody('ja-JP', 40)).toBe('The house is at 40% this week.');
  });
});
