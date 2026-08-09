import { type ReactNode, useMemo, useState } from 'react';
import { Activity, ArrowRight, BarChart3, CalendarDays, Check, ChevronDown, CircleHelp, Goal, RotateCcw, Shield, Zap } from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePredictMatch } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();

type Team = {
  id: string;
  name: string;
  short: string;
  color: string;
  city: string;
};

const teams: Team[] = [
  { id: 'arsenal', name: 'Arsenal', short: 'ARS', color: '#e9575b', city: 'London' },
  { id: 'astonvilla', name: 'Aston Villa', short: 'AVL', color: '#8c72d0', city: 'Birmingham' },
  { id: 'bournemouth', name: 'Bournemouth', short: 'BOU', color: '#d94d58', city: 'Bournemouth' },
  { id: 'brentford', name: 'Brentford', short: 'BRE', color: '#e85a57', city: 'London' },
  { id: 'brighton', name: 'Brighton', short: 'BRI', color: '#5b9ddc', city: 'Brighton' },
  { id: 'burnley', name: 'Burnley', short: 'BUR', color: '#8a5a74', city: 'Burnley' },
  { id: 'chelsea', name: 'Chelsea', short: 'CHE', color: '#5d83e8', city: 'London' },
  { id: 'crystalpalace', name: 'Crystal Palace', short: 'CRY', color: '#5b78b7', city: 'London' },
  { id: 'everton', name: 'Everton', short: 'EVE', color: '#527bd1', city: 'Liverpool' },
  { id: 'fulham', name: 'Fulham', short: 'FUL', color: '#c4cad4', city: 'London' },
  { id: 'leeds', name: 'Leeds', short: 'LEE', color: '#dce4ef', city: 'Leeds' },
  { id: 'liverpool', name: 'Liverpool', short: 'LIV', color: '#dc5a62', city: 'Liverpool' },
  { id: 'mancity', name: 'Manchester City', short: 'MCI', color: '#70bce1', city: 'Manchester' },
  { id: 'manutd', name: 'Manchester United', short: 'MUN', color: '#e96a4c', city: 'Manchester' },
  { id: 'newcastle', name: 'Newcastle United', short: 'NEW', color: '#8994a4', city: 'Newcastle' },
  { id: 'nottinghamforest', name: 'Nottingham Forest', short: 'NFO', color: '#e05658', city: 'Nottingham' },
  { id: 'sunderland', name: 'Sunderland', short: 'SUN', color: '#e15b5f', city: 'Sunderland' },
  { id: 'tottenham', name: 'Tottenham Hotspur', short: 'TOT', color: '#d7dbe7', city: 'London' },
  { id: 'westham', name: 'West Ham', short: 'WHU', color: '#7b617c', city: 'London' },
  { id: 'wolves', name: 'Wolves', short: 'WOL', color: '#e0ad4f', city: 'Wolverhampton' },
];

type Prediction = {
  predictedResult: string;
  homeWinProbability: number;
  drawProbability: number;
  awayWinProbability: number;
};

function initials(team: Team | undefined) {
  return team?.short ?? '—';
}

