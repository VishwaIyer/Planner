'use client';

import { useSecondBrain } from '@/lib/store/useSecondBrain';

export function UnreadableDataNotice() {
  const { unreadableCopy, savingPaused, dismissUnreadableCopy } = useSecondBrain();
  if (!unreadableCopy) return null;

  const download = () => {
    const url = URL.createObjectURL(new Blob([unreadableCopy], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'second-brain-2027-unreadable-copy.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div role="alert" className="hairline-b relative z-10 bg-surface px-5 py-3 sm:px-8">
      <p className="text-sm text-text">
        <strong className="font-medium text-ember">Some saved data couldn&apos;t be read.</strong>{' '}
        {savingPaused
          ? 'Nothing has been overwritten, but new changes aren’t being saved. Download the copy, then remove it to start saving again.'
          : 'An untouched copy is kept on this device. Download it before you remove it.'}
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <button type="button" onClick={download} className="dash-primary">
          Download copy
        </button>
        <button type="button" onClick={dismissUnreadableCopy} className="dash-secondary">
          Remove copy from this device
        </button>
      </div>
    </div>
  );
}
