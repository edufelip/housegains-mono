import type { Chore, Subtask } from './types';

/** Curated starter routines matching the latest HouseGains catalog reference. */
export const CATALOG: Chore[] = [
  {
    id: 'catalog-kitchen-blitz',
    name: 'Kitchen Blitz',
    icon: '🍽️',
    category: 'kitchen',
    subtasks: [
      {
        id: 'wash-dishes',
        name: 'Wash dinner dishes',
        xp: 20,
        position: 0,
        shortEffortMinutes: 5,
      },
      {
        id: 'wipe-kitchen',
        name: 'Wipe counters and stove',
        xp: 10,
        position: 1,
        shortEffortMinutes: 4,
      },
      {
        id: 'empty-sink-dishrack',
        name: 'Empty sink and dish rack',
        xp: 10,
        position: 2,
        shortEffortMinutes: 2,
      },
    ],
    bonusXp: 5,
    assigneeIds: [],
    recurrence: 'FREQ=DAILY',
    dueTime: '23:00',
    isActive: true,
  },
  {
    id: 'catalog-after-dinner-cleanup',
    name: 'After-Dinner Cleanup',
    icon: '🧽',
    category: 'kitchen',
    subtasks: [
      {
        id: 'clear-dinner-table',
        name: 'Clear the dinner table',
        xp: 10,
        position: 0,
        shortEffortMinutes: 2,
      },
      {
        id: 'load-dishwasher',
        name: 'Load the dishwasher',
        xp: 15,
        position: 1,
        shortEffortMinutes: 5,
      },
      {
        id: 'wipe-dinner-surfaces',
        name: 'Wipe the table and counters',
        xp: 10,
        position: 2,
        shortEffortMinutes: 4,
      },
    ],
    bonusXp: 5,
    assigneeIds: [],
    recurrence: 'FREQ=DAILY',
    dueTime: '22:00',
    isActive: true,
  },
  {
    id: 'catalog-weekend-reset',
    name: 'Weekend Reset',
    icon: '🏠',
    category: 'living',
    subtasks: [
      {
        id: 'reset-living-room',
        name: 'Reset the living room',
        xp: 15,
        position: 0,
        shortEffortMinutes: 5,
      },
      {
        id: 'start-laundry-load',
        name: 'Start a laundry load',
        xp: 10,
        position: 1,
        shortEffortMinutes: 2,
      },
      {
        id: 'take-out-trash-recycling',
        name: 'Take out trash and recycling',
        xp: 15,
        position: 2,
      },
      {
        id: 'restock-household-essentials',
        name: 'Restock household essentials',
        xp: 10,
        position: 3,
      },
    ],
    bonusXp: 10,
    assigneeIds: [],
    recurrence: 'FREQ=WEEKLY;BYDAY=SU',
    dueTime: '18:00',
    isActive: true,
  },
  {
    id: 'catalog-dog-care',
    name: 'Pet Care Routine',
    icon: '🐕',
    category: 'pets',
    subtasks: [
      { id: 'feed', name: 'Feed the dog', xp: 10, position: 0 },
      { id: 'walk', name: 'Walk the dog', xp: 20, position: 1 },
      { id: 'wash-paws', name: 'Wash paws', xp: 15, position: 2 },
    ],
    bonusXp: 15,
    assigneeIds: [],
    recurrence: 'FREQ=DAILY',
    dueTime: '21:00',
    isActive: true,
  },
  {
    id: 'catalog-bathroom-sanitization',
    name: 'Bathroom Sanitization',
    icon: '🧼',
    category: 'bathroom',
    subtasks: [
      { id: 'clean-sink-mirror', name: 'Clean sink and mirror', xp: 15, position: 0 },
      { id: 'scrub-toilet', name: 'Scrub toilet', xp: 20, position: 1 },
      { id: 'clean-shower', name: 'Clean shower', xp: 20, position: 2 },
      { id: 'empty-wastebasket', name: 'Empty wastebasket', xp: 5, position: 3 },
    ],
    bonusXp: 10,
    assigneeIds: [],
    recurrence: 'FREQ=WEEKLY;BYDAY=SU',
    dueTime: '20:00',
    isActive: true,
  },
  {
    id: 'catalog-living-room-reset',
    name: 'Living Room Reset',
    icon: '🛋️',
    category: 'living',
    subtasks: [
      { id: 'living-clutter', name: 'Pick up clutter', xp: 10, position: 0 },
      { id: 'fluff-pillows', name: 'Fluff pillows', xp: 10, position: 1 },
      { id: 'vacuum-living', name: 'Vacuum floor', xp: 10, position: 2 },
    ],
    bonusXp: 0,
    assigneeIds: [],
    recurrence: 'FREQ=DAILY',
    dueTime: '20:00',
    isActive: true,
  },
  {
    id: 'catalog-laundry-cycle',
    name: 'Laundry Cycle',
    icon: '🧺',
    category: 'laundry',
    subtasks: [
      { id: 'sort-start-laundry', name: 'Sort and start a load', xp: 20, position: 0 },
      { id: 'fold-put-away', name: 'Fold and put away', xp: 15, position: 1 },
    ],
    bonusXp: 0,
    assigneeIds: [],
    recurrence: 'FREQ=WEEKLY;BYDAY=TU,FR',
    dueTime: '21:00',
    isActive: true,
  },
  {
    id: 'catalog-trash-recycling',
    name: 'Trash & Recycling',
    icon: '♻️',
    category: 'trash',
    subtasks: [
      { id: 'empty-bins-recycling', name: 'Empty bins and recycling', xp: 15, position: 0 },
    ],
    bonusXp: 0,
    assigneeIds: [],
    recurrence: 'FREQ=DAILY',
    dueTime: '21:00',
    isActive: true,
  },
  {
    id: 'catalog-plant-care',
    name: 'Plant Care',
    icon: '🪴',
    category: 'plants',
    subtasks: [
      { id: 'water-plants', name: 'Water indoor plants', xp: 10, position: 0 },
      { id: 'mist-plants', name: 'Mist leaves', xp: 5, position: 1 },
    ],
    bonusXp: 0,
    assigneeIds: [],
    recurrence: 'FREQ=DAILY;INTERVAL=3',
    dueTime: '20:00',
    isActive: true,
  },
];

/** Maximum explicit effort for a quick step offered by Today. */
export const SHORT_EFFORT_MAX_MINUTES = 5;

export function isShortEffortStep(subtask: { shortEffortMinutes?: number }): boolean {
  return (
    typeof subtask.shortEffortMinutes === 'number' &&
    Number.isFinite(subtask.shortEffortMinutes) &&
    subtask.shortEffortMinutes > 0 &&
    subtask.shortEffortMinutes <= SHORT_EFFORT_MAX_MINUTES
  );
}

/** Resolve an unchanged catalog step from a household copy without guessing from XP. */
export function catalogSubtaskFor(subtask: Pick<Subtask, 'catalogSubtaskId' | 'id' | 'name'>) {
  const sourceId = subtask.catalogSubtaskId ?? subtask.id;
  return CATALOG.flatMap((chore) => chore.subtasks).find(
    (candidate) => candidate.id === sourceId && candidate.name === subtask.name,
  );
}

export function shortEffortMinutesForSubtask(
  subtask: Pick<Subtask, 'catalogSubtaskId' | 'id' | 'name'>,
): number | undefined {
  const source = catalogSubtaskFor(subtask);
  return source && isShortEffortStep(source) ? source.shortEffortMinutes : undefined;
}
