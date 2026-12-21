// The parent dualo/ folder has its own node_modules (with another React, for the web
// interface). Never let Metro pick anything from there: two Reacts would crash the app.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// The repo root (../../node_modules) holds the web interface's React: never resolve from there.
const rootModules = path.resolve(__dirname, "..", "..", "node_modules").replace(/[\/]/g, "[\\/]");
config.resolver.blockList = [new RegExp(`^${rootModules}[\\/].*`)];

// Keep the build cache with the project, not in the system temp folder: a temp cleanup (or a
// full C: drive) would otherwise make the next start rebuild everything, and that first build is
// slow enough for Expo Go to give up with "There was a problem running the requested project".
const { FileStore } = require("metro-cache");
config.cacheStores = [new FileStore({ root: path.join(__dirname, "node_modules", ".cache", "metro") })];

module.exports = config;
