// Configuration Metro : sur le web, remplace certains modules natifs par des versions web.
//  - expo-sqlite/kv-store : stockage du navigateur (SQLite web demande un fichier .wasm)
//  - expo-print / expo-sharing : impression du navigateur pour les PDF
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const upstream = config.resolver.resolveRequest;

const WEB_SHIMS = {
  'expo-sqlite/kv-store': 'src/lib/kv-store-web.ts',
  'expo-print': 'src/lib/expo-print-web.ts',
  'expo-sharing': 'src/lib/expo-sharing-web.ts',
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && WEB_SHIMS[moduleName]) {
    return { type: 'sourceFile', filePath: path.resolve(__dirname, WEB_SHIMS[moduleName]) };
  }
  return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;