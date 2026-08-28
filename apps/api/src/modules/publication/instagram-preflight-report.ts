export type CheckResult = 'PASS' | 'FAIL';

export type InstagramPreflightChecklist = {
  instagramAccount: CheckResult;
  professionalAccount: CheckResult;
  businessAccountId: CheckResult;
  accessToken: CheckResult;
  requiredPermissions: CheckResult;
  publicHttpsImageUrl: CheckResult;
  imageFormat: CheckResult;
  imageSize: CheckResult;
  approvalSnapshot: CheckResult;
  caption: CheckResult;
  aiGeneratedLabel: CheckResult;
  duplicateProtection: CheckResult;
};

export function formatInstagramPreflightReport(input: {
  checks: InstagramPreflightChecklist;
  graphMediaCalls: number;
  graphMediaPublishCalls: number;
  readyForRealPublish: boolean;
}): string {
  const c = input.checks;
  const pad = (label: string, result: CheckResult) =>
    `${label.padEnd(20)} ${result}`;

  return [
    'INSTAGRAM_PREFLIGHT',
    '',
    pad('Account', c.instagramAccount),
    pad('Professional', c.professionalAccount),
    pad('Business Account', c.businessAccountId),
    pad('Access Token', c.accessToken),
    pad('Permissions', c.requiredPermissions),
    pad('HTTPS Image', c.publicHttpsImageUrl),
    pad('Image Format', c.imageFormat),
    pad('Image Size', c.imageSize),
    pad('Approval Snapshot', c.approvalSnapshot),
    pad('Caption', c.caption),
    pad('AI Label', c.aiGeneratedLabel),
    pad('Duplicate Protect', c.duplicateProtection),
    '',
    `Graph media call: ${input.graphMediaCalls}`,
    `Graph media_publish call: ${input.graphMediaPublishCalls}`,
    '',
    `READY_FOR_REAL_PUBLISH: ${input.readyForRealPublish ? 'YES' : 'NO'}`,
  ].join('\n');
}

/** Compact Admin panel (no secrets). */
export function formatInstagramConnectionPanel(input: {
  checks: InstagramPreflightChecklist;
  readyForTestPublish: boolean;
}): string {
  const c = input.checks;
  const pad = (label: string, result: CheckResult) =>
    `${label.padEnd(20)} ${result}`;

  return [
    'Instagram Connection',
    '--------------------',
    pad('Account', c.instagramAccount),
    pad('Professional', c.professionalAccount),
    pad('Business Account', c.businessAccountId),
    pad('Access Token', c.accessToken),
    pad('Permissions', c.requiredPermissions),
    pad('HTTPS Image', c.publicHttpsImageUrl),
    '',
    `Preflight: ${allConnectionChecksPass(c) ? 'PASS' : 'FAIL'}`,
    `READY FOR TEST PUBLISH: ${input.readyForTestPublish ? 'YES' : 'NO'}`,
  ].join('\n');
}

export function allConnectionChecksPass(
  checks: Pick<
    InstagramPreflightChecklist,
    | 'instagramAccount'
    | 'professionalAccount'
    | 'businessAccountId'
    | 'accessToken'
    | 'requiredPermissions'
    | 'publicHttpsImageUrl'
  >,
): boolean {
  return (
    checks.instagramAccount === 'PASS' &&
    checks.professionalAccount === 'PASS' &&
    checks.businessAccountId === 'PASS' &&
    checks.accessToken === 'PASS' &&
    checks.requiredPermissions === 'PASS' &&
    checks.publicHttpsImageUrl === 'PASS'
  );
}

export function allChecksPass(checks: InstagramPreflightChecklist): boolean {
  return (Object.values(checks) as CheckResult[]).every((v) => v === 'PASS');
}
