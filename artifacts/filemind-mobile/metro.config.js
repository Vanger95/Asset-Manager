const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Only watch these folders — do NOT watch all workspace packages
config.watchFolders = [
  projectRoot,
  path.resolve(workspaceRoot, "lib/api-client-react/src"),
  path.resolve(workspaceRoot, "lib/api-zod/src"),
  path.resolve(workspaceRoot, "node_modules"),
];

// Resolve workspace packages
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

// Block other artifacts and unused libs from being scanned
const escapedWorkspaceRoot = workspaceRoot.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&");

const blockedPaths = [
  // Other artifacts
  `${escapedWorkspaceRoot}/artifacts/doc-assistant`,
  `${escapedWorkspaceRoot}/artifacts/api-server`,
  `${escapedWorkspaceRoot}/artifacts/recruit-rank`,
  `${escapedWorkspaceRoot}/artifacts/mockup-sandbox`,
  // Unused libs
  `${escapedWorkspaceRoot}/lib/db`,
  `${escapedWorkspaceRoot}/scripts`,
].map((p) => new RegExp(`^${p}`));

// Merge with any existing blockList from expo defaults
const existingBlockList = config.resolver.blockList;
if (existingBlockList) {
  const existing = Array.isArray(existingBlockList)
    ? existingBlockList
    : [existingBlockList];
  config.resolver.blockList = [...existing, ...blockedPaths];
} else {
  config.resolver.blockList = blockedPaths;
}

module.exports = config;
