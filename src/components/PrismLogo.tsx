interface PrismMarkProps {
  size?: number | string;
  className?: string;
  alt?: string;
  priority?: boolean;
}

export function PrismMark({ size = 32, className = '', alt = 'PrismCode logo' }: PrismMarkProps) {
  const sizePx = typeof size === 'number' ? `${size}px` : size;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-visible ${className}`}
      style={{ width: sizePx, height: sizePx }}
    >
      <img
        src="/brand/prismcode-mark.png"
        srcSet="/brand/prismcode-mark-32.png 32w, /brand/prismcode-mark-64.png 64w, /brand/prismcode-mark-128.png 128w, /brand/prismcode-mark-512.png 512w"
        sizes={`${sizePx}`}
        alt={alt}
        className="w-full h-full object-contain"
        draggable={false}
      />
    </div>
  );
}

interface PrismLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'horizontal' | 'mark-only' | 'vertical';
  className?: string;
  withTagline?: boolean;
}

export function PrismLogo({
  size = 'md',
  variant = 'horizontal',
  className = '',
  withTagline = false,
}: PrismLogoProps) {
  const sizeMap = {
    sm: { mark: 24, text: 'text-xs', title: 'text-base', gap: 'gap-2' },
    md: { mark: 32, text: 'text-xs', title: 'text-lg', gap: 'gap-2.5' },
    lg: { mark: 40, text: 'text-sm', title: 'text-xl', gap: 'gap-3' },
    xl: { mark: 56, text: 'text-sm', title: 'text-2xl', gap: 'gap-3.5' },
  };

  const currentSize = sizeMap[size];

  if (variant === 'mark-only') {
    return <PrismMark size={currentSize.mark} className={className} />;
  }

  if (variant === 'vertical') {
    return (
      <div className={`flex flex-col items-center text-center ${currentSize.gap} ${className}`}>
        <PrismMark size={currentSize.mark * 1.5} />
        <div>
          <div className={`font-display font-medium tracking-tight text-primary ${currentSize.title}`}>
            PrismCode
          </div>
          {withTagline && (
            <div className={`mt-1 font-normal text-muted ${currentSize.text}`}>
              Algorithm and interview workspace
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center ${currentSize.gap} ${className}`}>
      <PrismMark size={currentSize.mark} className="shrink-0" />
      <div>
        <div className={`font-display font-medium tracking-tight text-primary flex items-center ${currentSize.title}`}>
          PrismCode
        </div>
        {withTagline && (
          <div className="font-normal text-muted text-xs">
            Algorithm and interview workspace
          </div>
        )}
      </div>
    </div>
  );
}

export default PrismLogo;
