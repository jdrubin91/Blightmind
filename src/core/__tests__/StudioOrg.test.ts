import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

const REPO_ROOT = path.resolve(__dirname, '../../..');
const PLUGIN_DIR = path.join(REPO_ROOT, '.agents/plugins/blightmind-studio');
const COMPANY_DOCS_DIR = path.join(REPO_ROOT, 'docs/company');

const ALLOWED_PLUGIN_MANIFEST_KEYS = new Set([
    'name',
    'displayName',
    'description',
    'version',
    'logo',
    'suggestedPrompts',
    'author',
    'homepage',
    'repository',
    'disabled'
]);

const EXPECTED_AGENTS = [
    'game-director',
    'lead-engineer',
    'art-ux-director',
    'qa-playtest-lead',
    'marketing-storefront'
];

const EXPECTED_SKILLS = [
    'feature-lifecycle',
    'launch-gate',
    'daily-autopilot'
];

const EXPECTED_COMPANY_DOCS = [
    'CHARTER.md',
    'ROADMAP.md',
    'ARCHITECTURE.md',
    'MARKETING.md',
    'QA_RUBRIC.md',
    'CEO_INBOX.md',
    'AUTOPILOT.md'
];

const FORBIDDEN_QA_WRITE_TOOLS = [
    'write_to_file',
    'replace_file_content',
    'multi_replace_file_content',
    'write_file',
    'edit_file'
];

function extractFrontmatter(markdown: string): string {
    const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) {
        throw new Error('Missing YAML frontmatter block');
    }
    return match[1];
}

function parseFrontmatterTools(frontmatter: string): string[] {
    const toolsBlock = frontmatter.match(/^tools:\s*\r?\n((?:\s+-\s+.+\r?\n?)+)/m);
    if (!toolsBlock) {
        return [];
    }
    return toolsBlock[1]
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.startsWith('- '))
        .map((line) => line.slice(2).trim());
}

describe('Blightmind Studio Org Invariants', () => {
    it('has a valid plugin.json manifest with only supported top-level fields', () => {
        const manifestPath = path.join(PLUGIN_DIR, 'plugin.json');
        expect(fs.existsSync(manifestPath)).toBe(true);

        const raw = fs.readFileSync(manifestPath, 'utf-8');
        const manifest = JSON.parse(raw) as Record<string, unknown>;

        expect(manifest.name).toBe('blightmind-studio');
        expect(typeof manifest.description).toBe('string');
        expect((manifest.description as string).length).toBeGreaterThan(20);

        for (const key of Object.keys(manifest)) {
            expect(ALLOWED_PLUGIN_MANIFEST_KEYS.has(key)).toBe(true);
        }

        if (Array.isArray(manifest.suggestedPrompts)) {
            expect(manifest.suggestedPrompts.length).toBeLessThanOrEqual(3);
            expect(manifest.suggestedPrompts.length).toBeGreaterThan(0);
        }
    });

    it('has Chief-of-Staff rules/AGENTS.md within the 24 KB Antigravity rule cap', () => {
        const rulesPath = path.join(PLUGIN_DIR, 'rules/AGENTS.md');
        expect(fs.existsSync(rulesPath)).toBe(true);

        const content = fs.readFileSync(rulesPath, 'utf-8');
        const bytes = Buffer.byteLength(content, 'utf-8');
        expect(bytes).toBeGreaterThan(500);
        expect(bytes).toBeLessThan(24000);
        // Plugin rules/AGENTS.md should be plain markdown without YAML frontmatter
        expect(content.startsWith('---')).toBe(false);
        expect(content).toContain('auto/week-YYYY-Www');
        expect(content).toContain('npm run check');
    });

    it('defines all 5 studio agents with valid frontmatter and enforces read-only QA separation', () => {
        for (const agentName of EXPECTED_AGENTS) {
            const agentPath = path.join(PLUGIN_DIR, 'agents', `${agentName}.md`);
            expect(fs.existsSync(agentPath), `Missing agent file: ${agentPath}`).toBe(true);

            const content = fs.readFileSync(agentPath, 'utf-8');
            const fm = extractFrontmatter(content);

            expect(fm).toMatch(new RegExp(`^name:\\s*${agentName}\\s*$`, 'm'));
            expect(fm).toMatch(/^description:\s*.+/m);
            expect(fm).toMatch(/^mainAgent:\s*true\s*$/m);
            expect(fm).toMatch(/^subagent:\s*true\s*$/m);

            const tools = parseFrontmatterTools(fm);
            expect(tools.length).toBeGreaterThan(0);

            if (agentName === 'qa-playtest-lead') {
                for (const forbiddenTool of FORBIDDEN_QA_WRITE_TOOLS) {
                    expect(tools).not.toContain(forbiddenTool);
                }
            }

            if (agentName === 'marketing-storefront') {
                expect(tools).not.toContain('run_command');
            }
        }
    });

    it('defines all 3 cross-functional studio skills with valid SKILL.md frontmatter', () => {
        for (const skillName of EXPECTED_SKILLS) {
            const skillPath = path.join(PLUGIN_DIR, 'skills', skillName, 'SKILL.md');
            expect(fs.existsSync(skillPath), `Missing skill file: ${skillPath}`).toBe(true);

            const content = fs.readFileSync(skillPath, 'utf-8');
            const fm = extractFrontmatter(content);

            expect(fm).toMatch(new RegExp(`^name:\\s*${skillName}\\s*$`, 'm'));
            expect(fm).toMatch(/^description:\s*[\s\S]+/m);
        }
    });

    it('maintains all persistent docs/company/ files and valid AUTOPILOT.md control block', () => {
        for (const docName of EXPECTED_COMPANY_DOCS) {
            const docPath = path.join(COMPANY_DOCS_DIR, docName);
            expect(fs.existsSync(docPath), `Missing company doc: ${docPath}`).toBe(true);
            expect(fs.readFileSync(docPath, 'utf-8').trim().length).toBeGreaterThan(100);
        }

        const autopilot = fs.readFileSync(path.join(COMPANY_DOCS_DIR, 'AUTOPILOT.md'), 'utf-8');
        const statusMatch = autopilot.match(/^status:\s*(active|paused)\b/m);
        const budgetMatch = autopilot.match(/^weekly_budget_pct:\s*(\d+)\b/m);

        expect(statusMatch).not.toBeNull();
        expect(budgetMatch).not.toBeNull();

        const budgetPct = Number(budgetMatch![1]);
        expect(budgetPct).toBeGreaterThanOrEqual(0);
        expect(budgetPct).toBeLessThanOrEqual(100);
    });
});
