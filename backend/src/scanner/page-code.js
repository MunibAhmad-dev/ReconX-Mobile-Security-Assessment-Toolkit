/** Looks for things that should never be sent to a browser. Pure: no requests. */
const SECRETS = [
  // id, name, pattern, severity
  ['private-key', 'Private key', /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/, 'critical'],
  ['aws', 'AWS access key ID', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, 'high'],
  ['stripe', 'Stripe live key', /\b[sr]k_live_[A-Za-z0-9]{16,}/, 'critical'],
  ['github', 'GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{50,})/, 'critical'],
  ['slack', 'Slack token', /\bxox[abeprs]-[A-Za-z0-9-]{20,}/, 'critical'],
  ['slack-webhook', 'Slack webhook address', /hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]{20,}/, 'high'],
  ['sendgrid', 'SendGrid key', /\bSG\.[\w-]{22}\.[\w-]{43}/, 'critical'],
  ['ai', 'AI provider key', /\bsk-(?:ant|proj)-[\w-]{30,}/, 'critical'],
  ['npm', 'npm token', /\bnpm_[A-Za-z0-9]{36}\b/, 'critical'],
  ['database', 'Database address with password', /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s:@/"'`<>{}$]+:[^\s@/"'`<>{}$]+@[\w.-]+/, 'critical'],
];
const GOOGLE_KEY = /\bAIza[\w-]{35}\b/;

export function inspectPageCode({ url, body }, scripts) {
  const findings = [];
  const files = [{ url, path: new URL(url).pathname, body }, ...scripts];
  const where = (pattern) => files.filter((f) => pattern.test(f.body)).map((f) => f.path);

  let secrets = 0;
  for (const [key, name, pattern, severity] of SECRETS) {
    const paths = where(pattern);
    if (!paths.length) continue;
    secrets++;
    // Only the type and the file are kept, never the secret itself.
    findings.push({ rule: 'secret-exposed', key, severity, title: `${name} in public code`, affected: paths[0], evidence: `${name} found in ${paths.join(', ')}. The value was not saved.` });
  }
  const google = where(GOOGLE_KEY);
  if (google.length) findings.push({ rule: 'key-unrestricted', affected: google[0], evidence: `A Google API key was found in ${google.join(', ')}.` });

  const local = new URL(url).hostname === 'localhost'; // browsers treat localhost as secure
  const actions = [...body.matchAll(/<form\b[^>]*?\baction=["']?(http:\/\/[^"'\s>]+)/gi)].map((m) => m[1].slice(0, 160));
  const openLogin = url.startsWith('http:') && !local && /<input\b[^>]*\btype=["']?password/i.test(body);
  if (actions.length && !local) findings.push({ rule: 'form-insecure', evidence: `Form address: ${actions[0]}` });
  else if (openLogin) findings.push({ rule: 'form-insecure', title: 'Password form without encryption', evidence: `A password field is shown on ${url}.` });

  const maps = scripts.flatMap((f) => {
    const target = f.body.match(/\/\/[#@] ?sourceMappingURL=(?!data:)(\S+)\s*$/)?.[1];
    return target && URL.canParse(target, f.url) ? [new URL(target, f.url)] : [];
  });
  return { data: { scripts: scripts.map((f) => f.path).slice(0, 6), secrets, sourceMaps: maps.length ? 'Not public' : 'None' }, findings, maps };
}
