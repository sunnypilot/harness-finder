import type { ReactNode } from 'react';
import type { State, Action } from './types';
import { getHarnessOptions, resolveHarness } from './resolveHarness';
import { compareVehicles } from './compareVehicles';
import {
  AlsoListed, ElsewhereHeading, ListDate, MarketNote, NoMatchHeading, OtherHarnesses, RecheckButton, SearchField,
  useVehicleCatalog, useVehicleSearch, VehicleList, type Comparison,
} from './VehicleSearch';
import { CommunityHelp, communityUrl, PinSwapGuide, PinSwapLink, ReportLink } from './CommunityLinks';
import Disclosure from './Disclosure';
import RedoButton from './RedoButton';
import WiringDiagram, { hasOptionalWire, WireCount, WireKey } from './WiringDiagram';
import { usePlugViewer, ViewSwitch } from './PlugViewer';

type Options = NonNullable<ReturnType<typeof getHarnessOptions>>;
type Connector = Options['base'];
type Dispatch = React.Dispatch<Action>;

export default function StepResult({ state, dispatch }: { state: State; dispatch: Dispatch }) {
  const options = getHarnessOptions(state);
  const connector = resolveHarness(state);
  if (options?.group.hdaDependent && state.selections.hdaLevel === 'unsure') {
    return <UnsureResult options={options} dispatch={dispatch} />;
  }
  if (!options || !connector) {
    return (
      <div className="step-content">
        <h2 className="step-heading">We couldn’t find a match</h2>
        <div className="help-actions">
          <RedoButton onClick={() => dispatch({ type: 'CHECK_PLUG', payload: null })}>Find the LKAS unit</RedoButton>
          <CommunityHelp />
        </div>
      </div>
    );
  }
  return <ConfirmedResult options={options} connector={connector} hdaLevel={state.selections.hdaLevel} dispatch={dispatch} />;
}

