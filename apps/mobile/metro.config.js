// Metro configuré pour un monorepo pnpm :
// - watchFolders inclut la racine pour voir les packages partagés (@presta/*)
// - nodeModulesPaths résout d'abord localement, puis à la racine
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
// Empêche Metro de suivre des copies dupliquées de react hors du workspace
config.resolver.disableHierarchicalLookup = true;

module.exports = config;
