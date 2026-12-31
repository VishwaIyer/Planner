interface EmptyPhaseViewProps {
  eyebrow: string;
  title: string;
  description: string;
}

export function EmptyPhaseView({
  eyebrow,
  title,
  description,
}: EmptyPhaseViewProps) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-8">
      <div className="rounded-xl border border-[#F4EDE6]/10 bg-[#120E0C] p-6">
        <p className="font-clock text-xs uppercase tracking-[0.16em] text-[#A89A8E]">
          {eyebrow}
        </p>
        <h1 className="mt-1.5 text-xl font-semibold text-[#F4EDE6]">{title}</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#A89A8E]">
          {description}
        </p>
      </div>
    </div>
  );
}