// The plug, wiring and HDA answer settle the harness. The search only checks whether a car agrees.
function ConfirmedResult({ options, connector, hdaLevel, dispatch }: {
  options: Options; connector: Connector; hdaLevel: State['selections']['hdaLevel']; dispatch: Dispatch;
}) {
  const { group, base, hda2 } = options;
  const catalog = useVehicleCatalog();
  const { query, busy, field } = useVehicleSearch();
  const result = compareVehicles(options, catalog, query, connector.letter);
  const { primary, secondary, searching, named, elsewhere, regional } = result;
  const examples = catalog.examples[connector.letter];

  // S and T aren’t sold. Their base adapter is, and its CAN pairs can be swapped.
  const converted = !connector.exists;
  const sold = converted ? base : connector;
  // The wire pattern is known, but no HDA2 car is listed with it.
  const unlistedHDA2 = hdaLevel === 'HDA2' && !hda2;
  // The purchase comes last when it may need a pin swap, so people read about that first.
  const maySwap = converted || unlistedHDA2;
  const purchase = <PurchaseOptions buyLetter={sold.letter} />;
  // The other adapter of a pair that are both sold and can be converted either way.
  const alternate = options.canSwap && !converted ? (connector.hda2 ? base : hda2) : undefined;

  const isBase = connector.letter === base.letter;
  const pair = isBase ? hda2 : base;
  const [listed, paired] = isBase ? [primary, secondary] : [secondary, primary];
  // The car is listed, but with the other answer to the HDA question.
  const wrongHDA = searching && named && !listed.length;
  const noMatch = searching && !listed.length && !wrongHDA;
  const listedWithoutHDA2 = unlistedHDA2 && searching && named && listed.length > 0;
  const checkHDA = wrongHDA || listedWithoutHDA2;
  const changeHDA = () => dispatch({ type: 'GO_TO_STEP', step: 7 });
  const recheck = (step: 4 | 6) => dispatch({ type: 'RECHECK', step });

  return (
    <div className="step-content">
      <h2 className="result-harness-name">{maySwap && 'Buy '}Hyundai {sold.letter}</h2>
      {converted && (
        <p className="step-hint">⚠️&nbsp;You need <strong>Hyundai&nbsp;{connector.letter}</strong>, but comma doesn’t sell it. Convert Hyundai&nbsp;{sold.letter} with a <PinSwapLink />.</p>
      )}
      {unlistedHDA2 && (
        <p className="step-hint">No HDA2 car is listed with this wire pattern. Yours may need a <PinSwapLink />. Please <ReportLink letter={sold.letter} />.</p>
      )}
      {!maySwap && purchase}
      {converted && <PinSwapGuide heading={`Converting ${sold.letter} to ${connector.letter} wiring`} />}
      {unlistedHDA2 && <PinSwapGuide />}
      {!group.hdaDependent && (
        <p className="market-note">
          Some regions swap the CAN pairs. If your wiring differs, check the{' '}
          <a href="https://community.sunnypilot.ai/t/which-harness-do-i-need-for-my-hyundai-kia-or-genesis-vehicle/1088" target="_blank" rel="noopener noreferrer">community guide</a>.
        </p>
      )}

      <div className="vehicle-check">
        {isBase && <MarketNote entry={catalog.marketNotes[connector.letter]} />}
        <SearchField {...field} example={result.searchExample} />
        <div aria-live="polite" aria-atomic="true" aria-busy={busy}>
          {/* The key makes screen readers announce the same answer for a different car. */}
          {searching && (
            <div key={query}>
              {listed.length && !named ? <p className="step-hint">Add the model to check your car.</p> : listed.length ? (
                <>
                  <h3 className="step-heading listed">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.6"
                      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4.5 12.5 5 5 10-11" /></svg>
                    Listed under Hyundai&nbsp;{connector.letter}
                  </h3>
                  {listedWithoutHDA2 && <p className="step-hint">It’s listed with HDA1 or no HDA.</p>}
                  <AlsoListed result={result} />
                </>
              ) : wrongHDA ? (
                <>
                  <h3 className="step-heading">That car is listed under Hyundai&nbsp;{pair?.letter}</h3>
                  {!regional && <p className="step-hint">{isBase ? 'It’s listed with HDA2.' : 'It’s listed with HDA1 or no HDA.'}</p>}
                  <AlsoListed result={result} />
                </>
              ) : elsewhere.length ? <ElsewhereHeading result={result} as="h3" /> : <NoMatchHeading result={result} query={query} as="h3" />}
            </div>
          )}
        </div>
        {searching && (listed.length > 0 || wrongHDA) && (
          <VehicleList key={query} letter={wrongHDA ? pair!.letter : connector.letter} rows={wrongHDA ? paired : listed} compact />
        )}
        {elsewhere.length > 0 && (
          <div className="harness-cards" key={query}>
            <OtherHarnesses elsewhere={elsewhere} />
          </div>
        )}
        {/* The current lists can drop a harness's only car. */}
        {examples && (
          <div hidden={searching}>
            <Disclosure summary="Vehicle examples">
              <VehicleList letter={connector.letter} rows={examples} />
              <ListDate date={catalog.updated} />
            </Disclosure>
          </div>
        )}
        {searching && (!noMatch || elsewhere.length > 0) && <ListDate date={catalog.updated} />}
        {elsewhere.length > 0 && <RecheckButton elsewhere={elsewhere} onRecheck={recheck} />}
        {checkHDA && <button type="button" className="search-action" onClick={changeHDA}>Change HDA answer</button>}
        <div className="help-actions">
          {unlistedHDA2 && !elsewhere.length && <RedoButton onClick={() => recheck(6)}>Check the wiring again</RedoButton>}
          {group.hdaDependent && !checkHDA && !elsewhere.length && <RedoButton onClick={changeHDA}>Change HDA answer</RedoButton>}
          {noMatch && <CommunityHelp />}
        </div>
      </div>

      {elsewhere.length > 0 && <PickedPlugHeading />}
      <MatchedWiring housing={options.housing} letter={base.letter}>
        {!converted && connector.notes && <p className="result-note">{connector.notes}</p>}
        {sold.wiringDiagramUrl && (
          <a className="result-pdf" href={sold.wiringDiagramUrl} target="_blank" rel="noopener noreferrer">
            {converted ? `Hyundai ${sold.letter} wiring before conversion (PDF)` : 'Wiring diagram (PDF)'}
          </a>
        )}
      </MatchedWiring>
      <p className="step-hint result-disclaimer">
        Verify the plug and wiring before buying.
        {alternate && <span>Need Hyundai&nbsp;{alternate.letter}? See the <PinSwapLink />.</span>}
      </p>
      {maySwap && purchase}
    </div>
  );
}

