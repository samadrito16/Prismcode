interface CodewiseMarkProps {
  size?: number | string;
  className?: string;
  alt?: string;
}

export function CodewiseMark({ size = 32, className = '', alt = 'Codewise logo' }: CodewiseMarkProps) {
  const sizePx = typeof size === 'number' ? `${size}px` : size;

  return (
    <svg
      width={sizePx}
      height={sizePx}
      viewBox="0 0 160 120"
      className={`inline-block shrink-0 ${className}`}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M110 13H73C45 13 27 31 27 60s18 47 46 47h37"
        fill="none"
        stroke="currentColor"
        strokeWidth="19"
        className="text-[#101a35] dark:text-[#f7f5ef]"
      />
      <path
        d="m54 41 20 43 17-27 19 27 23-48"
        fill="none"
        stroke="#f43d18"
        strokeWidth="20"
        strokeLinejoin="round"
        strokeLinecap="butt"
      />
      <circle cx="137" cy="26" r="11" fill="none" stroke="#ffa800" strokeWidth="9" />
    </svg>
  );
}

interface CodewiseLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withTagline?: boolean;
}

export function CodewiseLogo({ size = 'md', className = '', withTagline = false }: CodewiseLogoProps) {
  const sizeMap = {
    sm: { mark: 30, title: 'text-base', gap: 'gap-1.5' },
    md: { mark: 36, title: 'text-lg', gap: 'gap-2' },
    lg: { mark: 44, title: 'text-xl', gap: 'gap-2.5' },
    xl: { mark: 60, title: 'text-2xl', gap: 'gap-3' },
  };
  const currentSize = sizeMap[size];

  return (
    <div className={`inline-flex items-center ${currentSize.gap} ${className}`}>
      <CodewiseMark size={currentSize.mark} alt="" />
      <div>
        <div className={`flex items-center font-display font-medium tracking-tight ${currentSize.title}`}>
          <span className="text-[#101a35] dark:text-[#f7f5ef]">Code</span>
          <span className="text-[#f43d18]">wise</span>
        </div>
        {withTagline && <div className="mt-1 text-xs font-normal text-muted">Coding practice and interview preparation</div>}
      </div>
    </div>
  );
}

export default CodewiseLogo;
