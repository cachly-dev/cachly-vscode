// Pure, vscode-free view models for the Activity Bar Sidebar (Wave 2).

import type { Getrennt, ProjektStempel } from './projektBereich';
import { ausgeblendet } from './quittung';

export interface SidebarLesson {
  topic: string;
  outcome: string;
  recallCount: number;
  severity?: string;
  whatWorked: string;
  author?: string;
  ts?: string;
  /** Names as in the API: this is what lib/projektBereich.ts reads to tell projects apart. */
  tags?: string[];
  file_paths?: string[];
  projekt?: ProjektStempel;
}

export interface SidebarNode {
  id: string;
  label: string;
  description?: string;
  tooltip?: string;
  commandId?: string;
  commandArgs?: unknown[];
  icon?: 'error' | 'warning' | 'pass' | 'book' | 'sparkle' | 'plug' | 'git' | 'people' | 'shield' | 'pulse' | 'circle' | 'sync';
}

/**
 * Der Befehl fuer Kollegen. Bei einem eigenen Server steht seine Adresse darin: `join` kennt keine
 * und ginge zu api.cachly.dev, samt dem Schluessel, der auf dem Rechner des Kollegen liegt.
 */
export function buildTeamJoinCommand(instanceId: string | undefined, eigenerServer?: string): string {
  const id = (instanceId ?? '').trim();
  const paket = 'npx -y @cachly-dev/mcp-server@latest';
  if (eigenerServer) return `${paket} autopilot${id ? ` --instance-id ${id}` : ''} --api-url ${eigenerServer}`;
  return id ? `${paket} join ${id}` : `${paket} autopilot`;
}

export function severityIcon(severity?: string, outcome?: string): SidebarNode['icon'] {
  if (outcome === 'failure' || severity === 'critical') return 'error';
  if (severity === 'major') return 'warning';
  return 'pass';
}

export function matchLessonsForFile(
  activeRelPath: string | undefined,
  lessons: SidebarLesson[],
): SidebarLesson[] {
  if (!activeRelPath || lessons.length === 0) return [];
  const norm = activeRelPath.replace(/\\/g, '/').toLowerCase();
  const base = norm.split('/').pop() ?? '';
  const stem = base.replace(/\.[^.]+$/, '');
  const parts = norm.split('/').filter((p) => p.length >= 3);

  return lessons.filter((l) => {
    const hay = `${l.topic} ${l.whatWorked}`.toLowerCase();
    if (base.length >= 4 && hay.includes(base)) return true;
    if (stem.length >= 4 && hay.includes(stem)) return true;
    return parts.some((seg) => seg.length >= 4 && hay.includes(seg));
  });
}

/** One line for lessons of other projects: counted, not listed. The Lessons view always shows every project. */
export function otherProjectsNode(id: string, label: string): SidebarNode {
  return {
    id,
    label,
    description: 'show all lessons',
    tooltip: 'Learned in other projects, so they may not hold here. Click to see every lesson in this Brain.',
    commandId: 'cachly.showLessons',
    icon: 'circle',
  };
}

export function buildFileSidebarNodes(
  activeRelPath: string | undefined,
  lessons: SidebarLesson[],
  auditCount: number,
  trenne: (hits: SidebarLesson[]) => Getrennt<SidebarLesson> = (hier) => ({ hier, woanders: new Map() }),
): SidebarNode[] {
  const nodes: SidebarNode[] = [];
  if (auditCount > 0) {
    nodes.push({
      id: 'audit-alert',
      label: `${auditCount} AI rule issue${auditCount === 1 ? '' : 's'} in this file`,
      description: 'offline scan',
      tooltip: 'Click to run offline AI rule scanner and see all findings.',
      commandId: 'cachly.auditRuleFiles',
      icon: 'shield',
    });
  }
  if (!activeRelPath) {
    nodes.push({
      id: 'no-file',
      label: 'Open a file to see matching lessons',
      icon: 'book',
    });
    return nodes;
  }
  const { hier: hits, woanders } = trenne(matchLessonsForFile(activeRelPath, lessons));
  if (hits.length === 0) {
    nodes.push({
      id: 'no-hits',
      label: `No lessons linked to ${activeRelPath.split(/[\\/]/).pop()}`,
      description: 'Save selection → right-click',
      commandId: 'cachly.saveLesson',
      icon: 'sparkle',
    });
  }
  for (const l of hits.slice(0, 12)) {
    const who = l.author ? ` · @${l.author}` : '';
    nodes.push({
      id: `file-${l.topic}`,
      label: l.topic,
      description: `${l.recallCount}×${who}`,
      tooltip: l.whatWorked,
      commandId: 'cachly.showLessons',
      icon: severityIcon(l.severity, l.outcome),
    });
  }
  if (woanders.size > 0) {
    nodes.push(otherProjectsNode('file-other-projects', ausgeblendet(woanders)));
  }
  return nodes;
}