// “Not sure” about HDA2 leaves two layouts with the same wire pattern. The search can narrow them down.
function UnsureResult({ options, dispatch }: { options: Options; dispatch: Dispatch }) {
  const catalog = useVehicleCatalog();
  const { query, busy, field } = useVehicleSearch();
  const result = compareVehicles(options, catalog, query);
  const { base, hda2, primary, secondary, preferred, noMatch, named, elsewhere, marketNote } = result;
  // A car outside this pair is either listed under another harness or not listed at all.
  const listedElsewhere = elsewhere.length > 0;
  const unlisted = noMatch && !listedElsewhere;
  const recheck = (step: 4 | 6) => dispatch({ type: 'RECHECK', step });

  return (
    <div className="step-content">
      <div className="hda-comparison" role="region" aria-label="Compare vehicle wiring">
        <SearchField {...field} example={result.searchExample} />
        <div className="search-advice" aria-live="polite" aria-atomic="true" aria-busy={busy}>
          <Advice key={query} result={result} query={query} />
          {result.searching && !noMatch && !named && <p className="step-hint">Add the model to check your car.</p>}
        </div>
        {listedElsewhere && <MarketNote entry={marketNote} />}
        {!unlisted && (
          <>
            <div className="harness-cards" key={query}>
              {primary.length > 0 && <Candidate harness={base} rows={primary} preferred={preferred === base} />}
              {hda2 && secondary.length > 0 && <Candidate harness={hda2} rows={secondary} preferred={preferred === hda2} />}
              <OtherHarnesses elsewhere={elsewhere} />
            </div>
            <ListDate date={catalog.updated} />
          </>
        )}
        {!listedElsewhere && <MarketNote entry={marketNote} />}
        {listedElsewhere && <RecheckButton elsewhere={elsewhere} onRecheck={recheck} />}
        {unlisted && (
          <a className="search-action" href={communityUrl} target="_blank" rel="noopener noreferrer">
            Check with the sunnypilot forum ↗
          </a>
        )}
        <div className="help-actions">
          {unlisted && <RedoButton onClick={() => recheck(6)}>Check the wiring again</RedoButton>}
          {!listedElsewhere && <RedoButton onClick={() => dispatch({ type: 'GO_TO_STEP', step: 7 })}>Change HDA answer</RedoButton>}
          {!unlisted && <CommunityHelp />}
        </div>
        {preferred && (!named || result.both || !preferred.exists) && <PinSwapGuide />}
      </div>
      {listedElsewhere && <PickedPlugHeading />}
      <MatchedWiring housing={options.housing} letter={base.letter} />
      {result.buyLetter && <PurchaseOptions buyLetter={result.buyLetter} tentative />}
    </div>
  );
}