function TeamMark({ team, large = false }: { team?: Team; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full border border-white/10 font-mono-ui font-bold ${
        large ? 'h-14 w-14 text-xs' : 'h-8 w-8 text-[9px]'
      }`}
      style={{ backgroundColor: team?.color ?? '#343952', color: team?.id === 'tottenham' ? '#202748' : '#fff' }}
    >
      {initials(team)}
    </span>
  );
}

function TeamSelect({
  label,
  value,
  onChange,
  blockedId,
  testId,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  blockedId?: string;
  testId: string;
}) {
  const selectedTeam = teams.find((team) => team.id === value);
  const availableTeams = teams.filter((team) => team.id !== blockedId || team.id === value);

  return (
    <div className="choice-card rounded-2xl border border-white/10 bg-[hsl(228_39%_15%)] p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <label htmlFor={testId} className="font-mono-ui text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(223_13%_67%)]">
          {label}
        </label>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[hsl(17_100%_69%)]">Required</span>
      </div>
      <div className="flex items-center gap-3">
        <TeamMark team={selectedTeam} />
        <div className="relative min-w-0 flex-1">
          <select
            id={testId}
            data-testid={testId}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="team-select pr-7 text-base font-semibold sm:text-lg"
            aria-label={label}
          >
            <option value="">Choose {label.toLowerCase()}</option>
            {availableTeams.map((team) => (
              <option key={team.id} value={team.id}>{team.name}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(223_13%_67%)]" />
        </div>
      </div>
      <p className="mt-3 text-xs text-[hsl(223_13%_67%)]">
        {selectedTeam ? `${selectedTeam.city} · Premier League` : 'Select a side to set the fixture'}
      </p>
    </div>
  );
}

function OutcomeRow({ label, value, color, delay, accent }: { label: string; value: number; color: string; delay: number; accent?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${accent ? 'border-[hsl(17_100%_69%/0.55)] bg-[hsl(17_100%_69%/0.08)]' : 'border-white/8 bg-white/[0.025]'}`}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <span className="text-sm font-semibold text-[hsl(39_31%_92%)]">{label}</span>
        <span data-testid={`text-probability-${label.toLowerCase().replaceAll(' ', '-')}`} className="font-mono-ui text-sm font-bold" style={{ color }}>{value}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="result-bar h-full rounded-full" style={{ width: `${value}%`, backgroundColor: color, animationDelay: `${delay}ms` }} />
      </div>
    </div>
  );
}

