import { MODULES } from '../scanner/modules.js';
import { notify } from './notifications.js';
import { planOf } from './plans.js';
import { startScan } from './scans.js';
import { retryLater, setMonitor, takeDueTargets } from './targets.js';
import { deliverDue } from './webhooks.js';

/** Starts every scheduled check that is due. Exported separately so tests can call it. */
export function runDueChecks() {
  for (const target of takeDueTargets()) {
    if (target.expired) {
      notify(target.user_id, null, 'warning', `Monitoring paused for ${target.host}`, 'Ownership was verified more than 90 days ago. Verify it again to continue.');
      continue;
    }
    const plan = planOf(target.user_id);
    if (!plan.monitoring.includes(target.monitor)) {
      setMonitor(target.user_id, target.id, 'off');
      notify(target.user_id, null, 'warning', `Monitoring paused for ${target.host}`, `The ${plan.name} plan does not include ${target.monitor} monitoring.`);
      continue;
    }
    try {
      // Rate probing is left out: it is not useful to repeat it automatically.
      const modules = MODULES.map((m) => m.id).filter((id) => id !== 'rate');
      startScan(target.user_id, { target: target.host, modules, source: 'monitor' });
    } catch (e) {
      if (e.code === 'scan_running') retryLater(target.id);
      else notify(target.user_id, null, 'warning', `${target.host} could not be checked`, e.message);
    }
  }
}

export function startMonitor() {
  const timer = setInterval(() => {
    try { runDueChecks(); } catch (e) { console.error('Monitor failed', e); }
    deliverDue().catch((e) => console.error('Webhooks failed', e));
  }, 60_000);
  timer.unref();
}
