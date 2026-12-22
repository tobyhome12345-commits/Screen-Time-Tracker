import { UsageStats } from '../native/usage';

/** First run: switch on Usage access so the app can read Android's screen-time records. */
export function Setup({ onCheck }: { onCheck: () => void }) {
  return (
    <main className="screen">
      <div className="setup stagger">
        <h1>One switch to flip 📱</h1>
        <p className="muted">
          To see your screen time, this app needs <b>Usage access</b>. It reads the same records Android’s Digital Wellbeing uses. Everything stays on your phone.
        </p>
        <ol className="steps stagger">
          <li>Tap the button below.</li>
          <li>
            Find <b>Power Down</b> and switch <b>Permit usage access</b> on.
          </li>
          <li>Come back here. It loads by itself.</li>
        </ol>
        <button className="btn btn-primary btn-block" onClick={() => UsageStats.openUsageAccessSettings()}>
          Open Usage access settings
        </button>
        <button className="btn btn-soft btn-block" onClick={onCheck}>
          I’ve switched it on
        </button>
        <details className="help">
          <summary>The switch is greyed out or says “Restricted setting”</summary>
          <p>
            Android is extra careful with apps installed from a download. Open <b>App info</b>, tap the <b>⋮</b> menu (top right), choose <b>Allow restricted settings</b>
            , confirm, then try the button above again.
          </p>
          <button className="btn btn-soft btn-block" onClick={() => UsageStats.openAppInfo()}>
            Open App info
          </button>
        </details>
      </div>
    </main>
  );
}
