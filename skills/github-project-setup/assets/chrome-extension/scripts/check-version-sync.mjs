import { readFileSync } from 'node:fs';

const read = (path) => JSON.parse(readFileSync(path, 'utf8')).version;
const packageVersion = read('package.json');
const manifestVersion = read('manifest.json');

if (packageVersion !== manifestVersion) {
  console.error(`manifest.json is ${manifestVersion} but package.json is ${packageVersion}.`);
  process.exit(1);
}
