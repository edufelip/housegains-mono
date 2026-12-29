import { fireEvent, render, screen } from '@testing-library/react-native';
import { WeeklyHouseholdRecap } from '@/features/weekly';

jest.mock('@/features/appearance', () => {
  const { getThemeTokens: tokensFor } = jest.requireActual('@/features/appearance/tokens');
  return {
    getThemeTokens: tokensFor,
    useAppearance: () => ({ themeId: 'arcade', tokens: tokensFor('arcade') }),
  };
});

const week = {
  weekStart: '2026-12-21',
  weekEnd: '2026-12-27',
  topMember: null,
  wallOfShame: null,
  members: {
    ana: { xp: 20, subtasks: 2, assignedDue: 2, missed: 0 },
    bia: { xp: 15, subtasks: 1, assignedDue: 1, missed: 0 },
  },
};

test('does not present stale data as a confirmed weekly recap', async () => {
  await render(<WeeklyHouseholdRecap confirmed={false} locale="en-US" members={[]} week={week} />);
  expect(screen.getByTestId('housegains.weekly.recap.unavailable')).toBeTruthy();
  expect(screen.queryByTestId('housegains.weekly.recap.content')).toBeNull();
});

test('shows aggregate shared work, free badge, and planning invitation', async () => {
  const onBadgeOptOutChange = jest.fn();
  const onAdjustPlan = jest.fn();
  await render(
    <WeeklyHouseholdRecap
      badgeOptedOut={false}
      confirmed
      locale="en-US"
      members={[
        { id: 'ana', name: 'Ana' },
        { id: 'bia', name: 'Bia' },
      ]}
      onAdjustPlan={onAdjustPlan}
      onBadgeOptOutChange={onBadgeOptOutChange}
      week={week}
    />,
  );

  expect(screen.getByTestId('housegains.weekly.recap.shared-work')).toHaveTextContent(
    /3 shared steps completed/,
  );
  expect(screen.getByTestId('housegains.weekly.recap.achievement.badge')).toHaveTextContent(
    /Together badge/,
  );
  expect(screen.queryByText('Ana')).toBeNull();
  expect(screen.queryByText('Bia')).toBeNull();

  await fireEvent.press(screen.getByTestId('housegains.weekly.recap.achievement.opt-out'));
  await fireEvent.press(screen.getByTestId('housegains.weekly.recap.plan.adjust'));
  expect(onBadgeOptOutChange).toHaveBeenCalledWith(true);
  expect(onAdjustPlan).toHaveBeenCalledTimes(1);
});

test('opted-out viewer sees private status without the badge tile', async () => {
  await render(
    <WeeklyHouseholdRecap badgeOptedOut confirmed locale="en-US" members={[]} week={week} />,
  );
  expect(screen.getByTestId('housegains.weekly.recap.achievement')).toHaveTextContent(
    /Your badge is private\./,
  );
  expect(screen.queryByTestId('housegains.weekly.recap.achievement.badge')).toBeNull();
});
