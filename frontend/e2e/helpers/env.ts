import path from 'node:path';
import { existsSync } from 'node:fs';

/**
 * Read environment variables from .env.e2e (next to this config file).
 */
const envFile = path.resolve(__dirname, '.env.e2e');

if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
} else {
  console.warn('Warning: .env.e2e file not found. Please create it based on .env.e2e.example.');
}

/**
 * Ensure all variables are not empty. If any variable is empty, throw an error and exit the process.
 */
const requiredEnvVars = [
    /* List of required environment variables for APP and API */
    'E2E_APP_URL',
    'E2E_API_URL',
    /* List of required environment variables for Admin user credentials */
    'E2E_ADMIN_EMAIL',
    'E2E_ADMIN_PASSWORD'
    /* Any new required environment variables should be added here */
];

const missingEnvVars = requiredEnvVars.filter((varName) => !process.env[varName]);

if (missingEnvVars.length > 0) {
  console.error(`Error: The following required environment variables are missing: ${missingEnvVars.join(', ')}`);
  process.exit(1);
}
