import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, X } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { GUIDE, useOnboarding } from '../store/onboarding';
import { useStore } from '../store/useStore';
import { LogoMark } from './Logo';

/** Kept for callers that ask whether the welcome has been seen. */
export function introDismissed(): boolean {
  return useOnboarding.getState().welcomed;
}

/**
 * First-run welcome. Opens once inside the app (or from "About Goldilocks"),
 * names the four-step method and sends the user straight into step one.
 */
export function IntroOverlay() {
  const open = useStore((s) => s.introOpen);
  const setOpen = useStore((s) => s.setIntroOpen);
  const signup = useOnboarding((s) => s.signup);
  const setWelcomed = useOnboarding((s) => s.setWelcomed);
  const navigate = useNavigate();
  const close = () => {
    setWelcomed(true);
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const first = signup?.name?.split(' ')[0];

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-6 no-print" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
          <motion.div
            className="absolute inset-0 bg-brand-950/55"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            onClick={close}
          />
          <motion.div
            className="relative w-full max-w-[720px] overflow-hidden rounded-t-[8px] bg-surface shadow-pop sm:rounded-[6px]"
            initial={{ opacity: 0, transform: 'translateY(16px) scale(0.98)' }}
            animate={{ opacity: 1, transform: 'translateY(0px) scale(1)' }}
            exit={{ opacity: 0, transform: 'translateY(8px) scale(0.99)', transition: { duration: 0.15 } }}
            transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
          >
            <div className="flex items-center justify-between bg-brand-900 px-6 py-4 text-white sm:px-8">
              <div className="flex items-center gap-3">
                <LogoMark inverse size={30} />
                <span className="font-serif text-[13px] text-brand-200 italic">Sample catalogue · Tidepool</span>
              </div>
              <button onClick={close} aria-label="Close welcome" className="press rounded-[3px] p-1.5 text-brand-200 hover:bg-white/10 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="px-6 pt-7 pb-6 sm:px-8">
              <h2 id="welcome-title" className="font-display text-[34px] leading-[1.05] text-brand-900 [text-wrap:balance]">
                {first ? `${first}, your sample catalogue is open.` : 'Your sample catalogue is open.'}
              </h2>
              <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-muted">
                Goldilocks takes a pricing question from survey to signed-off memo. We loaded a sample company, Tidepool, with a finished study
                so you can see every step with real numbers before you run your own. About six minutes.
              </p>

              <ol className="mt-6 grid gap-px overflow-hidden rounded-[4px] border border-line bg-line sm:grid-cols-4">
                {GUIDE.map((g, i) => (
                  <li key={g.id} className="bg-surface p-4">
                    <div className="font-display text-[30px] leading-none text-gilt-deep">{i + 1}</div>
                    <div className="mt-2 text-[14px] font-semibold text-ink">{g.title}</div>
                    <p className="mt-1 text-[12.5px] leading-snug text-muted">{g.body}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex flex-col-reverse items-stretch gap-2 border-t border-line bg-canvas px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <button onClick={close} className="press rounded-[3px] px-3 py-2 text-[13.5px] font-medium text-muted hover:text-ink">
                I'll explore on my own
              </button>
              <button
                onClick={() => {
                  close();
                  navigate(GUIDE[0].href);
                }}
                className="press inline-flex items-center justify-center gap-2 rounded-[3px] bg-gilt px-5 py-2.5 text-[14.5px] font-semibold text-brand-950 shadow-[0_1px_2px_rgba(138,100,20,0.35)] hover:bg-gilt-bright"
              >
                Start with step 1 <ArrowRight size={16} />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
