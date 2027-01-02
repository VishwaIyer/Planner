import { ProgrammeSchema, type Programme } from '@/lib/schemas';

const move = (key: string, sets: string[], extra = {}) => ({ key, name: key, sets, cue: [`How to do ${key}`], ...extra });
const day = (name: string, extra = {}) => ({ name, shortName: name, sessionType: 'strength', minutes: 40, moves: [], ...extra });
const meal = (title: string, extra = {}) => ({ weekday: 0, slot: 'dinner', order: 5, title, kcal: 500, proteinG: 20, ...extra });

/** A made-up six-week plan for tests. */
export const samplePlan: Programme = ProgrammeSchema.parse({
  id: 'sample', name: 'Sample', title: 'A made-up plan', intro: 'For tests.', startKey: '2027-01-04',
  phases: [{ name: 'Base', fromWeek: 1 }, { name: 'Build', fromWeek: 4 }],
  lighterWeeks: [3],
  days: [
    day('Lift day', {
      place: 'Hall', isHardLeg: true, dropsASet: true, weekNotes: { 3: 'Take it easy.' },
      moves: [
        move('Box squat', ['3 × 10'], { weighed: true, swap: 'step-ups', toWeek: 3 }),
        move('Bar squat', ['4 × 8'], { weighed: true, fromWeek: 4 }),
        move('Press', ['3 × 10 each', '4 × 8 each'], { weighed: true }),
        move('Plank', ['1 × 30 s']),
      ],
    }),
    day('Jog day', { sessionType: 'run', moves: [move('Jog', ['1 min', '2 min', '3 min', '4 min', '5 min', '6 min'])] }),
    day('Day three'), day('Day four'), day('Day five'), day('Day six'),
    day('Day off', { sessionType: 'rest' }),
  ],
  run: { title: 'Jog a bit longer', minutes: [1, 2, 3, 4, 5, 6] },
  tests: { title: 'Test twice', weeks: [0, 3], items: [{ key: 'pushups', label: 'Push-ups' }, { key: 'plank', label: 'Plank' }] },
  guide: [{ title: 'Rules', groups: [{ title: 'Stop and get help', urgent: true, items: [{ text: 'Stop if it hurts.' }] }] }],
  food: {
    title: 'Eat well', kcal: 1000, proteinG: 50,
    meals: [
      meal('Soup', { weeks: [1, 5] }), meal('Stew', { weeks: [2, 3, 4, 6] }),
      meal('Toast', { slot: 'breakfast', label: 'Before training', order: 1 }),
      ...[1, 2, 3, 4, 5, 6].map((weekday) => meal('Rice', { weekday })),
    ],
    cookDays: [{ weekday: 6, text: 'cook beans.' }],
    groups: [{ title: 'Batch cooking', items: [{ lead: 'Sunday:', text: 'cook beans.' }] }],
  },
  shop: {
    title: 'Small shop', everyWeek: [{ name: 'Milk', cents: 225 }],
    lists: [[{ name: 'Beans', cents: 43 }], [{ name: 'Potatoes', cents: 120, estimate: true }]],
  },
});
