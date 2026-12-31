import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../../../App';
import { ClockProvider } from '../../../lib/time/ClockContext';
import { YearRing } from '../YearRing';

describe('YearRing component & keyboard accessibility', () => {
  it('renders all 365 day marks of 2027 and a live HH:MM:SS clock', () => {
    render(
      <ClockProvider>
        <YearRing />
      </ClockProvider>,
    );

    const marksGroup = screen.getByTestId('year-ring-marks');
    const lines = marksGroup.querySelectorAll('line[data-day-index]');
    expect(lines).toHaveLength(365);
    expect(lines[0]?.getAttribute('data-date')).toBe('2027-01-01');
    expect(lines[364]?.getAttribute('data-date')).toBe('2027-12-31');

    const clockTime = screen.getByTestId('live-clock-time');
    expect(clockTime.textContent).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it('supports full keyboard scrubbing through 2027 and centre button reset to today', () => {
    render(<App />);

    const slider = screen.getByTestId('year-ring-slider');
    const heading = screen.getByTestId('selected-day-heading');

    // Home jumps to 1 January 2027
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(heading.textContent).toContain('1 January 2027');
    expect(screen.getByTestId('selected-day-iso').textContent).toBe('2027-01-01');

    // ArrowRight steps forward 1 day -> 2 January 2027
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(screen.getByTestId('selected-day-iso').textContent).toBe('2027-01-02');

    // PageDown steps forward 30 days -> 1 February 2027
    fireEvent.keyDown(slider, { key: 'PageDown' });
    expect(screen.getByTestId('selected-day-iso').textContent).toBe('2027-02-01');

    // End jumps to 31 December 2027
    fireEvent.keyDown(slider, { key: 'End' });
    expect(screen.getByTestId('selected-day-iso').textContent).toBe('2027-12-31');

    // Clicking the central clock button snaps back to today
    fireEvent.click(screen.getByTestId('clock-center-button'));
    expect(screen.queryByTestId('panel-return-today')).toBeNull();
  });

  it('renders completed and missed day ring marks accurately from typed ringStatuses', () => {
    render(
      <ClockProvider
        initialRingStatuses={{
          '2027-01-05': 'completed',
          '2027-01-06': 'missed',
        }}
      >
        <YearRing />
      </ClockProvider>,
    );

    const marksGroup = screen.getByTestId('year-ring-marks');
    const completedLine = marksGroup.querySelector('line[data-date="2027-01-05"]');
    const missedLine = marksGroup.querySelector('line[data-date="2027-01-06"]');

    expect(completedLine?.getAttribute('stroke')).toBe('#FF6B1A');
    expect(missedLine?.getAttribute('stroke')).toBe('#4A413B');
  });
});
