export interface TodaySentenceInput {
  weekday: string;
  capacityMinutes: number;
  threeCount: number;
  completedCount: number;
  totalCount: number;
}

const NUMBER_WORDS: Record<number, string> = {
  0: 'zero',
  1: 'one',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
  11: 'eleven',
  12: 'twelve',
};

function hoursPhrase(minutes: number): string {
  const wholeHours = minutes / 60;
  if (Number.isInteger(wholeHours)) {
    const word = NUMBER_WORDS[wholeHours] ?? String(wholeHours);
    const unit = wholeHours === 1 ? 'hour' : 'hours';
    return `${word.charAt(0).toUpperCase()}${word.slice(1)} ${unit}`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${mins}m`;
}

function matterPhrase(count: number): string {
  if (count === 0) return 'room to decide what matters';
  if (count === 1) return 'one thing that matters';
  const word = NUMBER_WORDS[count] ?? String(count);
  return `${word} things that matter`;
}

/**
 * Generates Today's single headline sentence deterministically from real plan data.
 * No AI calls.
 */
export function buildTodaySentence(input: TodaySentenceInput): string {
  const { weekday, capacityMinutes, threeCount, completedCount, totalCount } = input;

  if (totalCount === 0) {
    return `${weekday}. ${hoursPhrase(capacityMinutes)} open, nothing planned yet.`;
  }

  if (completedCount >= totalCount) {
    return `${weekday}. Scene closed — all ${totalCount} blocks done.`;
  }

  if (completedCount > 0) {
    const left = totalCount - completedCount;
    const blockWord = left === 1 ? 'block' : 'blocks';
    return `${weekday}. ${completedCount} done, ${left} ${blockWord} left to run.`;
  }

  return `${weekday}. ${hoursPhrase(capacityMinutes)}, ${matterPhrase(threeCount)}.`;
}