// What to buy while the HDA level is unknown. The base adapter is the safer choice wherever it can be converted.
function Advice({ result, query }: { result: Comparison; query: string }) {
  const { base, hda2, preferred, both, noMatch, named, elsewhere } = result;
  if (elsewhere.length) return <ElsewhereHeading result={result} />;
  if (noMatch) return (
    <>
      <NoMatchHeading result={result} query={query} />
      <p className="step-hint">
        {hda2
          ? <>Hyundai&nbsp;{base.letter} and {hda2.letter} share this wire pattern. We’d lean toward <strong>Hyundai&nbsp;{base.letter}</strong> because it can be converted to {hda2.letter} wiring.</>
          : <>We’d lean toward <strong>Hyundai&nbsp;{base.letter}</strong>. <SwapAndReport letter={base.letter} /></>}
      </p>
    </>
  );
  // Only for a pair without a documented pin swap. Every pair in connector-groups.json has one today.
  if (!preferred) return (
    <>
      <h2 className="step-heading">Two possible wiring layouts</h2>
      <p className="step-hint">Compare these examples with your model year, trim and market.</p>
    </>
  );
  if (named && !both && preferred.exists) return (
    <>
      <h2 className="step-heading">We’d lean toward Hyundai&nbsp;{preferred.letter}</h2>
      {result.alsoListed.length > 0 ? <AlsoListed result={result} />
        : <p className="step-hint">Only {preferred.letter}&nbsp;wiring is listed for this search.</p>}
    </>
  );
  if (!hda2) return (
    <>
      <h2 className="step-heading">We’d lean toward Hyundai&nbsp;{base.letter}</h2>
      <p className="step-hint">
        No HDA2 car is listed with this wire pattern. <SwapAndReport letter={base.letter} />
      </p>
    </>
  );
  if (!hda2.exists) return (
    <>
      <h2 className="step-heading">
        {preferred === hda2 ? <>We’d lean toward Hyundai&nbsp;{hda2.letter} wiring</> : <>Buy Hyundai&nbsp;{base.letter} for either layout</>}
      </h2>
      <p className="step-hint">
        {preferred === hda2
          ? <>⚠️&nbsp;<strong>Hyundai&nbsp;{hda2.letter}</strong> isn’t sold by comma. If you confirm {hda2.letter}&nbsp;wiring, buy Hyundai&nbsp;{base.letter} and use a <PinSwapLink />.</>
          : <>⚠️&nbsp;<strong>Hyundai&nbsp;{hda2.letter}</strong> isn’t sold by comma. You only need a <PinSwapLink /> if your car uses {hda2.letter}&nbsp;wiring.</>}
      </p>
    </>
  );
  return (
    <>
      <h2 className="step-heading">{both ? 'Both layouts match' : <>We’d lean toward Hyundai&nbsp;{preferred.letter}</>}</h2>
      <p className="step-hint">
        {both
          ? <>Hyundai&nbsp;{base.letter} converts to {hda2.letter} with a reversible <PinSwapLink />.</>
          : <>If you’re comfortable with a little DIY, you can convert Hyundai&nbsp;{base.letter} to Hyundai&nbsp;{hda2.letter} with a reversible <PinSwapLink />.</>}
      </p>
    </>
  );
}

function SwapAndReport({ letter }: { letter: string }) {
  return <>If yours has HDA2, it may need a <PinSwapLink />, so please <ReportLink letter={letter} />.</>;
}

function Candidate({ harness, rows, preferred }: { harness: Connector; rows: Comparison['primary']; preferred: boolean }) {
  return (
    <section className={preferred ? 'harness-card preferred' : 'harness-card'}>
      <p>{harness.hda2 ? 'HDA2' : 'HDA1 or no HDA'}</p>
      <h3>Hyundai {harness.letter}</h3>
      <VehicleList letter={harness.letter} rows={rows} compact />
    </section>
  );
}

// Shown above the wiring when the search results name another plug, so the two aren’t confused.
function PickedPlugHeading() {
  return <h3 className="picked-plug">The plug you picked</h3>;
}

function MatchedWiring({ housing, letter, children }: { housing: string; letter: string; children?: ReactNode }) {
  const viewer = usePlugViewer();
  return (
    <div className="result-card">
      <ViewSwitch viewer={viewer} />
      <WiringDiagram housing={housing} letter={letter} viewer={viewer} />
      <WireCount letter={letter} />
      <WireKey optional={hasOptionalWire(letter)} />
      {children}
    </div>
  );
}

function PurchaseOptions({ buyLetter, tentative }: { buyLetter: string; tentative?: boolean }) {
  const harness = encodeURIComponent(`Hyundai ${buyLetter}`);
  return (
    <div className="result-cta">
      {tentative && <p>Confirm your wiring, trim and market before buying.</p>}
      <p className="referral-tag">Referral link · comma four only</p>
      <a
        href={`https://comma.ai/shop/comma-four?ref=SUNNYPILOT&harness=${harness}`}
        target="_blank"
        rel="noopener noreferrer"
        className="result-buy-link"
      >
        <span>Buy comma four + Hyundai&nbsp;{buyLetter} harness</span>
      </a>
      <p className="referral-disclosure">New customer referrals fund GPUs&nbsp;and&nbsp;RAM to train our own driving models.</p>
      <div className="purchase-alternatives">
        <span>Already have a comma device?{' '}
          <a href={`https://comma.ai/shop/car-harness?harness=${harness}`} target="_blank" rel="noopener noreferrer">Harness only</a>
        </span>
        <span>Trading one in?{' '}
          <a href={`https://comma.ai/shop/comma-four?harness=${harness}`} target="_blank" rel="noopener noreferrer">Buy without our referral</a>
        </span>
      </div>
    </div>
  );
}
