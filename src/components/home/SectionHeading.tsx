interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  /** @deprecated labels above headings were removed from the design */
  kicker?: string;
  align?: 'left' | 'center' | 'right';
  id?: string;
}

const SectionHeading = ({ title, subtitle, align = 'left', id }: SectionHeadingProps) => (
  <div className={`mb-10 max-w-3xl ${align === 'center' ? 'mx-auto text-center' : align === 'right' ? 'sm:ml-auto sm:text-right' : ''}`}>
    <h2 id={id} className="text-3xl font-bold leading-[1.08] tracking-tight font-narrow text-ink text-balance sm:text-[2.6rem]">
      {title}
    </h2>
    {subtitle && <p className={`mt-3 max-w-2xl ${align === 'right' ? 'sm:ml-auto' : ''} text-lg leading-relaxed text-ink-muted text-pretty`}>{subtitle}</p>}
  </div>
);

export default SectionHeading;
