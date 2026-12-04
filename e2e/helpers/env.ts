/**
 * Validates that the required E2E environment variables are defined.
 * Variables are loaded from frontend/.env.e2e in playwright.config.ts,
 * or come from the environment (e.g. GitHub Actions secrets in CI).
 */
const requiredEnvVars = [
  /* List of required environment variables for APP and API */
  'E2E_APP_URL',
  'E2E_API_URL',
  /* List of required environment variables for Admin user credentials */
  'E2E_ADMIN_EMAIL',
  'E2E_ADMIN_PASSWORD',
  /* Any new required environment variables should be added here */
];

export function validateEnv(): void {
  const missingEnvVars = requiredEnvVars.filter((varName) => !process.env[varName]);

  if (missingEnvVars.length > 0) {
    throw new Error(
      `The following required environment variables are missing: ${missingEnvVars.join(', ')}. ` +
        'Create frontend/.env.e2e based on .env.e2e.example.',
    );
  }
}

export function getEnvVar(varName: string): string {
  const value = process.env[varName];
  if (!value) {
    throw new Error(`Environment variable not found: ${varName}`);
  }
  return value;
}
