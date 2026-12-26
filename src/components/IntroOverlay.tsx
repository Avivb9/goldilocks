import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { NEW_PROJECT } from '../logic/project';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useStore } from '../store/useStore';
import { Button, Modal } from './ui';

const STEPS = [
  { title: 'Ask', body: `Send a one-minute survey with four price questions, or upload answers you already have. Aim for ${MIN_ANSWERS} people who could really buy.` },
  { title: 'Range', body: 'See the prices buyers accept, and the one where the fewest object.' },
  { title: 'Packages', body: 'Optional. Try your own plans at other prices, on the buyers who answered, and save the ones worth comparing.' },
  { title: 'Recommendation', body: 'One page to share: the price, the reason, the risk and how to test it.' },
];

/** The four stages in one view. Opened from the user menu or search, never by itself. */
export function IntroOverlay() {
  const open = useStore((s) => s.introOpen);
  const setOpen = useStore((s) => s.setIntroOpen);
  const navigate = useNavigate();
  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };
  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      width="max-w-xl"
      title="How a pricing project works"
      footer={
        <>
          <Button onClick={() => go('/example')}>See a finished example</Button>
          <Button variant="primary" iconRight={<ArrowRight size={15} />} onClick={() => go(NEW_PROJECT)}>
            Start a project
          </Button>
        </>
      }
    >
      <ol className="border-b border-line">
        {STEPS.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-2 border-t border-line py-3.5">
            <span aria-hidden className="text-[16px] font-semibold tabular">
              {i + 1}
            </span>
            <div>
              <h3 className="text-[16px] font-semibold">{s.title}</h3>
              <p className="mt-0.5 text-[15px] leading-relaxed text-ink-2">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </Modal>
  );
}
