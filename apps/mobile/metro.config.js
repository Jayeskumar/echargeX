// Metro configuration for the eChargeX monorepo.
// Expo's default config auto-detects npm workspaces (watchFolders + nodeModulesPaths).
// We additionally block the standalone API project so Metro never crawls its node_modules.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const repoRoot = path.resolve(__dirname, '../..');
const escape = (p) => p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

const existing = config.resolver.blockList;
const blockList = Array.isArray(existing) ? existing : existing ? [existing] : [];
config.resolver.blockList = [
  ...blockList,
  new RegExp(`^${escape(path.join(repoRoot, 'apps', 'api'))}[/\\\\].*`),
  new RegExp(`^${escape(path.join(__dirname, 'android'))}[/\\\\].*`),
  new RegExp(`^${escape(path.join(__dirname, 'ios'))}[/\\\\].*`),
];

module.exports = config;
