import { useEffect, useRef, useState } from 'react';
import { STAGES } from '../lib/journeyStages';
import './HomeJourney.css';

/**
 * Landing-page section: a pinned 3D scene driven by scroll.
 * The track is tall; the panel inside it sticks to the screen while you scroll through it,
 * and the scroll position (0 to 1) moves the camera from one chore to the whole home.
 * three.js loads only when the section comes near the screen.
 */
export default function HomeJourney() {
  const trackRef = useRef(null);
  const hostRef = useRef(null);
  const labelsRef = useRef(null);
  const linesRef = useRef(null);
  const railRef = useRef(null);
  const [stage, setStage] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const track = trackRef.current;
    let engine = null;
    let cancelled = false;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const progress = () => {
      const rect = track.getBoundingClientRect();
      const range = rect.height - window.innerHeight;
      return range > 0 ? Math.min(1, Math.max(0, -rect.top / range)) : 0;
    };

    const onScroll = () => {
      const p = progress();
      let i = 0;
      while (i < STAGES.length - 1 && p >= STAGES[i + 1].at - 0.04) i += 1;
      setStage(i);
      setStarted(p > 0.015);
      if (engine) engine.setProgress(p);
    };

    const load = async () => {
      try {
        const { createHomeScene } = await import('../lib/homeScene');
        if (cancelled) return;
        engine = createHomeScene({
          host: hostRef.current,
          labelsLayer: labelsRef.current,
          linesLayer: linesRef.current,
          reducedMotion,
          onFrame: (p) => {
            if (railRef.current) railRef.current.style.transform = `scaleX(${p})`;
          },
        });
        engine.setProgress(progress());
        engine.setActive(true);
        setReady(true);
      } catch (err) {
        console.warn('3D journey unavailable:', err);
        if (!cancelled) setFailed(true);
      }
    };

    // Load when the section is one screen away; pause rendering when it is off screen.
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !engine && !cancelled) load();
        if (engine) engine.setActive(entry.isIntersecting);
      },
      { rootMargin: '100% 0px' }
    );
    io.observe(track);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();

    return () => {
      cancelled = true;
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (engine) engine.dispose();
    };
  }, []);

  if (failed) {
    return (
      <section className="journey-static">
        <span className="eyebrow">From one chore to the whole home</span>
        <ol>
          {STAGES.map((s, i) => (
            <li key={s.label}>
              <b>{String(i + 1).padStart(2, '0')}</b> {s.label}: {s.title}
            </li>
          ))}
        </ol>
      </section>
    );
  }

  const current = STAGES[stage];
  return (
    <section className="journey-track" ref={trackRef} aria-label="From one chore to the whole home">
      <div className="journey-sticky">
        <div className={`journey-panel${ready ? ' is-ready' : ''}`}>
          <div className="journey-stage" ref={hostRef} />
          <svg className="journey-lines" ref={linesRef} aria-hidden="true" />
          <div className="journey-labels" ref={labelsRef} aria-hidden="true" />

          <div className="journey-copy">
            <span className="eyebrow">From one chore to the whole home</span>
            <h2 className="display">
              Every chore has
              <br />
              a story behind it.
            </h2>
          </div>

          <div className="journey-hud" aria-live="polite">
            <div className="journey-hud__label">
              <b>{String(stage + 1).padStart(2, '0')}</b>
              <span>{current.label}</span>
            </div>
            <div className="journey-hud__title" key={current.title}>
              {current.title}
            </div>
          </div>

          <div className={`journey-hint${started ? ' is-hidden' : ''}`} aria-hidden="true">
            Scroll to explore <i />
          </div>
          {!ready && <div className="journey-loader">Building the house…</div>}
          <div className="journey-rail">
            <div className="journey-rail__fill" ref={railRef} />
          </div>
        </div>
      </div>
    </section>
  );
}
