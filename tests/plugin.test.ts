import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The Claude Code plugin launches the npm package at an exact version, so the
// plugin manifests must move in lockstep with package.json on every release.

const root = join(import.meta.dir, '..');

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(root, path), 'utf8')) as Record<string, unknown>;
}

interface McpServer {
  command: string;
  args: string[];
  env: Record<string, string>;
}

const pkg = readJson('package.json') as { name: string; version: string };
const plugin = readJson('.claude-plugin/plugin.json') as {
  name: string;
  version: string;
  userConfig: Record<string, unknown>;
};
const marketplace = readJson('.claude-plugin/marketplace.json') as {
  plugins: { name: string; source: string }[];
};
const mcp = readJson('.mcp.json') as { mcpServers: { slack: McpServer } };

describe('Claude Code plugin', () => {
  test('plugin version matches the package version', () => {
    expect(plugin.version).toBe(pkg.version);
  });

  test('MCP server runs the npm package pinned to the package version', () => {
    const server = mcp.mcpServers.slack;
    expect(server.command).toBe('npx');
    expect(server.args).toEqual(['-y', `${pkg.name}@${pkg.version}`]);
  });

  test('marketplace lists the plugin from the repository root', () => {
    expect(marketplace.plugins).toEqual([{ name: plugin.name, source: './' }]);
  });

  test('every user_config reference is declared in plugin.json', () => {
    const env = mcp.mcpServers.slack.env;
    const referenced = Object.values(env).flatMap((value) =>
      [...value.matchAll(/\$\{user_config\.([a-z_]+)\}/g)].map((match) => match[1] ?? ''),
    );
    expect(referenced.length).toBeGreaterThan(0);
    for (const key of referenced) {
      expect(Object.keys(plugin.userConfig)).toContain(key);
    }
  });
});
