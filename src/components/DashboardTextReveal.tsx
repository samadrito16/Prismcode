import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';

type RevealTag = 'h1' | 'h2' | 'h3' | 'p';

export default function DashboardTextReveal({
  as,
  text,
  className,
  lineBreakBefore,
  accentPhrase,
  id,
}: {
  as: RevealTag;
  text: string;
  className?: string;
  lineBreakBefore?: string;
  accentPhrase?: string;
  id?: string;
}) {
  const element = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  const words = text.split(/\s+/);
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setInView(true);
        observer.disconnect();
      }
    }, { threshold: .35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const accentWords = accentPhrase?.split(/\s+/) ?? [];
  const accentStart = accentWords.length
    ? words.findIndex((_, start) => words.slice(start, start + accentWords.length).join(' ') === accentPhrase)
    : -1;
  const children = (
    <>
      <span className="sr-only">{text}</span>
      <span className="dash-reveal-words" aria-hidden="true">
        {words.map((word, index) => {
          const isAccent = word === lineBreakBefore || (accentStart >= 0 && index >= accentStart && index < accentStart + accentWords.length);
          return (
            <span key={`${word}-${index}`}>
              {word === lineBreakBefore && <br />}
              <span
                className={`dash-reveal-word${isAccent ? ' dash-reveal-accent' : ''}`}
                style={{ '--word-index': index } as CSSProperties}
              >
                {word}
              </span>
            </span>
          );
        })}
      </span>
    </>
  );
  const visible = inView;
  const props = { id, className, 'aria-label': text, 'data-reveal-visible': visible ? 'true' : 'false' };

  if (as === 'h1') return <motion.h1 ref={(node) => { element.current = node; }} {...props}>{children}</motion.h1>;
  if (as === 'h2') return <motion.h2 ref={(node) => { element.current = node; }} {...props}>{children}</motion.h2>;
  if (as === 'h3') return <motion.h3 ref={(node) => { element.current = node; }} {...props}>{children}</motion.h3>;
  return <motion.p ref={(node) => { element.current = node; }} {...props}>{children}</motion.p>;
}
