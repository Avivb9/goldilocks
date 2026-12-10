import clsx from 'clsx';
import { ArrowRight, Check } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { TRIAL_DAYS, planById } from '../data/pricing';
import { Logo } from '../components/Logo';
import { useOnboarding } from '../store/onboarding';
import { useStore } from '../store/useStore';

const ROLES = ['Product marketing', 'Product management', 'Founder or CEO', 'Revenue or sales ops', 'Something else'];
const GOALS = [
  { id: 'new', label: 'Pricing something new', hint: 'A new product, plan or add-on' },
  { id: 'raise', label: 'Changing an existing price', hint: 'Raise, lower or restructure' },
  { id: 'package', label: 'Repackaging tiers', hint: 'Move features or seats between plans' },
  { id: 'learn', label: 'Learning the method', hint: 'Just exploring for now' },
];

export function StartPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const plan = planById(params.get('plan')) ?? planById('free')!;
  const isTrial = !!plan.trial;
  const setSignup = useOnboarding((s) => s.setSignup);
  const setWelcomed = useOnboarding((s) => s.setWelcomed);
  const updateSettings = useStore((s) => s.updateSettings);
  const setIntroOpen = useStore((s) => s.setIntroOpen);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState(ROLES[0]);
  const [goal, setGoal] = useState('new');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    document.title = isTrial ? `Start your ${plan.name} trial | Goldilocks` : 'Start free | Goldilocks';
  }, [isTrial, plan.name]);

  const nameError = touched && !name.trim() ? 'Add your name so memos are signed correctly.' : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!name.trim()) return;
    setSignup({ name: name.trim(), company: company.trim(), role, goal, plan: plan.id, startedAt: new Date().toISOString() });
    updateSettings('profile', { name: name.trim(), title: role });
    setWelcomed(false);
    setIntroOpen(true);
    navigate('/studies');
  };

  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="flex flex-col bg-brand-900 px-6 py-8 text-white md:px-12 md:py-10">
        <Link to="/" aria-label="Goldilocks home">
          <Logo inverse />
        </Link>
        <div className="my-auto py-12">
          <h1 className="max-w-[14ch] font-display text-[clamp(38px,4.4vw,60px)] leading-[1.0]">Open your catalogue.</h1>
          <p className="mt-5 max-w-[40ch] text-[16px] leading-relaxed text-brand-100">
            {isTrial ? `${TRIAL_DAYS} days of ${plan.name}, free. No card.` : 'Free, no card.'} You’ll land in a sample workspace with a finished
            study, so you can learn the method on real numbers before you run your own.
          </p>
          <div className="mt-6 max-w-[40ch] border-y border-white/15 py-4">
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-serif text-[13px] text-brand-200 italic">Your plan</span>
              <Link to="/pricing" className="text-[13px] text-brand-200 underline underline-offset-2 hover:text-white">
                Change plan
              </Link>
            </div>
            <div className="mt-1 font-display text-[26px] leading-tight text-gilt-bright">
              {plan.name}
              {isTrial ? ' trial' : ''}
            </div>
            <div className="mt-1 text-[13.5px] text-brand-100">
              {isTrial
                ? `Then $${plan.price} ${plan.unit}, only if you choose to stay. Nothing is charged automatically.`
                : 'Free for as long as you like. Upgrade when you field your own study.'}
            </div>
          </div>
          <ol className="mt-8 space-y-3 text-[15px]">
            {['Tell us who you are', 'Walk the sample: study, lab, memo', 'Launch your own study'].map((s, i) => (
              <li key={s} className="flex items-center gap-3">
                <span
                  className={clsx(
                    'flex h-6 w-6 items-center justify-center rounded-full font-serif text-[13px]',
                    i === 0 ? 'bg-gilt text-brand-950' : 'ring-1 ring-white/30 text-brand-200',
                  )}
                >
                  {i + 1}
                </span>
                <span className={i === 0 ? 'text-white' : 'text-brand-200'}>{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="text-[12.5px] text-brand-300">Everything you enter stays in this browser.</p>
      </aside>

      <main className="flex items-center px-6 py-12 md:px-16">
        <form onSubmit={submit} className="w-full max-w-[480px]" noValidate>
          <h2 className="font-display text-[30px] leading-tight text-brand-900">A few details</h2>
          <p className="mt-2 text-[14.5px] text-muted">We use these to sign your memos and suggest where to start.</p>

          <div className="mt-8 space-y-5">
            <div>
              <label htmlFor="name" className="text-[13.5px] font-semibold text-ink">
                Your name
              </label>
              <input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setTouched(true)}
                autoComplete="name"
                aria-invalid={!!nameError}
                aria-describedby={nameError ? 'name-err' : undefined}
                className={clsx(
                  'mt-1.5 h-11 w-full rounded-[3px] border bg-surface px-3 text-[15px] outline-none focus:border-brand-600 focus:ring-3 focus:ring-brand-100',
                  nameError ? 'border-[#c0392b]' : 'border-line-strong',
                )}
                placeholder="Maya Chen"
              />
              {nameError && (
                <p id="name-err" className="mt-1.5 text-[13px] text-[#a8261b]">
                  {nameError}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="company" className="text-[13.5px] font-semibold text-ink">
                Company <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                autoComplete="organization"
                className="mt-1.5 h-11 w-full rounded-[3px] border border-line-strong bg-surface px-3 text-[15px] outline-none focus:border-brand-600 focus:ring-3 focus:ring-brand-100"
              />
            </div>
            <div>
              <label htmlFor="role" className="text-[13.5px] font-semibold text-ink">
                Your role
              </label>
              <select
                id="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-[3px] border border-line-strong bg-surface px-3 text-[15px] outline-none focus:border-brand-600 focus:ring-3 focus:ring-brand-100"
              >
                {ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
            <fieldset>
              <legend className="text-[13.5px] font-semibold text-ink">What brings you here?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {GOALS.map((g) => (
                  <label
                    key={g.id}
                    className={clsx(
                      'press relative cursor-pointer rounded-[3px] border p-3 transition-colors',
                      goal === g.id ? 'border-brand-800 bg-brand-50' : 'border-line-strong hover:border-brand-300',
                    )}
                  >
                    <input type="radio" name="goal" value={g.id} checked={goal === g.id} onChange={() => setGoal(g.id)} className="sr-only" />
                    <span className="block pr-5 text-[14px] font-semibold text-ink">{g.label}</span>
                    <span className="block text-[12.5px] text-muted">{g.hint}</span>
                    {goal === g.id && <Check size={15} className="absolute top-3 right-3 text-brand-800" strokeWidth={2.5} aria-hidden />}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <button
            type="submit"
            className="press mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-gilt text-[15.5px] font-semibold text-brand-950 shadow-[0_1px_2px_rgba(138,100,20,0.35)] hover:bg-gilt-bright"
          >
            {isTrial ? `Start my ${plan.name} trial` : 'Open my workspace'} <ArrowRight size={16} />
          </button>
          <p className="mt-3 text-center text-[13px] text-muted">No card needed. Cancel anytime.</p>
          <p className="mt-4 text-center text-[13px] text-muted">
            Already have one?{' '}
            <Link to="/studies" className="font-semibold text-brand-800 underline">
              Go to your studies
            </Link>
          </p>
        </form>
      </main>
    </div>
  );
}
