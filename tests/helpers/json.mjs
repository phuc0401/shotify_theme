// Shopify JSON files may start with a /* … */ comment block; strip it before parsing.
import { read } from './liquid.mjs';

export function readJson(relPath) {
  return JSON.parse(read(relPath).replace(/\/\*[\s\S]*?\*\//g, ''));
}

export function presetDawn() {
  return readJson('config/settings_data.json').presets.Dawn;
}

export function currentSettings() {
  return readJson('config/settings_data.json').current;
}
