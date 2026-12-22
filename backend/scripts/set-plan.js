/** npm run plan -- customer@example.com pro 30     (days are optional) */
import { setPlan } from '../src/services/plans.js';
import { findByEmail } from '../src/services/users.js';

const [email, plan, days] = process.argv.slice(2);
if (!email || !plan) {
  console.error('Usage: npm run plan -- <email> <free|pro|business> [days]');
  process.exit(1);
}
const user = findByEmail(email);
if (!user) {
  console.error(`No account with the email ${email}.`);
  process.exit(1);
}
const until = setPlan(user.id, plan, Number(days) || null);
console.log(`${email} is now on the ${plan} plan${until ? ` until ${until.slice(0, 10)}` : ''}.`);
