import { describe, it, expect } from 'vitest';
import {
  buildFileSidebarNodes,
  buildQuickActionNodes,
  buildTeamBrainNodes,
  buildTeamJoinCommand,
  matchLessonsForFile,
  type SidebarLesson,
} from './sidebarModel';

const SAMPLE = [
  {
    topic: 'billing:stripe-webhook-refund',
    outcome: 'success',
    recallCount: 7,
    severity: 'critical',
    whatWorked: 'Check src/api/webhooks/stripe.ts credit note sequence.',
    author: 'anna',
  },
  {
    topic: 'deploy:k8s-alpine-ndots',
    outcome: 'failure',
    recallCount: 3,
    severity: 'major',
    whatWorked: 'Set ndots: 2 on Alpine pods.',
    author: 'tom',
  },
];

describe('sidebarModel', () => {
  it('matches lessons for the active file path', () => {
    const hits = matchLessonsForFile('src/api/webhooks/stripe.ts', SAMPLE);
    expect(hits).toHaveLength(1);
    expect(hits[0].topic).toBe('billing:stripe-webhook-refund');
  });

  it('counts lessons of other projects below the matches and leads to all of them', () => {
    const [stripe, k8s] = SAMPLE;
    const trenne = (woanders: Map<string, SidebarLesson[]>) => (hits: SidebarLesson[]) => ({ hier: hits.filter((h) => h !== stripe), woanders });
    const nodes = buildFileSidebarNodes('src/api/webhooks/stripe.ts', SAMPLE, 0, trenne(new Map([['fambande', [stripe]]])));
    // The only match belongs to another project: the list says "none here", not nothing at all.
    expect(nodes.map((n) => n.id)).toEqual(['no-hits', 'file-other-projects']);
    expect(nodes[1]).toMatchObject({ label: '1 of other projects kept out (fambande 1)', description: 'show all lessons', commandId: 'cachly.showLessons' });

    const both = buildFileSidebarNodes('deploy/k8s-alpine-ndots.yaml', SAMPLE, 0, trenne(new Map([['fambande', [stripe]]])));
    expect(both.map((n) => n.id)).toEqual([`file-${k8s.topic}`, 'file-other-projects']);
    expect(buildFileSidebarNodes('deploy/k8s-alpine-ndots.yaml', SAMPLE, 0).map((n) => n.id)).toEqual([`file-${k8s.topic}`]);
  });

  it('surfaces offline AI rule audit alerts at the top of For This File view', () => {
    const nodes = buildFileSidebarNodes('CLAUDE.md', SAMPLE, 3);
    expect(nodes[0].id).toBe('audit-alert');
    expect(nodes[0].label).toContain('3 AI rule issues');
    expect(nodes[0].commandId).toBe('cachly.auditRuleFiles');
  });

  it('offers 1-click Git import when connected Brain is empty', () => {
    const nodes = buildTeamBrainNodes(true, [], 0);
    expect(nodes[0].commandId).toBe('cachly.importFromGit');
  });

  it('offers both free Brain connect and zero-login offline scan when disconnected', () => {
    const nodes = buildTeamBrainNodes(false, [], 0);
    expect(nodes.map((n) => n.commandId)).toEqual(['cachly.setup', 'cachly.auditRuleFiles']);
  });

  it('builds 1-command team join snippet using instanceId', () => {
    expect(buildTeamJoinCommand('abc-123')).toBe('npx -y @cachly-dev/mcp-server@latest join abc-123');
    expect(buildTeamJoinCommand('')).toBe('npx -y @cachly-dev/mcp-server@latest autopilot');
    // Eigener Server: ohne die Adresse ginge der Schluessel des Kollegen an api.cachly.dev.
    expect(buildTeamJoinCommand('abc-123', 'https://brain.example.com'))
      .toBe('npx -y @cachly-dev/mcp-server@latest autopilot --instance-id abc-123 --api-url https://brain.example.com');
  });

  it('includes Git import and Invite Teammate in quick actions when connected', () => {
    const actions = buildQuickActionNodes(true, 'inst-12345678');
    expect(actions.map((a) => a.commandId)).toContain('cachly.importFromGit');
    expect(actions.map((a) => a.commandId)).toContain('cachly.inviteTeammate');
    expect(actions.map((a) => a.commandId)).toContain('cachly.auditRuleFiles');
  });
});
