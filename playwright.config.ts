import { defineConfig, devices } from '@playwright/test';

// Pruebas de punta a punta de SRIFE. Requieren el backend (puerto 3000) y el frontend (puerto 4200) corriendo.
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e-informe' }]],
  use: {
    baseURL: process.env.E2E_URL ?? 'http://localhost:4200',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'Chrome escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'Firefox escritorio', use: { ...devices['Desktop Firefox'] } },
    { name: 'Safari escritorio', use: { ...devices['Desktop Safari'] } },
    { name: 'Celular Android', use: { ...devices['Pixel 7'] } },
    { name: 'Celular iPhone', use: { ...devices['iPhone 14'] } },
    { name: 'Tablet', use: { ...devices['iPad (gen 7)'] } },
  ],
});