function Home() {
  const [homeId, setHomeId] = useState('');
  const [awayId, setAwayId] = useState('');
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [hasAttempted, setHasAttempted] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const predictMatch = usePredictMatch();

  const homeTeam = useMemo(() => teams.find((team) => team.id === homeId), [homeId]);
  const awayTeam = useMemo(() => teams.find((team) => team.id === awayId), [awayId]);
  const isReady = Boolean(homeTeam && awayTeam && homeId !== awayId);

  function handlePredict() {
    setHasAttempted(true);
    setRequestError(null);
    if (!isReady || !homeTeam || !awayTeam) return;

    predictMatch.mutate(
      { data: { homeTeam: homeTeam.name, awayTeam: awayTeam.name } },
      {
        onSuccess: (result) => setPrediction(result),
        onError: (error) => {
          setPrediction(null);
          setRequestError(error instanceof Error ? error.message : 'Prediction service unavailable');
        },
      },
    );
  }

  function handleReset() {
    setHomeId('');
    setAwayId('');
    setPrediction(null);
    setHasAttempted(false);
    setRequestError(null);
  }

  const leadingOutcome = prediction
    ? prediction.homeWinProbability >= prediction.awayWinProbability && prediction.homeWinProbability >= prediction.drawProbability
      ? `${homeTeam?.name} win`
      : prediction.awayWinProbability >= prediction.homeWinProbability && prediction.awayWinProbability >= prediction.drawProbability
        ? `${awayTeam?.name} win`
        : 'Draw'
    : '';

  return (
    <div className="app-shell min-h-[100dvh]">
      <div className="top-rule" />
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[hsl(17_100%_69%)] text-[hsl(229_42%_10%)]">
            <Goal className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <div>
            <p className="font-display text-xl tracking-wide text-[hsl(39_31%_92%)]">Matchday Desk</p>
            <p className="font-mono-ui text-[8px] uppercase tracking-[0.2em] text-[hsl(223_13%_67%)]">Prediction room / 01</p>
          </div>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-[hsl(72_91%_66%)] shadow-[0_0_0_3px_hsl(72_91%_66%/0.12)]" />
          <span className="font-mono-ui text-[9px] uppercase tracking-[0.16em] text-[hsl(223_13%_67%)]">Desk online</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-5 pb-12 pt-8 sm:px-8 sm:pt-14 lg:px-12 lg:pt-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(380px,0.95fr)] lg:items-start lg:gap-20">
          <section aria-labelledby="page-title">
            <div className="mb-7 flex items-center gap-3 font-mono-ui text-[10px] uppercase tracking-[0.22em] text-[hsl(17_100%_69%)]">
              <span className="h-px w-8 bg-[hsl(17_100%_69%)]" />
              Fixture selector
            </div>
            <h1 id="page-title" className="hero-title max-w-xl font-display text-[clamp(4.5rem,11vw,8.8rem)] text-[hsl(39_31%_92%)]">
              Make<br /><span className="text-[hsl(17_100%_69%)]">your call.</span>
            </h1>
            <p className="mt-7 max-w-md text-base leading-7 text-[hsl(223_13%_67%)] sm:text-lg">
              Pick the two sides. We’ll put a number on the feeling before kick-off.
            </p>

            <div className="mt-10 grid gap-3 sm:grid-cols-2">
              <TeamSelect label="Home team" value={homeId} onChange={(value) => { setHomeId(value); setPrediction(null); }} blockedId={awayId} testId="select-home-team" />
              <TeamSelect label="Away team" value={awayId} onChange={(value) => { setAwayId(value); setPrediction(null); }} blockedId={homeId} testId="select-away-team" />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[hsl(223_13%_67%)]">
              <span className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5 text-[hsl(17_100%_69%)]" /> Next matchday</span>
              <span className="flex items-center gap-2"><Shield className="h-3.5 w-3.5 text-[hsl(72_91%_66%)]" /> 8 teams in the desk</span>
            </div>

            <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <button
                type="button"
                data-testid="button-predict-match"
                onClick={handlePredict}
                disabled={!isReady || predictMatch.isPending}
                className="predict-button flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-[hsl(17_100%_69%)] px-7 font-display text-2xl tracking-wide text-[hsl(229_42%_10%)] disabled:cursor-not-allowed disabled:bg-[hsl(228_23%_25%)] disabled:text-[hsl(223_13%_67%)] sm:w-auto"
                aria-describedby={hasAttempted && !isReady ? 'form-error' : undefined}
              >
                {predictMatch.isPending ? 'Reading the fixture' : 'Predict match'} <ArrowRight className="h-5 w-5" />
              </button>
              {(homeTeam || awayTeam) && (
                <button type="button" data-testid="button-reset-match" onClick={handleReset} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[hsl(223_13%_67%)] transition-colors hover:text-[hsl(39_31%_92%)]">
                  <RotateCcw className="h-3.5 w-3.5" /> Clear fixture
                </button>
              )}
            </div>
            {hasAttempted && !isReady && (
              <p id="form-error" data-testid="status-form-error" className="mt-3 flex items-center gap-2 text-xs text-[hsl(17_100%_69%)]" role="alert">
                <CircleHelp className="h-3.5 w-3.5" /> Choose a different home and away team to continue.
              </p>
            )}
            {requestError && (
              <p id="request-error" data-testid="status-request-error" className="mt-3 flex items-center gap-2 text-xs text-[hsl(17_100%_69%)]" role="alert">
                <CircleHelp className="h-3.5 w-3.5" /> {requestError}
              </p>
            )}
          </section>

          <section aria-labelledby="prediction-title" className="lg:pt-16">
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[hsl(228_39%_14%)] p-5 shadow-[0_24px_70px_rgba(0,0,0,0.25)] sm:p-7">
              <div className="absolute right-0 top-0 h-36 w-36 translate-x-1/3 -translate-y-1/3 rounded-full border-[18px] border-[hsl(17_100%_69%/0.07)]" />
              <div className="relative">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="mb-3 flex items-center gap-2 font-mono-ui text-[9px] uppercase tracking-[0.2em] text-[hsl(223_13%_67%)]">
                      <Activity className="h-3.5 w-3.5 text-[hsl(72_91%_66%)]" /> Live read
                    </div>
                    <h2 id="prediction-title" className="font-display text-4xl tracking-wide text-[hsl(39_31%_92%)] sm:text-5xl">The desk says</h2>
                  </div>
                  <BarChart3 className="mt-1 h-5 w-5 text-[hsl(17_100%_69%)]" />
                </div>

                {prediction ? (
                  <div key={`${homeId}-${awayId}-${prediction.homeWinProbability}`} className="result-reveal">
                    <div className="my-7 flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                      <div className="min-w-0 flex-1 text-center">
                        <TeamMark team={homeTeam} large />
                        <p data-testid="text-result-home-team" className="mt-2 truncate text-sm font-semibold">{homeTeam?.name}</p>
                        <p className="mt-0.5 font-mono-ui text-[9px] uppercase tracking-widest text-[hsl(223_13%_67%)]">Home</p>
                      </div>
                      <span className="font-display text-2xl text-[hsl(223_13%_67%)]">VS</span>
                      <div className="min-w-0 flex-1 text-center">
                        <TeamMark team={awayTeam} large />
                        <p data-testid="text-result-away-team" className="mt-2 truncate text-sm font-semibold">{awayTeam?.name}</p>
                        <p className="mt-0.5 font-mono-ui text-[9px] uppercase tracking-widest text-[hsl(223_13%_67%)]">Away</p>
                      </div>
                    </div>
                    <div className="mb-5 rounded-xl bg-[hsl(72_91%_66%)] px-4 py-3 text-[hsl(229_42%_10%)]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 font-mono-ui text-[9px] font-bold uppercase tracking-[0.17em]"><Zap className="h-3.5 w-3.5" /> Top read</span>
                        <strong data-testid="text-leading-outcome" className="font-display text-2xl tracking-wide">{leadingOutcome}</strong>
                      </div>
                    </div>
                    <div className="space-y-2.5" aria-label="Match outcome probabilities">
                      <OutcomeRow label={`${homeTeam?.name} win`} value={prediction.homeWinProbability} color="hsl(17 100% 69%)" delay={0} accent={prediction.homeWinProbability >= prediction.awayWinProbability && prediction.homeWinProbability >= prediction.drawProbability} />
                      <OutcomeRow label="Draw" value={prediction.drawProbability} color="hsl(72 91% 66%)" delay={70} accent={prediction.drawProbability >= prediction.homeWinProbability && prediction.drawProbability >= prediction.awayWinProbability} />
                      <OutcomeRow label={`${awayTeam?.name} win`} value={prediction.awayWinProbability} color="hsl(153 61% 63%)" delay={140} accent={prediction.awayWinProbability >= prediction.homeWinProbability && prediction.awayWinProbability >= prediction.drawProbability} />
                    </div>
                    <p data-testid="text-prediction-disclaimer" className="mt-5 text-center font-mono-ui text-[9px] uppercase tracking-[0.14em] text-[hsl(223_13%_67%)]">Placeholder read · for the matchday conversation</p>
                  </div>
                ) : (
                  <div data-testid="empty-prediction-state" className="flex min-h-[360px] flex-col items-center justify-center border-t border-white/8 py-10 text-center">
                    <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-[hsl(17_100%_69%/0.5)] text-[hsl(17_100%_69%)]">
                      <Goal className="h-7 w-7" strokeWidth={1.5} />
                    </div>
                    <p className="font-display text-3xl tracking-wide text-[hsl(39_31%_92%)]">Ready when you are</p>
                    <p className="mt-2 max-w-[240px] text-sm leading-6 text-[hsl(223_13%_67%)]">Set the fixture on the left and the numbers will take the pitch here.</p>
                    <div className="mt-7 flex items-center gap-2 font-mono-ui text-[9px] uppercase tracking-[0.17em] text-[hsl(223_13%_67%)]"><span className="h-1.5 w-1.5 rounded-full bg-[hsl(17_100%_69%)]" /> Awaiting fixture</div>
                  </div>
                )}
              </div>
            </div>
            <p className="mt-4 flex items-center justify-center gap-2 text-center font-mono-ui text-[9px] uppercase tracking-[0.14em] text-[hsl(223_13%_67%)]"><Check className="h-3 w-3 text-[hsl(72_91%_66%)]" /> No login · no noise · just the call</p>
          </section>
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-7xl flex-col gap-3 border-t border-white/8 px-5 py-6 text-[10px] text-[hsl(223_13%_67%)] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
        <span className="font-mono-ui uppercase tracking-[0.16em]">Matchday Desk <span className="mx-1 text-[hsl(17_100%_69%)]">/</span> Make the call</span>
        <span>Probabilities are illustrative placeholders, not betting advice.</span>
      </footer>
    </div>
  );
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;