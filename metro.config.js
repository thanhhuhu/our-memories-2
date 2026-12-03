// The backend (NestJS) lives in ./backend with its own node_modules.
// Keep the Expo bundler out of it so it doesn't scan or bundle server code.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.blockList = [].concat(config.resolver.blockList ?? [], [/[\\/]backend[\\/].*/]);

module.exports = config;
