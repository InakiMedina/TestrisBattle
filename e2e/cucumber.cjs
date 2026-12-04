const fs = require('node:fs');
const path = require('node:path');

const envFile = path.resolve(__dirname, '..', 'frontend', '.env.e2e');
if (fs.existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

module.exports = {
  default: {
    paths: ['features/**/*.feature'],
    requireModule: ['tsx/cjs'],
    require: ['support/**/*.ts', 'steps/**/*.ts'],
    format: ['progress'],
    parallel: 1,
  },
};
