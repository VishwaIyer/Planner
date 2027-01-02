import type { AdviceGroup, AdviceSection } from '@/lib/schemas';

export function AdviceGroups({ groups }: { groups: AdviceGroup[] }) {
  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2">
      {groups.map((group) => (
        <section key={group.title}>
          <h3 className={`text-base ${group.urgent ? 'text-ember' : 'text-text'}`}>{group.title}</h3>
          <ul className="mt-2 divide-y divide-[rgba(243,236,228,0.08)]">
            {group.items.map((item) => (
              <li key={item.lead + item.text} className="py-2.5 text-sm leading-relaxed text-muted">
                {item.lead && <span className="text-text">{item.lead} </span>}
                {item.text}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function AdviceSections({ sections }: { sections: AdviceSection[] }) {
  return (
    <div className="space-y-12">
      {sections.map((s) => (
        <section key={s.title}>
          <h2 className="font-title-display text-xl text-text">{s.title}</h2>
          {s.intro && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{s.intro}</p>}
          <div className="mt-5">
            <AdviceGroups groups={s.groups} />
          </div>
          {s.note && <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">{s.note}</p>}
        </section>
      ))}
    </div>
  );
}