export function buildTeamBrainNodes(
  connected: boolean,
  lessons: SidebarLesson[],
  totalLessons: number,
): SidebarNode[] {
  if (!connected) {
    return [
      {
        id: 'connect-cta',
        label: 'Connect EU Team Brain (free)',
        description: '1-click browser sign-in',
        commandId: 'cachly.setup',
        icon: 'plug',
      },
      {
        id: 'offline-scan-cta',
        label: 'Scan AI rule files (offline, no login)',
        description: 'CLAUDE.md · .cursorrules',
        commandId: 'cachly.auditRuleFiles',
        icon: 'shield',
      },
    ];
  }
  if (lessons.length === 0 && totalLessons === 0) {
    return [
      {
        id: 'empty-import',
        label: 'Brain is empty — import Git history',
        description: '1-click seed from commits',
        commandId: 'cachly.importFromGit',
        icon: 'git',
      },
      {
        id: 'empty-save',
        label: 'Save your first lesson',
        description: 'or right-click selected code',
        commandId: 'cachly.saveLesson',
        icon: 'sparkle',
      },
    ];
  }
  return lessons.slice(0, 20).map((l) => {
    const who = l.author ? ` · @${l.author}` : '';
    return {
      id: `team-${l.topic}`,
      label: l.topic,
      description: `${l.recallCount}×${who}`,
      tooltip: l.whatWorked,
      commandId: 'cachly.showLessons',
      icon: severityIcon(l.severity, l.outcome),
    };
  });
}

export function buildQuickActionNodes(connected: boolean, instanceId?: string): SidebarNode[] {
  const nodes: SidebarNode[] = [
    {
      id: 'act-audit',
      label: 'Scan AI Rule Files (Offline)',
      description: '0 network · no login',
      commandId: 'cachly.auditRuleFiles',
      icon: 'shield',
    },
    {
      id: 'act-save',
      label: 'Save Selection / Lesson',
      description: 'Right-click in editor',
      commandId: 'cachly.saveSelectionAsLesson',
      icon: 'sparkle',
    },
  ];
  if (connected) {
    nodes.push(
      {
        id: 'act-git',
        label: 'Import Lessons from Git History',
        description: 'Seed empty Brain',
        commandId: 'cachly.importFromGit',
        icon: 'git',
      },
      {
        id: 'act-invite',
        label: 'Invite Teammate (Copy 1-Command Join)',
        description: instanceId ? instanceId.slice(0, 8) : 'Team Brain',
        commandId: 'cachly.inviteTeammate',
        icon: 'people',
      },
      {
        id: 'act-health',
        label: 'Brain Health & Recall Stats',
        commandId: 'cachly.showBrainHealth',
        icon: 'pulse',
      },
      {
        id: 'act-doctor',
        label: 'Run Brain Doctor',
        description: 'Diagnose MCP & key',
        commandId: 'cachly.diagnose',
        icon: 'plug',
      },
    );
  } else {
    nodes.push({
      id: 'act-connect',
      label: 'Connect Brain (Free Plan)',
      description: 'Sign in once in browser',
      commandId: 'cachly.setup',
      icon: 'plug',
    });
  }
  return nodes;
}
